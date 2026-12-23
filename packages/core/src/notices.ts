import type { Prisma } from "@portalflow/database";
/** Older emails are not sent: their links have expired, for example when email was off for a while. */
export const EMAIL_LIFETIME_MS = 3 * 86400000;
/** Queue one email per key. Callers may run repeatedly; recipients are contacted once. */
async function queue(
  tx: Prisma.TransactionClient,
  recipients: string[],
  key: string,
  subject: string,
  text: string,
) {
  if (recipients.length)
    await tx.emailOutbox.createMany({
      data: recipients.map((recipient) => ({
        recipient,
        subject,
        text,
        dedupeKey: `${key}:${recipient}`,
      })),
      skipDuplicates: true,
    });
}
export async function noticeOwners(
  tx: Prisma.TransactionClient,
  tenantId: string,
  key: string,
  subject: string,
  text: string,
) {
  const owners = await tx.tenantMembership.findMany({
    where: { tenantId, role: "OWNER" },
    select: { user: { select: { email: true } } },
  });
  await queue(
    tx,
    owners.map((o) => o.user.email),
    key,
    subject,
    text,
  );
}
export async function noticePlatform(
  tx: Prisma.TransactionClient,
  key: string,
  subject: string,
  text: string,
) {
  const admins = await tx.user.findMany({
    where: { platformAdmin: true },
    select: { email: true },
  });
  await queue(
    tx,
    admins.map((a) => a.email),
    key,
    subject,
    text,
  );
}
export const webOrigin = () =>
  (process.env.WEB_ORIGIN ?? "http://localhost:3000").replace(/\/$/, "");
export const rupees = (paise: number) =>
  `₹${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2 })}`;
