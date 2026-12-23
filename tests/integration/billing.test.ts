import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDatabase } from "../../packages/database/src";
import { runBillingAutomation } from "../../packages/core/src";
import {
  base,
  cleanup,
  Client,
  fakeProvider,
  origin,
  sign,
  superAdmin,
  track,
} from "./support";
const db = createDatabase();
const DAY = 86400000;
const keyId = "rzp_test_ABC123",
  keySecret = "secret-from-razorpay";
interface Subscription {
  id: string;
  status: string;
  plan_id: string;
  current_end: number | null;
  payments: Array<{ id: string; amount: number }>;
}
const plans = new Map<string, { amount: number; period: string }>(),
  subscriptions = new Map<string, Subscription>(),
  links = new Map<
    string,
    { id: string; amount: number; status: string; paid?: string }
  >();
let planCalls = 0,
  subscriptionCalls = 0,
  offline = false;
const cancelled: Array<{ id: string; atEnd: boolean }> = [];
let close: () => Promise<void>;
let admin: Client;
let webhookSecret = "";
const ids: Record<string, string> = {};
const uid = (prefix: string) =>
  `${prefix}_${randomUUID().replaceAll("-", "").slice(0, 14)}`;
const seconds = (date: number) => Math.floor(date / 1000);
beforeAll(async () => {
  admin = await superAdmin(db);
  close = await fakeProvider(({ method, path, query, authorization, body }) => {
    if (offline) return { status: 503, body: {} };
    if (
      authorization !==
      `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`
    )
      return { status: 401, body: { error: { description: "Auth failed" } } };
    const [resource, id, action] = path.replace("/razorpay/v1/", "").split("/");
    if (resource === "plans") {
      if (method === "GET") return { body: { items: [] } };
      planCalls++;
      const plan = uid("plan"),
        item = body.item as { amount: number; currency: string };
      expect(item.currency).toBe("INR");
      plans.set(plan, { amount: item.amount, period: String(body.period) });
      return { body: { id: plan } };
    }
    if (resource === "subscriptions") {
      if (!id) {
        subscriptionCalls++;
        const value: Subscription = {
          id: uid("sub"),
          status: "created",
          plan_id: String(body.plan_id),
          current_end: null,
          payments: [],
        };
        subscriptions.set(value.id, value);
        return {
          body: { ...value, short_url: `https://rzp.io/i/${value.id}` },
        };
      }
      const value = subscriptions.get(id);
      if (!value) return null;
      if (action === "cancel") {
        cancelled.push({ id, atEnd: body.cancel_at_cycle_end === 1 });
        if (body.cancel_at_cycle_end !== 1) value.status = "cancelled";
      }
      return { body: value };
    }
    if (resource === "invoices") {
      const value = subscriptions.get(query.get("subscription_id")!)!;
      return {
        body: {
          items: value.payments.map((p) => ({
            status: "paid",
            payment_id: p.id,
            amount: p.amount,
            currency: "INR",
            paid_at: seconds(Date.now()),
          })),
        },
      };
    }
    if (resource === "payment_links") {
      if (!id) {
        const value = {
          id: uid("plink"),
          amount: Number(body.amount),
          status: "created",
        };
        links.set(value.id, value);
        return {
          body: { ...value, short_url: `https://rzp.io/l/${value.id}` },
        };
      }
      const value = links.get(id)!;
      return {
        body: {
          id: value.id,
          status: value.status,
          payments: value.paid
            ? [
                {
                  payment_id: value.paid,
                  amount: value.amount,
                  status: "captured",
                },
              ]
            : null,
        },
      };
    }
    return null;
  });
  for (const [name, monthly, contacts] of [
    ["Starter", 99900, 50],
    ["Growth", 249900, 500],
  ] as const) {
    const plan = await admin.ok("/admin/plans", "POST", {
      name,
      monthlyPaise: monthly,
      yearlyPaise: monthly * 10,
      maxNumbers: 1,
      maxMembers: 3,
      maxContacts: contacts,
      maxBots: 5,
      monthlyMessages: 5000,
    });
    ids[name] = plan.id;
  }
  const pack = await admin.ok("/admin/packs", "POST", {
    name: "1,000 extra messages",
    messages: 1000,
    pricePaise: 19900,
  });
  ids.pack = pack.id;
});
afterAll(async () => {
  await close();
  await cleanup(db);
});
const buy = (client: Client, plan = "Starter", interval = "MONTHLY") =>
  client.ok("/billing/checkout", "POST", {
    kind: "SUBSCRIPTION",
    planId: ids[plan],
    interval,
  });
