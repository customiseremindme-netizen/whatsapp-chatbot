import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createDatabase } from "../../packages/database/src";
import {
  drainMessaging,
  MockWhatsAppProvider,
  writeIntegration,
} from "../../packages/core/src";
import { quotationFlow } from "../../packages/shared/src";
import {
  base,
  cleanup,
  Client,
  fakeProvider,
  origin,
  sign,
  superAdmin,
  type Reply,
} from "./support";
const db = createDatabase();
const mock = new MockWhatsAppProvider();
const drain = () => drainMessaging(db, mock);
interface Sent {
  number: string;
  token: string;
  body: Record<string, unknown> & { to?: string; recipient?: string };
}
let sent: Sent[] = [],
  calls: string[] = [];
let sendReply: (message: Sent) => Reply | null = () => null;
/** token -> WhatsApp account and numbers it may use. */
const accounts = new Map<
  string,
  { waba: string; phones: string[]; app: string; secret: string }
>();
let nextId = 910000000000000;
/** Belongs to a business that has not given this app access. */
const foreignAccount = "444000000000000";
function account(phones = 1) {
  const token = `EAA${randomUUID()}`;
  const value = {
    waba: String(nextId++),
    phones: Array.from({ length: phones }, () => String(nextId++)),
    app: String(nextId++),
    secret: randomUUID().replaceAll("-", ""),
  };
  accounts.set(token, value);
  return { token, ...value };
}
type Account = ReturnType<typeof account>;
let close: () => Promise<void>;
const error = (code: number, message = "Provider text", status = 400) => ({
  status,
  body: { error: { code, message } },
});
beforeAll(async () => {
  close = await fakeProvider(async ({ method, path, authorization, body }) => {
    const token = authorization.replace("Bearer ", "");
    const parts = path.replace("/graph/v27.0/", "").split("/");
    calls.push(`${method} ${parts.join("/")}`);
    if (parts[1] === "subscriptions") {
      const found = [...accounts.values()].find((a) => a.app === parts[0]);
      if (token !== `${found?.app}|${found?.secret}`) return error(190);
      // Meta checks the address before accepting it.
      const callback = new URL(String(body.callback_url));
      const check = await fetch(
        `${base}${callback.pathname.replace("/api/v1", "")}?hub.mode=subscribe&hub.challenge=11223344&hub.verify_token=${String(body.verify_token)}`,
      );
      return (await check.text()) === "11223344"
        ? { body: { success: true } }
        : error(2200, "Callback verification failed");
    }
    if (token.includes("|")) {
      const found = [...accounts.values()].find((a) => a.app === parts[0]);
      return token === `${found?.app}|${found?.secret}`
        ? { body: { id: found!.app } }
        : error(190);
    }
    const owner = accounts.get(token);
    if (!owner) return error(190, "Invalid OAuth access token", 401);
    if (parts[0] === foreignAccount)
      return error(200, "Permissions error", 403);
    if (parts[0] === "app") return { body: { id: owner.app } };
    if (parts[0] === "me") return { body: { id: "1" } };
    if (parts[0] === owner.waba && parts[1] === "phone_numbers")
      return { body: { data: owner.phones.map((id) => ({ id })) } };
    if (parts[0] === owner.waba && parts[1] === "subscribed_apps")
      return { body: { success: true } };
    if (!owner.phones.includes(parts[0]!)) return error(100, "Unknown object");
    if (parts[1] === "register") return { body: { success: true } };
    if (parts[1] === "messages") {
      const message = { number: parts[0]!, token, body };
      const refusal = sendReply(message);
      if (refusal) return refusal;
      sent.push(message);
      return { body: { messages: [{ id: `wamid.${randomUUID()}` }] } };
    }
    return {
      body: {
        display_phone_number: "+91 98765 43210",
        verified_name: "Lotus Studio",
        quality_rating: "GREEN",
      },
    };
  });
});
afterAll(async () => {
  await close();
  await cleanup(db);
});
beforeEach(() => {
  sent = [];
  calls = [];
  sendReply = () => null;
});
const form = (a: Account) => ({
  label: "Main number",
  phoneNumberId: a.phones[0],
  wabaId: a.waba,
  accessToken: a.token,
  appSecret: a.secret,
});
async function connected() {
  const client = await new Client().register(),
    meta = account();
  const connection = await client.ok(
    "/whatsapp/connections",
    "POST",
    form(meta),
  );
  return { client, meta, connection };
}
type Connected = Awaited<ReturnType<typeof connected>>;
let customer = 919000000000;
const newCustomer = () => String(customer++);
const envelope = (phoneNumberId: string, value: object) => ({
  object: "whatsapp_business_account",
  entry: [
    {
      id: "1",
      changes: [
        {
          field: "messages",
          value: {
            messaging_product: "whatsapp",
            metadata: { phone_number_id: phoneNumberId },
            ...value,
          },
        },
      ],
    },
  ],
});
async function webhook(path: string, payload: unknown, secret: string) {
  const body = JSON.stringify(payload);
  return fetch(`${base}/webhooks/whatsapp${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Hub-Signature-256": `sha256=${sign(body, secret)}`,
    },
    body,
  });
}
async function receive(
  { meta, connection }: Connected,
  from: string,
  text: string,
  extra: object = {},
) {
  const message = {
    id: `wamid.${randomUUID()}`,
    from,
    timestamp: String(Math.floor(Date.now() / 1000)),
    type: "text",
    text: { body: text },
    ...extra,
  };
  const payload = envelope(meta.phones[0]!, {
    contacts: [{ wa_id: from, profile: { name: "Asha" } }],
    messages: [message],
  });
  const res = await webhook(`/${connection.id}`, payload, meta.secret);
  expect(res.status).toBe(200);
  await drain();
  return payload;
}
async function status(c: Connected, id: string, state: string, code?: number) {
  const res = await webhook(
    `/${c.connection.id}`,
    envelope(c.meta.phones[0]!, {
      statuses: [
        {
          id,
          status: state,
          ...(code ? { errors: [{ code, title: "Undeliverable" }] } : {}),
        },
      ],
    }),
    c.meta.secret,
  );
  expect(res.status).toBe(200);
}
async function conversation(c: Connected, from = newCustomer()) {
  await receive(c, from, "Hello");
  const row = await db.conversation.findFirstOrThrow({
    where: {
      tenantId: c.client.tenantId,
      contact: { phone: `+${from}` },
    },
  });
  return { id: row.id, from };
}
const reply = (c: Connected, id: string, text = "Hi") =>
  c.client.call(`/conversations/${id}/messages`, "POST", {
    text,
    idempotencyKey: randomUUID(),
  });
const outbound = (c: Connected) =>
  db.message.findMany({
    where: { tenantId: c.client.tenantId, direction: "OUTBOUND" },
    orderBy: { sequence: "asc" },
  });
describe.sequential("connecting a WhatsApp number", () => {
  it("explains wrong values, then connects and sets up message delivery by itself", async () => {
    const client = await new Client().register(),
      meta = account(),
      other = account();
    const post = (changes: object) =>
      client.refused(400, "/whatsapp/connections", "POST", {
        ...form(meta),
        ...changes,
      });
    expect(await post({ accessToken: "wrong" })).toContain("expired");
    expect(await post({ wabaId: other.waba })).toContain("WhatsApp rejected");
    expect(await post({ phoneNumberId: "98765 abc" })).toContain("digits only");
    expect(await post({ appSecret: undefined })).toContain("App Secret");
    expect(await client.ok("/whatsapp/connections")).toEqual([]);
    const saved = await client.ok("/whatsapp/connections", "POST", {
      ...form(meta),
      // Copying from Meta's page often adds spaces and line breaks.
      accessToken: ` ${meta.token}\n`,
      pin: "123456",
    });
    expect(saved).toMatchObject({
      status: "ACTIVE",
      displayPhone: "+91 98765 43210",
      verifiedName: "Lotus Studio",
      lastError: null,
    });
    expect(calls).toContain(`POST ${meta.phones[0]}/register`);
    expect(calls).toContain(`POST ${meta.waba}/subscribed_apps`);
    const row = await db.whatsAppConnection.findUniqueOrThrow({
      where: { id: saved.id },
    });
    expect(row.webhookVerifiedAt).not.toBeNull();
    for (const text of [JSON.stringify(row), JSON.stringify(saved)]) {
      expect(text).not.toContain(meta.token);
      expect(text).not.toContain(meta.secret);
    }
  });
  it("shows manual steps when automatic delivery setup fails, and recovers", async () => {
    const client = await new Client().register(),
      meta = account();
    const saved = await client.ok("/whatsapp/connections", "POST", {
      ...form(meta),
      appSecret: "mistyped",
    });
    expect(saved.status).toBe("WEBHOOK_PENDING");
    expect(saved.manualSetup.callbackUrl).toBe(
      `${origin}/api/v1/webhooks/whatsapp/${saved.id}`,
    );
    const again = await client.ok("/whatsapp/connections", "POST", form(meta));
    expect(again).toMatchObject({ id: saved.id, status: "ACTIVE" });
    expect(again.manualSetup).toBeUndefined();
  });
  it("keeps numbers private to one workspace and inside the plan limit", async () => {
    const { client, meta, connection } = await connected();
    const rival = await new Client().register();
    expect(
      await rival.refused(400, "/whatsapp/connections", "POST", form(meta)),
    ).toContain("already connected to another workspace");
    await rival.refused(
      400,
      `/whatsapp/connections/${connection.id}`,
      "DELETE",
    );
    await rival.refused(
      400,
      `/whatsapp/connections/${connection.id}/recheck`,
      "POST",
    );
    expect(
      await client.refused(
        403,
        "/whatsapp/connections",
        "POST",
        form(account()),
      ),
    ).toContain("plan has room for 1 WhatsApp number.");
    await db.tenantMembership.updateMany({
      where: { userId: client.userId },
      data: { role: "AGENT" },
    });
    await client.refused(403, "/whatsapp/connections");
  });
  it("frees the number after disconnecting, and restores old conversations on reconnect", async () => {
    const c = await connected(),
      chat = await conversation(c);
    await c.client.ok(`/whatsapp/connections/${c.connection.id}`, "DELETE");
    const row = await db.whatsAppConnection.findUniqueOrThrow({
      where: { id: c.connection.id },
    });
    expect(row).toMatchObject({ tokenCipher: null, appSecretCipher: null });
    expect((await reply(c, chat.id)).status).toBe(201);
    await drain();
    expect((await outbound(c)).at(-1)).toMatchObject({ status: "FAILED" });
    const again = await c.client.ok(
      "/whatsapp/connections",
      "POST",
      form(c.meta),
    );
    expect(again.id).toBe(c.connection.id);
    await reply(c, chat.id, "Back again");
    await drain();
    expect((await outbound(c)).at(-1)).toMatchObject({ status: "SENT" });
  });
});
describe.sequential("receiving real messages", () => {
  it("rejects anything Meta did not sign", async () => {
    const c = await connected(),
      payload = envelope(c.meta.phones[0]!, { messages: [] }),
      path = `/${c.connection.id}`;
    expect((await webhook(path, payload, "guess")).status).toBe(403);
    expect((await webhook(`/${randomUUID()}`, payload, "x")).status).toBe(403);
    expect((await webhook("/not-an-id", payload, "x")).status).toBe(404);
    expect((await webhook("", payload, "")).status).toBe(403);
    expect(
      (
        await fetch(`${base}/webhooks/whatsapp${path}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        })
      ).status,
    ).toBe(403);
    // A changed body no longer matches a genuine signature.
    const genuine = JSON.stringify(payload);
    expect(
      (
        await fetch(`${base}/webhooks/whatsapp${path}`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Hub-Signature-256": `sha256=${sign(genuine, c.meta.secret)}`,
          },
          body: genuine.replace("[]", "[1]"),
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await fetch(
          `${base}/webhooks/whatsapp${path}?hub.mode=subscribe&hub.challenge=1&hub.verify_token=guess`,
        )
      ).status,
    ).toBe(403);
  });
  it("runs the published chatbot on a real customer's phone from start to finish", async () => {
    const c = await connected(),
      { client } = c;
    const bot = await client.ok("/bots", "POST", { name: "Quotes" });
    const draft = await client.ok(`/bots/${bot.id}`, "PATCH", {
      name: "Quotes",
      revision: bot.revision,
      draft: quotationFlow,
    });
    await client.ok(`/bots/${bot.id}/publish`, "POST", {
      revision: draft.revision,
    });
    const from = newCustomer();
    for (const text of ["Hello", "Asha", "Visiting cards", "500"]) {
      await receive(c, from, text);
      await drain();
    }
    expect(sent.map((s) => (s.body.text as { body: string }).body)).toEqual([
      "Welcome! Let’s prepare your quotation.",
      "What is your name?",
      "What do you need?",
      "What quantity do you need?",
      "Thanks Asha. Your request for 500 × Visiting cards has been recorded.",
    ]);
    for (const message of sent)
      expect(message).toMatchObject({
        number: c.meta.phones[0],
        token: c.meta.token,
        body: { messaging_product: "whatsapp", to: from, type: "text" },
      });
    const lead = await db.contact.findFirstOrThrow({
      where: { tenantId: client.tenantId },
    });
    expect(lead).toMatchObject({ name: "Asha", phone: `+${from}` });
    const usage = await client.ok("/billing/subscription");
    expect(usage.messages).toMatchObject({ sent: 5, remaining: 995 });
  });
  it("stores a repeated webhook once", async () => {
    const c = await connected();
    const payload = await receive(c, newCustomer(), "Only once");
    await Promise.all(
      Array.from({ length: 5 }, () =>
        webhook(`/${c.connection.id}`, payload, c.meta.secret),
      ),
    );
    await drain();
    expect(
      await db.message.count({
        where: { tenantId: c.client.tenantId, direction: "INBOUND" },
      }),
    ).toBe(1);
  });
  it("cannot be used to write into another customer's inbox", async () => {
    const victim = await connected(),
      attacker = await connected();
    const forged = envelope(victim.meta.phones[0]!, {
      messages: [
        {
          id: "wamid.forged",
          from: "911111111111",
          type: "text",
          text: { body: "x" },
        },
      ],
    });
    // Correctly signed, but by the wrong Meta app.
    const own = await webhook(
      `/${attacker.connection.id}`,
      forged,
      attacker.meta.secret,
    );
    expect(own.status).toBe(200);
    expect(
      (await webhook(`/${victim.connection.id}`, forged, attacker.meta.secret))
        .status,
    ).toBe(403);
    expect(
      await db.inboundEvent.count({ where: { externalId: "wamid.forged" } }),
    ).toBe(0);
  });
  it("honours STOP, shows photos as notes, and accepts customers who hide their number", async () => {
    const c = await connected(),
      chat = await conversation(c);
    await receive(c, chat.from, "", {
      type: "image",
      text: undefined,
      image: { caption: "My order" },
    });
    await receive(c, chat.from, "STOP");
    const { items } = await c.client.ok(`/conversations/${chat.id}/messages`);
    expect(items.map((m: { text: string }) => m.text)).toEqual([
      "Hello",
      "[image received] My order",
      "STOP",
    ]);
    expect((await reply(c, chat.id)).status).toBe(403);
    await receive(c, "", "Private hello", {
      from: undefined,
      from_user_id: "IN.13491208655302741918",
    });
    const hidden = await db.conversation.findFirstOrThrow({
      where: {
        tenantId: c.client.tenantId,
        contact: { phone: "IN.13491208655302741918" },
      },
    });
    await reply(c, hidden.id);
    await drain();
    expect(sent.at(-1)!.body).toMatchObject({
      recipient: "IN.13491208655302741918",
    });
    expect(sent.at(-1)!.body.to).toBeUndefined();
  });
  it("keeps test messages out of a real conversation", async () => {
    const c = await connected(),
      chat = await conversation(c);
    expect(
      await c.client.refused(409, "/whatsapp/mock/inbound", "POST", {
        externalId: randomUUID(),
        phone: `+${chat.from}`,
        text: "Pretend",
      }),
    ).toContain("real customer");
    await c.client.ok("/whatsapp/mock/inbound", "POST", {
      externalId: randomUUID(),
      phone: "+15555550123",
      text: "Pretend",
    });
    await drain();
    const test = await db.conversation.findFirstOrThrow({
      where: { tenantId: c.client.tenantId, connectionId: null },
    });
    await reply(c, test.id);
    await drain();
    expect(sent).toHaveLength(0);
    expect((await c.client.ok("/billing/subscription")).messages.sent).toBe(0);
  });
});
describe.sequential("sending real messages", () => {
  it("never moves a delivery status backwards, and returns undelivered messages", async () => {
    const c = await connected(),
      chat = await conversation(c);
    await reply(c, chat.id);
    await drain();
    const id = (await outbound(c))[0]!.providerId!;
    await status(c, id, "read");
    await status(c, id, "delivered");
    await status(c, id, "sent");
    expect((await outbound(c))[0]!.status).toBe("READ");
    await reply(c, chat.id, "Second");
    await drain();
    const second = (await outbound(c))[1]!.providerId!;
    await status(c, second, "failed", 131026);
    await status(c, second, "failed", 131026);
    expect((await outbound(c))[1]).toMatchObject({
      status: "FAILED",
      error: expect.stringContaining("may not use WhatsApp"),
    });
    expect((await c.client.ok("/billing/subscription")).messages.sent).toBe(1);
  });
  it("never sends twice after a crash, but accepts a late confirmation", async () => {
    const c = await connected(),
      chat = await conversation(c);
    await reply(c, chat.id);
    // As left behind by a worker that stopped after calling WhatsApp.
    await db.message.updateMany({
      where: { conversationId: chat.id, status: "QUEUED" },
      data: {
        claimedAt: new Date(Date.now() - 6 * 60000),
        connectionId: c.connection.id,
      },
    });
    await drain();
    await drain();
    expect(sent).toHaveLength(0);
    const [message] = await outbound(c);
    expect(message).toMatchObject({
      status: "FAILED",
      error: expect.stringContaining("not confirmed"),
    });
    const res = await webhook(
      `/${c.connection.id}`,
      envelope(c.meta.phones[0]!, {
        statuses: [
          {
            id: "wamid.late",
            status: "delivered",
            biz_opaque_callback_data: message!.id,
          },
        ],
      }),
      c.meta.secret,
    );
    expect(res.status).toBe(200);
    expect((await outbound(c))[0]).toMatchObject({
      status: "DELIVERED",
      providerId: "wamid.late",
      error: null,
    });
  });
  it("sends each message once when several workers run together", async () => {
    const c = await connected(),
      chats = await Promise.all(
        Array.from({ length: 6 }, () => conversation(c)),
      );
    for (const chat of chats) {
      await reply(c, chat.id, "one");
      await reply(c, chat.id, "two");
    }
    await Promise.all([drain(), drain(), drain(), drain()]);
    await drain();
    expect(sent).toHaveLength(12);
    for (const chat of chats)
      expect(
        sent
          .filter((s) => s.body.to === chat.from)
          .map((s) => (s.body.text as { body: string }).body),
      ).toEqual(["one", "two"]);
  });
  it("waits and retries in order when WhatsApp is busy, without delaying other customers", async () => {
    const c = await connected(),
      slow = await conversation(c),
      other = await conversation(c);
    sendReply = (m) =>
      m.body.to === slow.from ? error(130429, "Rate limit hit", 429) : null;
    await reply(c, slow.id, "first");
    await reply(c, slow.id, "second");
    await reply(c, other.id, "quick");
    await drain();
    expect(sent.map((s) => s.body.to)).toEqual([other.from]);
    expect((await c.client.ok("/billing/subscription")).messages.sent).toBe(1);
    sendReply = () => null;
    await drain();
    expect(sent).toHaveLength(1);
    await db.message.updateMany({
      where: { conversationId: slow.id, nextAttemptAt: { not: null } },
      data: { nextAttemptAt: new Date() },
    });
    await drain();
    expect(
      sent.slice(1).map((s) => (s.body.text as { body: string }).body),
    ).toEqual(["first", "second"]);
    expect((await c.client.ok("/billing/subscription")).messages.sent).toBe(3);
  });
  it("flags an expired token and tells the owner once a day", async () => {
    const c = await connected(),
      chat = await conversation(c);
    accounts.delete(c.meta.token);
    await reply(c, chat.id);
    await reply(c, chat.id);
    await drain();
    const [connection] = await c.client.ok("/whatsapp/connections");
    expect(connection).toMatchObject({
      status: "ERROR",
      lastError: expect.stringContaining("expired"),
    });
    expect(
      await db.emailOutbox.count({
        where: {
          recipient: c.client.email,
          subject: { contains: "needs attention" },
        },
      }),
    ).toBe(1);
    expect((await c.client.ok("/billing/subscription")).messages.sent).toBe(0);
  });
});
describe.sequential("monthly message allowance", () => {
  it("never exceeds the plan plus purchased messages, even with parallel workers", async () => {
    const admin = await superAdmin(db),
      c = await connected();
    const plan = await admin.ok("/admin/plans", "POST", {
      name: "Tiny",
      monthlyPaise: 10000,
      yearlyPaise: 100000,
      maxNumbers: 1,
      maxMembers: 1,
      maxContacts: 100,
      maxBots: 1,
      monthlyMessages: 3,
    });
    await admin.ok(
      `/admin/tenants/${c.client.tenantId}/subscription`,
      "PATCH",
      {
        planId: plan.id,
        status: "ACTIVE",
        expiresAt: new Date(Date.now() + 86400000).toISOString(),
        revision: 0,
        reason: "Allowance test",
      },
    );
    await admin.ok(`/admin/tenants/${c.client.tenantId}/credits`, "POST", {
      messages: 2,
      reason: "Goodwill",
    });
    const chats = [];
    for (let i = 0; i < 8; i++) chats.push(await conversation(c));
    for (const chat of chats)
      expect((await reply(c, chat.id)).status).toBe(201);
    await Promise.all([drain(), drain(), drain()]);
    await drain();
    expect(sent).toHaveLength(5);
    expect((await c.client.ok("/billing/subscription")).messages).toMatchObject(
      {
        sent: 5,
        fromPlan: 3,
        credits: 0,
        remaining: 0,
      },
    );
    const states = (await outbound(c)).map((m) => m.status).sort();
    expect(states).toEqual([
      ...Array<string>(3).fill("FAILED"),
      ...Array<string>(5).fill("SENT"),
    ]);
    const response = await reply(c, chats[0]!.id);
    expect(response.status).toBe(403);
    expect(await response.text()).toContain(
      "This month's messages are used up",
    );
    // Customers can still write, and the team still sees it.
    await receive(c, chats[0]!.from, "Are you there?");
    expect(
      await db.emailOutbox.count({
        where: { recipient: c.client.email, subject: { contains: "used up" } },
      }),
    ).toBe(1);
    await admin.refused(
      400,
      `/admin/tenants/${c.client.tenantId}/credits`,
      "POST",
      { messages: -1, reason: "Too many" },
    );
  });
});
describe.sequential("numbers managed by the platform", () => {
  it("uses the super admin's Meta app, and only the super admin can choose that", async () => {
    const admin = await superAdmin(db),
      client = await new Client().register(),
      meta = account();
    const input = {
      label: "Managed",
      phoneNumberId: meta.phones[0],
      wabaId: meta.waba,
    };
    const path = `/admin/tenants/${client.tenantId}/connections`;
    expect(
      await admin.refused(400, path, "POST", {
        ...input,
        managedByPlatform: true,
      }),
    ).toContain("Meta app");
    expect(
      await admin.refused(400, "/admin/integrations/meta", "PATCH", {
        appId: meta.app,
        appSecret: "wrong",
        systemToken: meta.token,
      }),
    ).toContain("App ID and App Secret");
    const settings = await admin.ok("/admin/integrations/meta", "PATCH", {
      appId: meta.app,
      appSecret: meta.secret,
      systemToken: meta.token,
    });
    expect(settings.meta.status).toBe("ACTIVE");
    expect(JSON.stringify(settings)).not.toContain(meta.secret);
    expect(JSON.stringify(settings)).not.toContain(meta.token);
    await client.refused(400, "/whatsapp/connections", "POST", {
      ...input,
      managedByPlatform: true,
    });
    await client.refused(403, path, "POST", input);
    await client.refused(403, "/admin/integrations");
    expect(
      await admin.refused(400, path, "POST", {
        ...input,
        wabaId: foreignAccount,
        managedByPlatform: true,
      }),
    ).toContain("App Review");
    const saved = await admin.ok(path, "POST", {
      ...input,
      managedByPlatform: true,
    });
    expect(saved).toMatchObject({ mode: "PLATFORM", status: "ACTIVE" });
    const from = newCustomer();
    const payload = envelope(meta.phones[0]!, {
      messages: [
        {
          id: `wamid.${randomUUID()}`,
          from,
          type: "text",
          text: { body: "Hi" },
        },
      ],
    });
    expect((await webhook("", payload, meta.secret)).status).toBe(200);
    // The per-number address belongs to businesses with their own Meta app.
    expect((await webhook(`/${saved.id}`, payload, meta.secret)).status).toBe(
      403,
    );
    await drain();
    const chat = await db.conversation.findFirstOrThrow({
      where: { tenantId: client.tenantId },
    });
    await client.ok(`/conversations/${chat.id}/messages`, "POST", {
      text: "Hello",
      idempotencyKey: randomUUID(),
    });
    await drain();
    expect(sent).toMatchObject([{ token: meta.token, body: { to: from } }]);
    expect(
      await db.platformAuditLog.count({
        where: { resourceId: client.tenantId, action: "whatsapp.connected" },
      }),
    ).toBe(1);
  });
  it("cannot read saved secrets that were moved to another record", async () => {
    await writeIntegration(
      db,
      "razorpay",
      { keyId: "rzp_test_a" },
      { keySecret: "a", webhookSecret: "b" },
    );
    const row = await db.integrationSetting.findUniqueOrThrow({
      where: { id: "razorpay" },
    });
    await db.integrationSetting.update({
      where: { id: "meta" },
      data: { secretCipher: row.secretCipher },
    });
    expect(
      (await webhook("", envelope("1", { messages: [] }), "anything")).status,
    ).toBe(500);
  });
});
