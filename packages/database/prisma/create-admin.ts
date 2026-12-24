import { argon2id, hash } from "argon2";
import { emailSchema, passwordSchema } from "../../shared/src";
import { createDatabase } from "../src";
/**
 * Creates the first super admin. Run it again with the same email to set a new password and
 * turn two-step sign-in off, for example when the password was forgotten or the phone was
 * lost. Only someone who controls the server can run it.
 */
class RefusedError extends Error {}
const db = createDatabase();
async function main() {
  const email = emailSchema.parse(process.env.ADMIN_EMAIL),
    name = process.env.ADMIN_NAME?.trim() || "Administrator",
    passwordHash = await hash(
      passwordSchema.parse(process.env.ADMIN_PASSWORD),
      {
        type: argon2id,
      },
    );
  const access = { platformAdmin: true, emailVerifiedAt: new Date() };
  await db.$transaction(async (tx) => {
    const existing = await tx.user.findUnique({ where: { email } });
    // A mistyped address must not turn a client into a super admin.
    if (
      !existing?.platformAdmin &&
      (await tx.user.count({ where: { platformAdmin: true } }))
    )
      throw new RefusedError(`No super admin uses ${email}.`);
    const user = existing
      ? await tx.user.update({
          where: { email },
          data: {
            ...access,
            passwordHash,
            twoStepSecret: null,
            twoStepEnabledAt: null,
            twoStepUsedStep: null,
            recoveryCodes: [],
          },
        })
      : await tx.user.create({
          data: {
            ...access,
            email,
            name,
            passwordHash,
            memberships: {
              create: {
                role: "OWNER",
                tenant: { create: { name: "My workspace" } },
              },
            },
          },
        });
    if (existing) await tx.session.deleteMany({ where: { userId: user.id } });
    await tx.platformAuditLog.create({
      data: {
        actorId: user.id,
        action: "admin.granted.cli",
        resourceId: user.id,
        details: { source: "Server installer" },
      },
    });
  });
  console.log(`Super admin account is ready: ${email}`);
}
void main()
  .catch((error: unknown) => {
    console.error(
      error instanceof Error && error.name === "ZodError"
        ? "Enter a valid email address and a password with 12 or more characters."
        : error instanceof RefusedError
          ? error.message
          : error,
    );
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