const topup = (client: Client) =>
  client.ok("/billing/checkout", "POST", { kind: "TOPUP", packId: ids.pack });
const summary = (client: Client) => client.ok("/billing/subscription");
const automation = () => runBillingAutomation(db);
/** Skip the waiting time between two checks of the same checkout. */
const recheck = async () => {
  await db.billingCheckout.updateMany({ data: { lastCheckedAt: null } });
  return automation();
};
async function refOf(checkoutId: string) {
  return (
    await db.billingCheckout.findUniqueOrThrow({ where: { id: checkoutId } })
  ).providerRef!;
}
async function send(payload: object, eventId = uid("evt"), secret?: string) {
  const body = JSON.stringify(payload);
  const res = await fetch(`${base}/webhooks/razorpay`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Razorpay-Signature": sign(body, secret ?? webhookSecret),
      "X-Razorpay-Event-Id": eventId,
    },
    body,
  });
  return {
    status: res.status,
    body: (await res.json()) as { result?: string },
  };
}
function subscriptionEvent(
  event: string,
  sub: Subscription,
  payment?: { id: string; amount: number; currency?: string },
  at = Date.now(),
) {
  return {
    entity: "event",
    event,
    created_at: seconds(at),
    payload: {
      subscription: { entity: { ...sub, payments: undefined } },
      ...(payment
        ? {
            payment: {
              entity: {
                currency: "INR",
                status: "captured",
                created_at: seconds(at),
                ...payment,
              },
            },
          }
        : {}),
    },
  };
}
/** The customer pays on Razorpay. Whether our server hears about it is a separate step. */
function charge(ref: string, end: number) {
  const sub = subscriptions.get(ref)!;
  const payment = { id: uid("pay"), amount: plans.get(sub.plan_id)!.amount };
  Object.assign(sub, { status: "active", current_end: seconds(end) });
  sub.payments.push(payment);
  return { sub, payment };
}
async function subscribe(client: Client, plan = "Starter") {
  const checkout = await buy(client, plan);
  const ref = await refOf(checkout.id),
    end = Date.now() + 30 * DAY;
  const { sub, payment } = charge(ref, end);
  const result = await send(
    subscriptionEvent("subscription.charged", sub, payment),
  );
  expect(result).toMatchObject({ status: 200, body: { result: "APPLIED" } });
  return { checkout, ref, end };
}
describe.sequential("trying it without a payment account", () => {
  it("lets the owner try every step with pretend money", async () => {
    const client = await new Client().register(),
      stranger = await new Client().register();
    const checkout = await buy(client);
    expect(checkout).toMatchObject({ provider: "MOCK", status: "PENDING" });
    expect((await summary(client)).source).toBe("FREE");
    await stranger.refused(404, `/billing/checkout/${checkout.id}`);
    await stranger.refused(
      400,
      `/billing/checkout/${checkout.id}/test-payment`,
      "POST",
      { succeed: true },
    );
    const path = `/billing/checkout/${checkout.id}/test-payment`;
    expect((await client.ok(path, "POST", { succeed: true })).status).toBe(
      "ACTIVE",
    );
    await client.refused(400, path, "POST", { succeed: true });
    expect(await summary(client)).toMatchObject({
      source: "MOCK",
      planName: "Starter",
      limits: { contacts: 50, messages: 5000 },
    });
    const credits = await topup(client);
    await client.ok(`/billing/checkout/${credits.id}/test-payment`, "POST", {
      succeed: true,
    });
    expect((await summary(client)).messages.credits).toBe(1000);
    // Pretend money never counts as income.
    expect((await admin.ok("/admin/setup")).revenue).toMatchObject({
      paidThisMonthPaise: 0,
      subscribers: 0,
    });
  });
});
describe.sequential("connecting Razorpay", () => {
  it("checks the keys before saving and never shows the secret again", async () => {
    const save = (keySecret?: string) => ({ keyId, keySecret });
    expect(
      await admin.refused(
        400,
        "/admin/integrations/razorpay",
        "PATCH",
        save("wrong"),
      ),
    ).toContain("rejected the API keys");
    await admin.refused(
      400,
      "/admin/integrations/razorpay",
      "PATCH",
      save(undefined),
    );
    const client = await new Client().register();
    await client.refused(
      403,
      "/admin/integrations/razorpay",
      "PATCH",
      save(keySecret),
    );
    const saved = await admin.ok(
      "/admin/integrations/razorpay",
      "PATCH",
      save(keySecret),
    );
    webhookSecret = saved.razorpay.webhookSecret;
    expect(saved.razorpay).toMatchObject({
      status: "ACTIVE",
      keyId,
      webhookUrl: `${origin}/api/v1/webhooks/razorpay`,
    });
    expect(JSON.stringify(saved)).not.toContain(keySecret);
    expect(
      JSON.stringify(await db.integrationSetting.findMany()),
    ).not.toContain(keySecret);
    // Saving again without the secret keeps it, and keeps the webhook working.
    const again = await admin.ok(
      "/admin/integrations/razorpay",
      "PATCH",
      save(undefined),
    );
    expect(again.razorpay.webhookSecret).toBe(webhookSecret);
    expect(await client.ok("/billing/overview")).toMatchObject({
      paymentMode: "RAZORPAY",
      testMode: true,
    });
    const checkout = await buy(client);
    await client.refused(
      400,
      `/billing/checkout/${checkout.id}/test-payment`,
      "POST",
      { succeed: true },
    );
  });
});
describe.sequential("automatic subscriptions", () => {
  it("adds GST, opens one payment page per purchase, and unlocks only after payment", async () => {
    await admin.ok("/admin/integrations/business", "PATCH", {
      legalName: "Example Studio",
      gstin: "",
      address: "Chennai",
      taxPercent: 18,
    });
    const client = await new Client().register(),
      before = subscriptionCalls,
      plansBefore = planCalls;
    const first = await buy(client),
      second = await buy(client);
    expect(first).toMatchObject({
      basePaise: 99900,
      taxPaise: 17982,
      totalPaise: 117882,
      url: expect.stringContaining("https://rzp.io/"),
    });
    expect(second.id).toBe(first.id);
    expect(subscriptionCalls - before).toBe(1);
    // Returning to the site proves nothing.
    expect((await client.ok(`/billing/checkout/${first.id}`)).status).toBe(
      "PENDING",
    );
    expect((await summary(client)).source).toBe("FREE");
    const other = await new Client().register();
    await buy(other);
    expect(planCalls - plansBefore).toBe(1);
    const ref = await refOf(first.id),
      end = Date.now() + 30 * DAY;
    const { sub, payment } = charge(ref, end);
    const charged = subscriptionEvent("subscription.charged", sub, payment);
    expect((await send(charged, uid("evt"), "guess")).status).toBe(403);
    expect((await summary(client)).source).toBe("FREE");
    // Razorpay repeats events, sometimes at the same moment.
    const event = uid("evt");
    const results = await Promise.all([
      send(charged, event),
      send(charged, event),
      send(charged),
      send(charged),
    ]);
    expect(results.every((r) => r.status === 200)).toBe(true);
    const value = await summary(client);
    expect(value).toMatchObject({
      source: "RAZORPAY",
      planName: "Starter",
      interval: "MONTHLY",
      cancelAtPeriodEnd: false,
    });
    expect(new Date(value.expiresAt).getTime()).toBe(
      seconds(end) * 1000 + 3 * DAY,
    );
    const { items } = await client.ok("/billing/payments");
    expect(items).toHaveLength(1);
    const receipt = await client.ok(`/billing/payments/${items[0].id}`);
    expect(receipt).toMatchObject({
      totalPaise: 117882,
      taxPaise: 17982,
      customer: "Shop",
      seller: { legalName: "Example Studio" },
    });
    await other.refused(404, `/billing/payments/${items[0].id}`);
    expect(
      await db.emailOutbox.count({
        where: {
          recipient: client.email,
          subject: { startsWith: "Payment received" },
        },
      }),
    ).toBe(1);
    expect(
      await client.refused(400, "/billing/checkout", "POST", {
        kind: "SUBSCRIPTION",
        planId: ids.Starter,
        interval: "MONTHLY",
      }),
    ).toContain("already on this plan");
  });
  it("works even when Razorpay's notification never arrives", async () => {
    const client = await new Client().register();
    const checkout = await buy(client);
    charge(await refOf(checkout.id), Date.now() + 30 * DAY);
    await recheck();
    expect((await summary(client)).source).toBe("RAZORPAY");
    const visitor = await new Client().register();
    const second = await buy(visitor);
    charge(await refOf(second.id), Date.now() + 30 * DAY);
    // Coming back from the payment page checks at once.
    expect((await visitor.ok(`/billing/checkout/${second.id}`)).status).toBe(
      "ACTIVE",
    );
    expect((await summary(visitor)).planName).toBe("Starter");
  });
  it("keeps working when Razorpay is down for a while", async () => {
    const client = await new Client().register();
    const checkout = await buy(client);
    offline = true;
    try {
      await recheck();
      expect((await client.ok(`/billing/checkout/${checkout.id}`)).status).toBe(
        "PENDING",
      );
      await client.refused(400, "/billing/checkout", "POST", {
        kind: "TOPUP",
        packId: ids.pack,
      });
    } finally {
      offline = false;
    }
    charge(await refOf(checkout.id), Date.now() + 30 * DAY);
    await recheck();
    expect((await summary(client)).source).toBe("RAZORPAY");
  });
  it("unlocks nothing for a wrong amount or currency, and asks the admin to look", async () => {
    const client = await new Client().register();
    const checkout = await buy(client);
    const sub = subscriptions.get(await refOf(checkout.id))!;
    const active = {
      ...sub,
      status: "active",
      current_end: seconds(Date.now() + 30 * DAY),
    };
    for (const payment of [
      { id: uid("pay"), amount: 100 },
      { id: uid("pay"), amount: 117882, currency: "USD" },
    ])
      expect(
        (await send(subscriptionEvent("subscription.charged", active, payment)))
          .body.result,
      ).toBe("AMOUNT_MISMATCH");
    expect((await summary(client)).source).toBe("FREE");
    expect((await admin.ok("/admin/setup")).revenue.reviewPayments).toBe(2);
    expect(
      await db.emailOutbox.count({
        where: {
          recipient: admin.email,
          subject: { startsWith: "Check a payment" },
        },
      }),
    ).toBe(2);
  });
  it("renews, survives a failed renewal for 3 days, then returns to the free plan", async () => {
    const client = await new Client().register();
    const { ref, end } = await subscribe(client);
    const next = end + 30 * DAY;
    const renewed = charge(ref, next);
    await send(
      subscriptionEvent("subscription.charged", renewed.sub, renewed.payment),
    );
    const paidUntil = seconds(next) * 1000;
    const expiry = async () =>
      new Date((await summary(client)).expiresAt).getTime();
    expect(await expiry()).toBe(paidUntil + 3 * DAY);
    // An older event delivered late must not shorten or change anything.
    const old = {
      ...renewed.sub,
      status: "pending",
      current_end: seconds(end),
    };
    await send(
      subscriptionEvent(
        "subscription.pending",
        old,
        undefined,
        Date.now() - DAY,
      ),
    );
    expect(await expiry()).toBe(paidUntil + 3 * DAY);
    expect((await client.ok("/billing/overview")).renewal.status).toBe(
      "ACTIVE",
    );
    // Bank refuses the next month. Razorpay already reports the new month's dates.
    const failing = {
      ...renewed.sub,
      status: "pending",
      current_end: seconds(next + 30 * DAY),
    };
    subscriptions.set(ref, failing);
    await send(
      subscriptionEvent(
        "subscription.pending",
        failing,
        undefined,
        Date.now() + 1000,
      ),
    );
    expect(await expiry()).toBe(paidUntil + 3 * DAY);
    expect((await client.ok("/billing/overview")).renewal.status).toBe(
      "PAST_DUE",
    );
    expect(
      await db.emailOutbox.count({
        where: {
          recipient: client.email,
          subject: { contains: "did not go through" },
        },
      }),
    ).toBe(1);
    // They can pay again right away, although it is the same plan.
    const retry = await buy(client);
    expect(retry.status).toBe("PENDING");
    await db.tenantSubscription.update({
      where: { tenantId: client.tenantId },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    expect(await summary(client)).toMatchObject({
      source: "FREE",
      active: true,
      previousPlanName: "Starter",
    });
  });
  it("stops the old automatic payment after an upgrade and ignores its late events", async () => {
    const client = await new Client().register();
    const old = await subscribe(client);
    const upgraded = await subscribe(client, "Growth");
    expect((await summary(client)).planName).toBe("Growth");
    await recheck();
    expect(cancelled).toContainEqual({ id: old.ref, atEnd: false });
    expect(cancelled.some((c) => c.id === upgraded.ref)).toBe(false);
    const late = charge(old.ref, Date.now() + 90 * DAY);
    await send(
      subscriptionEvent("subscription.charged", late.sub, late.payment),
    );
    expect((await summary(client)).planName).toBe("Growth");
    // Downgrade refused while it would not fit.
    await db.contact.createMany({
      data: Array.from({ length: 51 }, (_, i) => ({
        tenantId: client.tenantId,
        name: "C",
        phone: `+9190000${String(i).padStart(5, "0")}`,
        source: "test",
      })),
    });
    expect(
      await client.refused(400, "/billing/checkout", "POST", {
        kind: "SUBSCRIPTION",
        planId: ids.Starter,
        interval: "MONTHLY",
      }),
    ).toContain("51 contacts (limit 50)");
  });
  it("keeps the plan a customer actually paid for, whichever page they used", async () => {
    const client = await new Client().register();
    const starter = await buy(client),
      growth = await buy(client, "Growth");
    // Two tabs open; the customer pays the first one.
    const paid = charge(await refOf(starter.id), Date.now() + 30 * DAY);
    await send(
      subscriptionEvent("subscription.charged", paid.sub, paid.payment),
    );
    await recheck();
    expect((await summary(client)).planName).toBe("Starter");
    expect(cancelled.some((c) => c.id === paid.sub.id)).toBe(false);
    const other = await refOf(growth.id);
    expect(cancelled).toContainEqual({ id: other, atEnd: false });
  });
  it("cancels at the end of the paid time", async () => {
    const client = await new Client().register();
    await client.refused(400, "/billing/cancel-renewal", "POST");
    const { ref, end } = await subscribe(client);
    const value = await client.ok("/billing/cancel-renewal", "POST");
    expect(cancelled).toContainEqual({ id: ref, atEnd: true });
    expect(value).toMatchObject({ active: true, cancelAtPeriodEnd: true });
    expect(new Date(value.expiresAt).getTime()).toBe(seconds(end) * 1000);
    const sub = subscriptions.get(ref)!;
    sub.status = "cancelled";
    await send(subscriptionEvent("subscription.cancelled", sub));
    expect(await summary(client)).toMatchObject({
      active: true,
      planName: "Starter",
      expiresAt: value.expiresAt,
    });
    // An offline renewal afterwards is not overwritten by the old subscription.
    await admin.ok(`/admin/tenants/${client.tenantId}/payments`, "POST", {
      planId: ids.Growth,
      interval: "YEARLY",
      basePaise: 2499000,
      reference: "Bank transfer 1234",
    });
    await send(
      subscriptionEvent(
        "subscription.completed",
        { ...sub, status: "completed" },
        undefined,
        Date.now() + 2000,
      ),
    );
    expect(await summary(client)).toMatchObject({
      source: "OFFLINE",
      planName: "Growth",
    });
  });
});
describe.sequential("message packs", () => {
  it("adds purchased messages exactly once", async () => {
    const client = await new Client().register();
    const checkout = await topup(client);
    expect(checkout.totalPaise).toBe(23482);
    const link = links.get(await refOf(checkout.id))!;
    Object.assign(link, { status: "paid", paid: uid("pay") });
    const payload = {
      event: "payment_link.paid",
      created_at: seconds(Date.now()),
      payload: {
        payment_link: { entity: { id: link.id, status: "paid" } },
        payment: {
          entity: {
            id: link.paid,
            amount: link.amount,
            currency: "INR",
            status: "captured",
          },
        },
      },
    };
    await Promise.all([
      send(payload),
      send(payload),
      send(payload),
      recheck(),
      client.ok(`/billing/checkout/${checkout.id}`),
    ]);
    await recheck();
    expect((await summary(client)).messages.credits).toBe(1000);
    expect((await client.ok("/billing/payments")).total).toBe(1);
  });
  it("ignores events about other products in the same Razorpay account", async () => {
    const result = await send({
      event: "payment_link.paid",
      created_at: seconds(Date.now()),
      payload: {
        payment_link: { entity: { id: "plink_other", status: "paid" } },
      },
    });
    expect(result).toMatchObject({ status: 200, body: { result: "UNKNOWN" } });
    expect((await send({ event: "order.paid" })).body.result).toBe("IGNORED");
  });
});
describe.sequential("super admin controls", () => {
  it("adds a client who chooses their own password by email", async () => {
    const ownerEmail = `new-${randomUUID()}@example.com`;
    const input = {
      workspaceName: "New Bakery",
      ownerName: "Meera",
      ownerEmail: ` ${ownerEmail.toUpperCase()} `,
    };
    const tenant = await admin.ok("/admin/tenants", "POST", input);
    const user = await db.user.findUniqueOrThrow({
      where: { email: ownerEmail },
    });
    track(tenant.id, user.id);
    await admin.refused(409, "/admin/tenants", "POST", input);
    const mail = await db.emailOutbox.findFirstOrThrow({
      where: { recipient: ownerEmail },
    });
    const token = /#token=([a-f0-9]+)/.exec(mail.text)![1];
    const owner = new Client();
    await owner.ok("/auth/reset-password", "POST", {
      token,
      password: "MeeraPassword!2026",
    });
    await owner.ok("/auth/login", "POST", {
      email: ownerEmail,
      password: "MeeraPassword!2026",
    });
    const me = await owner.ok("/auth/me");
    expect(me).toMatchObject({ role: "OWNER", tenant: { name: "New Bakery" } });
    expect(me.user.emailVerifiedAt).not.toBeNull();
    await owner.refused(403, "/admin/tenants", "POST", input);
  });
  it("records cash or UPI payments, adding time without losing days", async () => {
    const client = await new Client().register();
    const path = `/admin/tenants/${client.tenantId}/payments`;
    const input = {
      planId: ids.Starter,
      interval: "MONTHLY",
      basePaise: 99900,
      reference: "UPI 4411",
    };
    await client.refused(403, path, "POST", input);
    const first = await admin.ok(path, "POST", input);
    const second = await admin.ok(path, "POST", input);
    const days =
      (new Date(second.expiresAt).getTime() -
        new Date(first.expiresAt).getTime()) /
      DAY;
    expect(days).toBeGreaterThanOrEqual(28);
    expect(days).toBeLessThanOrEqual(31);
    expect((await client.ok("/billing/payments")).total).toBe(2);
    const found = await admin.ok("/admin/payments?search=UPI%204411");
    expect(found.items[0]).toMatchObject({
      totalPaise: 117882,
      tenant: { name: "Shop" },
    });
    const automatic = await new Client().register();
    await subscribe(automatic);
    expect(
      await admin.refused(
        400,
        `/admin/tenants/${automatic.tenantId}/payments`,
        "POST",
        input,
      ),
    ).toContain("not charged twice");
  });
  it("reminds clients without automatic payment before their plan ends", async () => {
    const client = await new Client().register();
    await admin.ok(`/admin/tenants/${client.tenantId}/payments`, "POST", {
      planId: ids.Starter,
      interval: "MONTHLY",
      basePaise: 99900,
      reference: "Cash",
    });
    await db.tenantSubscription.update({
      where: { tenantId: client.tenantId },
      data: { expiresAt: new Date(Date.now() + 3 * DAY) },
    });
    await automation();
    await automation();
    expect(
      await db.emailOutbox.count({
        where: { recipient: client.email, subject: { contains: "ends soon" } },
      }),
    ).toBe(1);
  });
  it("stops charging a client whose plan the admin replaces or cancels", async () => {
    for (const change of [
      { planId: ids.Growth, status: "ACTIVE" },
      { planId: ids.Starter, status: "CANCELLED" },
    ]) {
      const client = await new Client().register();
      const { ref } = await subscribe(client);
      const { revision } = await summary(client);
      await admin.ok(
        `/admin/tenants/${client.tenantId}/subscription`,
        "PATCH",
        {
          ...change,
          expiresAt: new Date(Date.now() + 60 * DAY).toISOString(),
          revision,
          reason: "Changed by admin",
        },
      );
      await recheck();
      expect(cancelled).toContainEqual({ id: ref, atEnd: false });
      const sub = subscriptions.get(ref)!;
      await send(subscriptionEvent("subscription.cancelled", sub));
      expect(await summary(client)).toMatchObject(
        change.status === "ACTIVE"
          ? { source: "MANUAL", planName: "Growth", active: true }
          : { status: "CANCELLED", active: false },
      );
    }
  });
  it("keeps exactly one free starting plan", async () => {
    const free = await db.subscriptionPlan.findFirstOrThrow({
      where: { isDefault: true },
    });
    const values = {
      name: "New free",
      monthlyPaise: 0,
      yearlyPaise: 0,
      maxNumbers: 1,
      maxMembers: 1,
      maxContacts: 100,
      maxBots: 1,
      monthlyMessages: 500,
      isDefault: true,
    };
    await admin.refused(400, "/admin/plans", "POST", {
      ...values,
      monthlyPaise: 100,
    });
    const plan = await admin.ok("/admin/plans", "POST", values);
    try {
      expect(
        await db.subscriptionPlan.count({ where: { isDefault: true } }),
      ).toBe(1);
      expect(
        (await summary(await new Client().register())).limits.messages,
      ).toBe(500);
      expect((await (await fetch(`${base}/pricing`)).json()).plans[0].id).toBe(
        plan.id,
      );
    } finally {
      await db.subscriptionPlan.delete({ where: { id: plan.id } });
      await db.subscriptionPlan.update({
        where: { id: free.id },
        data: { isDefault: true },
      });
    }
  });
});
