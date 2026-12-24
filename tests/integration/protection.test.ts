import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDatabase } from "../../packages/database/src";
import { cleanup, Client, sameAccount } from "./support";
const db = createDatabase();
const owner = new Client();
const signIn = (client: Client, password = client.password) =>
  client.call("/auth/login", "POST", { email: client.email, password });
const emails = (recipient: string, subject: string) =>
  db.emailOutbox.findMany({
    where: { recipient, subject: { contains: subject } },
    orderBy: { createdAt: "desc" },
  });
beforeAll(async () => {
  owner.agent =
    "Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/143.0 Safari/537.36";
  await owner.register();
});
afterAll(() => cleanup(db));
describe.sequential("account protection", () => {
  it("lets two open tabs renew the session at the same moment", async () => {
    const tab = sameAccount(owner);
    tab.cookies = new Map(owner.cookies);
    const answers = await Promise.all([
      owner.call("/auth/refresh", "POST"),
      tab.call("/auth/refresh", "POST"),
    ]);
    expect(answers.map((r) => r.status).sort()).toEqual([201, 409]);
    // In a browser both tabs share the cookies of whichever tab renewed.
    owner.cookies = answers[0]!.ok ? owner.cookies : tab.cookies;
    await owner.ok("/auth/me");
  });
  it("names devices, reports a new one by email and signs the others out", async () => {
    const phone = sameAccount(
      owner,
      "Mozilla/5.0 (Linux; Android 16) AppleWebKit/537.36 Chrome/143.0 Mobile Safari/537.36",
    );
    expect((await signIn(phone)).status).toBe(201);
    const devices = await owner.ok("/auth/sessions");
    expect(devices.map((d: { device: string }) => d.device).sort()).toEqual([
      "Chrome on Android",
      "Chrome on Windows",
    ]);
    const [notice] = await emails(owner.email, "New sign-in");
    expect(notice!.text).toContain("Chrome on Android");
    expect(await owner.ok("/auth/sessions/revoke-others", "POST")).toEqual({
      revoked: 1,
    });
    expect((await phone.call("/auth/me")).status).toBe(401);
    await owner.ok("/auth/me");
  });
  it("changes the password only with the current one and signs other devices out", async () => {
    const other = sameAccount(owner);
    expect((await signIn(other)).status).toBe(201);
    const next = "ANewClientPassword!2026";
    expect(
      await owner.refused(400, "/auth/password", "POST", {
        currentPassword: "wrong",
        password: next,
      }),
    ).toContain("not your current password");
    await owner.ok("/auth/password", "POST", {
      currentPassword: owner.password,
      password: next,
    });
    owner.password = next;
    await owner.ok("/auth/me");
    expect((await other.call("/auth/me")).status).toBe(401);
    expect(await emails(owner.email, "password was changed")).toHaveLength(1);
  });
  it("slows down password guessing for one account, and a reset lifts the wait", async () => {
    const thief = sameAccount(owner);
    for (let attempt = 0; attempt < 10; attempt++)
      expect((await signIn(thief, `guess ${attempt}`)).status).toBe(401);
    // From now on even the right password is refused, so guessing on is pointless.
    expect((await signIn(thief)).status).toBe(429);
    // The person who is already signed in, and everyone else, is not affected.
    await owner.ok("/auth/me");
    await owner.ok("/auth/forgot-password", "POST", { email: owner.email });
    const [mail] = await emails(owner.email, "Reset your");
    owner.password = "AfterTheReset!2026";
    await owner.ok("/auth/reset-password", "POST", {
      token: mail!.text.match(/token=([a-f0-9]{64})/)![1],
      password: owner.password,
    });
    expect((await signIn(owner)).status).toBe(201);
  });
  it("does not let anyone fill an inbox with reset emails", async () => {
    for (let request = 0; request < 6; request++)
      await owner.ok("/auth/forgot-password", "POST", { email: owner.email });
    expect(await emails(owner.email, "Reset your")).toHaveLength(5);
  });
  it("limits how many workspaces, each with a free plan, one person can open", async () => {
    for (let extra = 0; extra < 4; extra++)
      await owner.ok("/tenants", "POST", { name: `Branch ${extra}` });
    expect(
      await owner.refused(403, "/tenants", "POST", { name: "One more" }),
    ).toContain("already own 5 workspaces");
    await db.tenant.deleteMany({
      where: {
        name: { startsWith: "Branch " },
        memberships: { some: { userId: owner.userId } },
      },
    });
  });
  it("keeps private answers out of every cache and explains a wrong entry", async () => {
    const me = await owner.call("/auth/me");
    expect(me.headers.get("cache-control")).toBe("no-store");
    expect(
      await owner.refused(400, "/contacts", "POST", { name: "A", phone: "12" }),
    ).toContain("Phone: Use E.164 format");
  });
  // Last, because it uses up the sign-in requests of this minute.
  it("counts sign-in requests even when the address is in capital letters", async () => {
    const visitor = new Client();
    const answers = await Promise.all(
      Array.from({ length: 62 }, () => visitor.call("/AUTH/anything")),
    );
    // Thirty a minute, and a new minute may begin halfway.
    expect(answers.filter((r) => r.status === 429).length).toBeGreaterThan(1);
  });
});
