import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { twoStepCode } from "../../packages/core/src/two-step";
import { createDatabase } from "../../packages/database/src";
import { cleanup, Client, sameAccount, superAdmin } from "./support";
const db = createDatabase();
const owner = new Client();
let secret = "",
  recoveryCodes: string[] = [],
  step = 0;
const now = () => Math.floor(Date.now() / 30000);
const signIn = (client: Client, code?: string) =>
  client.call("/auth/login", "POST", {
    email: client.email,
    password: client.password,
    code,
  });
async function turnOn(client: Client) {
  const setup = await client.ok("/auth/two-step/start", "POST", {
    password: client.password,
  });
  secret = setup.secret;
  step = now();
  const done = await client.ok("/auth/two-step/confirm", "POST", {
    code: twoStepCode(secret, step),
  });
  recoveryCodes = done.recoveryCodes;
  return setup.uri as string;
}
beforeAll(async () => {
  await owner.register();
  await db.user.update({
    where: { id: owner.userId },
    data: { emailVerifiedAt: new Date() },
  });
});
afterAll(() => cleanup(db));
describe.sequential("two-step sign-in", () => {
  it("needs the password to start and a right code to finish", async () => {
    await owner.refused(400, "/auth/two-step/start", "POST", {
      password: "wrong",
    });
    await owner.ok("/auth/two-step/start", "POST", {
      password: owner.password,
    });
    await owner.refused(400, "/auth/two-step/confirm", "POST", {
      code: "000000",
    });
    // Nothing changes until a code was accepted.
    expect((await owner.ok("/auth/me")).user.twoStepEnabledAt).toBeNull();
    const other = sameAccount(owner);
    expect((await signIn(other)).status).toBe(201);
    expect(await turnOn(owner)).toMatch(/^otpauth:\/\/totp\/PortalFlow%3A/);
    expect((await owner.ok("/auth/me")).user.twoStepEnabledAt).toBeTruthy();
    expect((await other.call("/auth/me")).status).toBe(401);
  });
  it("keeps neither the secret nor the recovery codes readable", async () => {
    const user = await db.user.findUniqueOrThrow({
      where: { id: owner.userId },
    });
    expect(user.twoStepSecret).not.toContain(secret);
    expect(recoveryCodes).toHaveLength(8);
    expect(JSON.stringify(user.recoveryCodes)).not.toContain(recoveryCodes[0]);
    const identity = JSON.stringify(await owner.ok("/auth/me"));
    expect(identity).not.toMatch(/twoStepSecret|recoveryCodes|passwordHash/);
  });
  it("asks for a code after the right password and accepts each code once", async () => {
    const phone = sameAccount(owner);
    const asked = await signIn(phone);
    expect(asked.status).toBe(401);
    expect((await asked.json()).error.code).toBe("TWO_STEP_REQUIRED");
    expect(phone.cookies.size).toBe(0);
    // The code that finished the setup was used, so someone who saw it cannot use it again.
    expect((await signIn(phone, twoStepCode(secret, step))).status).toBe(401);
    expect((await signIn(phone, twoStepCode(secret, step + 1))).status).toBe(
      201,
    );
    expect((await signIn(phone, twoStepCode(secret, step + 1))).status).toBe(
      401,
    );
  });
  it("accepts a recovery code once, however it is typed", async () => {
    const phone = sameAccount(owner);
    const typed = recoveryCodes[0]!.toLowerCase().replace("-", " ");
    expect((await signIn(phone, typed)).status).toBe(201);
    expect((await signIn(phone, recoveryCodes[0])).status).toBe(401);
  });
  it("still asks for the code after a password reset", async () => {
    await owner.ok("/auth/forgot-password", "POST", { email: owner.email });
    const mail = await db.emailOutbox.findFirstOrThrow({
      where: { recipient: owner.email, subject: { startsWith: "Reset your" } },
    });
    owner.password = "AfterTheReset!2026";
    await owner.ok("/auth/reset-password", "POST", {
      token: mail.text.match(/token=([a-f0-9]{64})/)![1],
      password: owner.password,
    });
    expect((await signIn(owner)).status).toBe(401);
    expect((await signIn(owner, recoveryCodes[1])).status).toBe(201);
  });
  it("turns off only with the password and a code, and tells the owner", async () => {
    await owner.refused(400, "/auth/two-step/stop", "POST", {
      password: owner.password,
      code: "000000",
    });
    await owner.ok("/auth/two-step/stop", "POST", {
      password: owner.password,
      code: recoveryCodes[2],
    });
    expect((await signIn(sameAccount(owner))).status).toBe(201);
    const subjects = (
      await db.emailOutbox.findMany({ where: { recipient: owner.email } })
    ).map((mail) => mail.subject);
    expect(subjects.join()).toContain("Two-step sign-in is on");
    expect(subjects.join()).toContain("Two-step sign-in is off");
  });
  it("lets a super admin help a client who lost the phone, but not another super admin", async () => {
    const admin = await superAdmin(db);
    await turnOn(owner);
    const path = `/admin/users/${owner.userId}/two-step-off`,
      reason = { reason: "Phone lost, identity checked by call" };
    await owner.refused(403, path, "POST", reason);
    await admin.ok(path, "POST", reason);
    // The lost phone may still be signed in.
    await owner.refused(401, "/auth/sessions");
    expect((await signIn(sameAccount(owner))).status).toBe(201);
    expect(
      await db.platformAuditLog.count({
        where: { actorId: admin.userId, action: "user.two_step_off" },
      }),
    ).toBe(1);
    await turnOn(admin);
    await admin.refused(
      403,
      `/admin/users/${admin.userId}/two-step-off`,
      "POST",
      reason,
    );
  });
});
describe("sign-up with a chosen chatbot", () => {
  it("prepares the chatbot picked on the website and ignores an unknown one", async () => {
    const people = [
      ["appointments", "Appointment Booking Bot"],
      ["not-a-template", null],
    ] as const;
    for (const [template, name] of people) {
      const client = new Client();
      await client.register("Salon", template);
      const bots = await client.ok("/bots");
      expect(bots.map((b: { name: string }) => b.name)).toEqual(
        name ? [name] : [],
      );
      if (name) expect(bots[0].publishedVersion).toBe(1);
    }
  });
});
