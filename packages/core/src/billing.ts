import type {
  BillingCheckout,
  Prisma,
  PrismaClient,
  SubscriptionPlan,
} from "@portalflow/database";
import { z } from "zod";
import { lockTenant, subscriptionSummary } from "./entitlements";
import { noticeOwners, noticePlatform, rupees, webOrigin } from "./notices";
import {
  parseRazorpayEvent,
  PaymentError,
  RazorpayProvider,
  type BillingInterval,
  type ProviderUpdate,
} from "./payment-providers";
import { businessProfile, readIntegration } from "./settings";
/** Banks can take a little time to collect a renewal; the plan stays on meanwhile. */
export const GRACE_DAYS = 3;
const DAY = 86400000;
const planSnapshot = z.object({
  planName: z.string(),
  planRevision: z.number(),
  monthlyPaise: z.number(),
  yearlyPaise: z.number(),
  maxNumbers: z.number(),
  maxMembers: z.number(),
  maxContacts: z.number(),
  maxBots: z.number(),
  monthlyMessages: z.number(),
});
const packSnapshot = z.object({ messages: z.number().int().positive() });
export const snapshotPlan = (plan: SubscriptionPlan) =>
  planSnapshot.parse({
    planName: plan.name,
    planRevision: plan.revision,
    monthlyPaise: plan.monthlyPaise,
    yearlyPaise: plan.yearlyPaise,
    maxNumbers: plan.maxNumbers,
    maxMembers: plan.maxMembers,
    maxContacts: plan.maxContacts,
    maxBots: plan.maxBots,
    monthlyMessages: plan.monthlyMessages,
  });
export type PaymentMode = "RAZORPAY" | "MOCK" | "NONE";
/** Pretend payments exist only outside production, so nobody can upgrade for free on a live site. */
export async function paymentMode(
  db: PrismaClient | Prisma.TransactionClient,
): Promise<PaymentMode> {
  if (await db.integrationSetting.count({ where: { id: "razorpay" } }))
    return "RAZORPAY";
  return process.env.NODE_ENV === "production" ? "NONE" : "MOCK";
}
export async function razorpay(db: PrismaClient) {
  const value = await readIntegration(db, "razorpay");
  if (!value)
    throw new PaymentError(
      "Online payments are not set up yet. Please contact support.",
    );
  return {
    account: value.keyId,
    provider: new RazorpayProvider(value.keyId, value.keySecret),
  };
}
export async function priceWithTax(
  db: PrismaClient | Prisma.TransactionClient,
  basePaise: number,
) {
  const { taxPercent } = await businessProfile(db);
  const taxPaise = Math.round((basePaise * taxPercent) / 100);
  return { basePaise, taxPaise, totalPaise: basePaise + taxPaise };
}
export function assertFits(
  summary: Awaited<ReturnType<typeof subscriptionSummary>>,
  plan: Pick<
    SubscriptionPlan,
    "maxContacts" | "maxBots" | "maxMembers" | "maxNumbers"
  >,
) {
  const over = [
    ["contacts", summary.usage.contacts, plan.maxContacts],
    ["chatbots", summary.usage.bots, plan.maxBots],
    [
      "team members and reserved invitations",
      summary.usage.members + summary.usage.invitations,
      plan.maxMembers,
    ],
    ["WhatsApp numbers", summary.usage.numbers, plan.maxNumbers],
  ].filter(([, used, limit]) => (used as number) > (limit as number));
  if (over.length)
    throw new PaymentError(
      `Current usage exceeds this plan: ${over.map(([name, used, limit]) => `${used} ${name} (limit ${limit})`).join(", ")}. Choose a larger plan or reduce usage first.`,
    );
}
type Purchase = { userId: string } & (
  | { kind: "SUBSCRIPTION"; planId: string; interval: BillingInterval }
  | { kind: "TOPUP"; packId: string }
);
export async function startCheckout(
  db: PrismaClient,
  tenantId: string,
  purchase: Purchase,
) {
  const mode = await paymentMode(db);
  if (mode === "NONE")
    throw new PaymentError(
      "Online payments are not set up yet. Please contact support.",
    );
  const checkout = await db.$transaction(async (tx) => {
    await lockTenant(tx, tenantId);
    let offer: {
      planId?: string;
      packId?: string;
      interval?: BillingInterval;
      description: string;
      base: number;
      snapshot: Prisma.InputJsonObject;
    };
    if (purchase.kind === "SUBSCRIPTION") {
      const plan = await tx.subscriptionPlan.findFirst({
        where: { id: purchase.planId, archived: false, isDefault: false },
      });
      if (!plan) throw new PaymentError("This plan is no longer available.");
      const summary = await subscriptionSummary(tx, tenantId);
      if (summary.status === "PAUSED" || summary.status === "CANCELLED")
        throw new PaymentError(
          "This workspace is paused by the administrator. Please contact support.",
        );
      const current = await tx.tenantSubscription.findUnique({
        where: { tenantId },
      });
      const failing =
        !!current?.checkoutId &&
        (await tx.billingCheckout.count({
          where: { id: current.checkoutId, status: "PAST_DUE" },
        })) > 0;
      if (
        !failing &&
        summary.source === mode &&
        summary.planId === plan.id &&
        summary.interval === purchase.interval &&
        !summary.cancelAtPeriodEnd &&
        summary.active
      )
        throw new PaymentError("You are already on this plan.");
      assertFits(summary, plan);
      offer = {
        planId: plan.id,
        interval: purchase.interval,
        description: `${plan.name} plan, ${purchase.interval.toLowerCase()}`,
        base:
          purchase.interval === "MONTHLY"
            ? plan.monthlyPaise
            : plan.yearlyPaise,
        snapshot: snapshotPlan(plan),
      };
    } else {
      const pack = await tx.messagePack.findFirst({
        where: { id: purchase.packId, archived: false },
      });
      if (!pack)
        throw new PaymentError("This message pack is no longer available.");
      offer = {
        packId: pack.id,
        description: pack.name,
        base: pack.pricePaise,
        snapshot: { messages: pack.messages },
      };
    }
    if (offer.base < 100)
      throw new PaymentError(
        "This item has no price yet. Please contact support.",
      );
    const price = await priceWithTax(tx, offer.base);
    const same = {
      tenantId,
      kind: purchase.kind,
      provider: mode,
      status: "PENDING",
    };
    // A double click or a second tab gets the same payment page, never two charges.
    const open = await tx.billingCheckout.findFirst({
      where: {
        ...same,
        planId: offer.planId ?? null,
        packId: offer.packId ?? null,
        interval: offer.interval ?? null,
        totalPaise: price.totalPaise,
        cancelState: null,
        createdAt: { gt: new Date(Date.now() - 3600000) },
      },
      orderBy: { createdAt: "desc" },
    });
    if (open?.url) return open;
    if (purchase.kind === "SUBSCRIPTION")
      await tx.billingCheckout.updateMany({
        where: { ...same, cancelState: null },
        data: { cancelState: "NOW" },
      });
    return tx.billingCheckout.create({
      data: {
        ...same,
        planId: offer.planId,
        packId: offer.packId,
        interval: offer.interval,
        description: offer.description,
        ...price,
        snapshot: offer.snapshot,
        createdBy: purchase.userId,
      },
    });
  });
  if (checkout.url) return checkout;
  try {
    const created = await openPaymentPage(db, checkout, mode, purchase.userId);
    return await db.billingCheckout.update({
      where: { id: checkout.id },
      data: { providerRef: created.ref, url: created.url },
    });
  } catch (error) {
    await db.billingCheckout.update({
      where: { id: checkout.id },
      data: {
        status: "FAILED",
        lastError:
          error instanceof PaymentError ? error.message : "Checkout failed",
      },
    });
    throw error;
  }
}
async function openPaymentPage(
  db: PrismaClient,
  checkout: BillingCheckout,
  mode: PaymentMode,
  userId: string,
) {
  const returnUrl = `${webOrigin()}/dashboard/billing?checkout=${checkout.id}`;
  if (mode === "MOCK")
    return {
      ref: `mock_${checkout.id}`,
      url: `${webOrigin()}/dashboard/billing/test-payment?checkout=${checkout.id}`,
    };
  const { provider, account } = await razorpay(db);
  const user = await db.user.findUniqueOrThrow({ where: { id: userId } });
  const request = {
    checkoutId: checkout.id,
    tenantId: checkout.tenantId,
    description: checkout.description,
    totalPaise: checkout.totalPaise,
    customer: { name: user.name, email: user.email },
    returnUrl,
  };
  if (checkout.kind === "TOPUP") return provider.createOneTime(request);
  const interval = checkout.interval as BillingInterval;
  const key = {
    account,
    planId: checkout.planId!,
    interval,
    amountPaise: checkout.totalPaise,
    name: checkout.description,
  };
  const known = await db.providerPlan.findUnique({
    where: { account_planId_interval_amountPaise_name: key },
  });
  const planId =
    known?.providerPlanId ??
    (await provider.createPlan(
      checkout.description,
      interval,
      checkout.totalPaise,
    ));
  if (!known)
    await db.providerPlan.createMany({
      data: [{ ...key, providerPlanId: planId }],
      skipDuplicates: true,
    });
  return provider.createSubscription({ ...request, planId, interval });
}
export type ApplyResult = "APPLIED" | "UNKNOWN" | "AMOUNT_MISMATCH";
/**
 * The only place where money changes access. Input always comes from a verified webhook or
 * a direct provider lookup. Repeats and out-of-order events are harmless: payments are keyed
 * by provider ID and the paid-until date only moves forward.
 */
export async function applyProviderUpdate(
  tx: Prisma.TransactionClient,
  update: ProviderUpdate,
): Promise<ApplyResult> {
  const found = await tx.billingCheckout.findUnique({
    where: { providerRef: update.ref },
    select: { id: true, tenantId: true },
  });
  if (!found) return "UNKNOWN";
  await lockTenant(tx, found.tenantId);
  const checkout = await tx.billingCheckout.findUniqueOrThrow({
    where: { id: found.id },
    include: { tenant: true },
  });
  const { tenantId } = checkout;
  let mismatch = false;
  for (const payment of update.payments) {
    if (await tx.payment.count({ where: { providerPaymentId: payment.id } }))
      continue;
    const correct =
      payment.currency === "INR" && payment.amountPaise === checkout.totalPaise;
    mismatch ||= !correct;
    const saved = await tx.payment.create({
      data: {
        tenantId,
        checkoutId: checkout.id,
        provider: checkout.provider,
        providerPaymentId: payment.id,
        description: checkout.description,
        basePaise: correct ? checkout.basePaise : payment.amountPaise,
        taxPaise: correct ? checkout.taxPaise : 0,
        totalPaise: payment.amountPaise,
        currency: payment.currency,
        status: correct ? "PAID" : "REVIEW",
        paidAt: payment.paidAt,
      },
    });
    await noticePlatform(
      tx,
      `payment:${saved.id}`,
      correct
        ? `Payment received: ${rupees(payment.amountPaise)} from ${checkout.tenant.name}`
        : `Check a payment from ${checkout.tenant.name}`,
      correct
        ? `${checkout.tenant.name} paid ${rupees(payment.amountPaise)} for ${checkout.description}.`
        : `${checkout.tenant.name} paid an amount that does not match ${checkout.description}. Nothing was unlocked. Review it: ${webOrigin()}/admin`,
    );
    if (correct)
      await noticeOwners(
        tx,
        tenantId,
        `payment:${saved.id}`,
        `Payment received for ${checkout.description}`,
        `Thank you. We received ${rupees(payment.amountPaise)} for ${checkout.description}. Your receipt: ${webOrigin()}/dashboard/billing/receipts/${saved.id}`,
      );
  }
  if (mismatch) return "AMOUNT_MISMATCH";
  if (checkout.kind === "TOPUP") {
    if (
      update.status === "PAID" &&
      checkout.status !== "PAID" &&
      (await tx.payment.count({
        where: { checkoutId: checkout.id, status: "PAID" },
      }))
    ) {
      const { messages } = packSnapshot.parse(checkout.snapshot);
      await tx.billingCheckout.update({
        where: { id: checkout.id },
        data: { status: "PAID", lastEventAt: update.occurredAt },
      });
      await tx.tenant.update({
        where: { id: tenantId },
        data: { messageCredits: { increment: messages } },
      });
      await tx.auditLog.create({
        data: {
          tenantId,
          action: "messages.purchased",
          resourceId: checkout.id,
        },
      });
    } else if (update.status === "EXPIRED" && checkout.status === "PENDING")
      await tx.billingCheckout.update({
        where: { id: checkout.id },
        data: { status: "EXPIRED", lastEventAt: update.occurredAt },
      });
    return "APPLIED";
  }
  const paid = await tx.payment.count({
    where: { checkoutId: checkout.id, status: "PAID" },
  });
  const stale =
    !!checkout.lastEventAt && update.occurredAt < checkout.lastEventAt;
  // Only collected money moves the paid-until date. A failed renewal reports the new
  // cycle too, and that must not extend access.
  const currentEnd =
    paid &&
    update.currentEnd &&
    (!checkout.currentEnd ||
      (update.currentEnd > checkout.currentEnd &&
        (update.status === "ACTIVE" || update.payments.length > 0)))
      ? update.currentEnd
      : checkout.currentEnd;
  // An unpaid checkout that ends was simply abandoned.
  const ended = update.status === "ENDED" && !currentEnd;
  const status = stale
    ? checkout.status
    : ended
      ? "EXPIRED"
      : update.status === "PENDING" && checkout.status !== "PENDING"
        ? checkout.status
        : update.status;
  await tx.billingCheckout.update({
    where: { id: checkout.id },
    data: {
      status,
      currentEnd,
      ...(stale ? {} : { lastEventAt: update.occurredAt }),
      ...(status === "ENDED" || status === "EXPIRED"
        ? { cancelState: null }
        : {}),
    },
  });
  if (currentEnd)
    await grantPlan(
      tx,
      { ...checkout, status, currentEnd },
      checkout.currentEnd === null,
    );
  return "APPLIED";
}
async function grantPlan(
  tx: Prisma.TransactionClient,
  checkout: BillingCheckout & { currentEnd: Date; tenant: { name: string } },
  firstPayment: boolean,
) {
  const { tenantId } = checkout;
  const current = await tx.tenantSubscription.findUnique({
    where: { tenantId },
  });
  const other =
    current?.checkoutId && current.checkoutId !== checkout.id
      ? await tx.billingCheckout.findUnique({
          where: { id: current.checkoutId },
        })
      : null;
  const newerPlan =
    !!other &&
    other.createdAt > checkout.createdAt &&
    current!.expiresAt > new Date();
  // Only a first payment may switch plans. Late events for a plan the customer already
  // replaced never switch them back, and its automatic payment is stopped.
  if (current?.checkoutId !== checkout.id && (!firstPayment || newerPlan)) {
    if (["ACTIVE", "PAST_DUE"].includes(checkout.status))
      await tx.billingCheckout.update({
        where: { id: checkout.id },
        data: { cancelState: "NOW" },
      });
    if (firstPayment)
      await noticePlatform(
        tx,
        `duplicate:${checkout.id}`,
        `Possible double payment from ${checkout.tenant.name}`,
        `${checkout.tenant.name} paid for ${checkout.description} after already starting a newer plan. The newer plan was kept and the older automatic payment is being stopped. Consider refunding it in Razorpay.`,
      );
    return;
  }
  const ending =
    checkout.cancelState === "AT_PERIOD_END" || checkout.status === "ENDED";
  const data = {
    ...planSnapshot.parse(checkout.snapshot),
    planId: checkout.planId!,
    source: checkout.provider,
    status: "ACTIVE",
    interval: checkout.interval,
    checkoutId: checkout.id,
    cancelAtPeriodEnd: ending,
    expiresAt: new Date(
      checkout.currentEnd.getTime() + (ending ? 0 : GRACE_DAYS * DAY),
    ),
  };
  // Paying does not lift a deliberate administrator pause.
  const paused = current && current.status !== "ACTIVE";
  await tx.tenantSubscription.upsert({
    where: { tenantId },
    create: { ...data, tenantId },
    update: {
      ...data,
      ...(paused ? { status: current.status } : {}),
      revision: { increment: 1 },
    },
  });
  if (current?.checkoutId !== checkout.id) {
    // Paid after another checkout was opened: this one is now the plan, so keep it.
    if (checkout.cancelState === "NOW")
      await tx.billingCheckout.update({
        where: { id: checkout.id },
        data: { cancelState: null },
      });
    // Upgrade or plan change: stop the previous automatic payment.
    await tx.billingCheckout.updateMany({
      where: {
        tenantId,
        kind: "SUBSCRIPTION",
        id: { not: checkout.id },
        status: { in: ["ACTIVE", "PAST_DUE", "PENDING"] },
      },
      data: { cancelState: "NOW" },
    });
    await tx.auditLog.create({
      data: {
        tenantId,
        action: "subscription.started",
        resourceId: checkout.id,
      },
    });
  }
  if (checkout.status === "PAST_DUE")
    await noticeOwners(
      tx,
      tenantId,
      `past-due:${checkout.id}:${checkout.currentEnd.getTime()}`,
      "Your plan renewal payment did not go through",
      `We could not collect the renewal for ${checkout.description}. Your plan stays active until ${data.expiresAt.toLocaleDateString("en-IN", { dateStyle: "long", timeZone: "Asia/Kolkata" })}. Pay again or change plan: ${webOrigin()}/dashboard/billing`,
    );
}
/** Cancel future payments. The plan stays until the end of the time already paid for. */
export async function cancelRenewal(db: PrismaClient, tenantId: string) {
  const current = await db.tenantSubscription.findUnique({
    where: { tenantId },
  });
  const checkout = current?.checkoutId
    ? await db.billingCheckout.findFirst({
        where: {
          id: current.checkoutId,
          tenantId,
          status: { in: ["ACTIVE", "PAST_DUE"] },
        },
      })
    : null;
  if (!checkout?.providerRef || !checkout.currentEnd)
    throw new PaymentError("There is no automatic payment to cancel.");
  if (checkout.cancelState) return;
  if (checkout.provider === "RAZORPAY")
    await (
      await razorpay(db)
    ).provider.cancelSubscription(
      checkout.providerRef,
      checkout.status === "ACTIVE",
    );
  const end = checkout.currentEnd;
  await db.$transaction(async (tx) => {
    await lockTenant(tx, tenantId);
    await tx.billingCheckout.update({
      where: { id: checkout.id },
      data: { cancelState: "AT_PERIOD_END" },
    });
    await tx.tenantSubscription.updateMany({
      where: { tenantId, checkoutId: checkout.id },
      data: {
        cancelAtPeriodEnd: true,
        expiresAt: end,
        revision: { increment: 1 },
      },
    });
    await tx.auditLog.create({
      data: {
        tenantId,
        action: "subscription.cancelled",
        resourceId: checkout.id,
      },
    });
  });
}
/** Record money received outside the website (cash, UPI or bank transfer) and extend access. */
export async function recordOfflinePayment(
  tx: Prisma.TransactionClient,
  input: {
    tenantId: string;
    planId: string;
    interval: BillingInterval;
    basePaise: number;
    reference: string;
    recordedBy: string;
  },
) {
  const { tenantId } = input;
  await lockTenant(tx, tenantId);
  const plan = await tx.subscriptionPlan.findFirst({
    where: { id: input.planId, archived: false, isDefault: false },
  });
  if (!plan) throw new PaymentError("Choose an available paid plan.");
  const summary = await subscriptionSummary(tx, tenantId);
  if (
    summary.source === "RAZORPAY" &&
    summary.active &&
    !summary.cancelAtPeriodEnd
  )
    throw new PaymentError(
      "This client pays automatically through Razorpay. Cancel that first, so they are not charged twice.",
    );
  assertFits(summary, plan);
  const current = await tx.tenantSubscription.findUnique({
    where: { tenantId },
  });
  // Renewing the same plan early adds time to the end instead of losing the days left.
  const start =
    current?.planId === plan.id && current.expiresAt > new Date()
      ? current.expiresAt
      : new Date();
  const expiresAt = new Date(start);
  const months = input.interval === "MONTHLY" ? 1 : 12;
  expiresAt.setUTCMonth(expiresAt.getUTCMonth() + months);
  // 31 January plus one month is the last day of February, not early March.
  if (expiresAt.getUTCDate() !== start.getUTCDate()) expiresAt.setUTCDate(0);
  const price = await priceWithTax(tx, input.basePaise);
  const payment = await tx.payment.create({
    data: {
      tenantId,
      provider: "OFFLINE",
      providerPaymentId: `offline_${crypto.randomUUID()}`,
      description: `${plan.name} plan, ${input.interval.toLowerCase()}`,
      ...price,
      status: "PAID",
      reference: input.reference,
      recordedBy: input.recordedBy,
      paidAt: new Date(),
    },
  });
  const data = {
    ...snapshotPlan(plan),
    planId: plan.id,
    source: "OFFLINE",
    status: "ACTIVE",
    interval: input.interval,
    checkoutId: null,
    cancelAtPeriodEnd: false,
    expiresAt,
  };
  await tx.tenantSubscription.upsert({
    where: { tenantId },
    create: { ...data, tenantId },
    update: { ...data, revision: { increment: 1 } },
  });
  await noticeOwners(
    tx,
    tenantId,
    `payment:${payment.id}`,
    `Payment received for ${payment.description}`,
    `Thank you. We received ${rupees(payment.totalPaise)}. Your plan is active. Your receipt: ${webOrigin()}/dashboard/billing/receipts/${payment.id}`,
  );
  return payment;
}
/** Apply one webhook whose signature is already verified. A repeat is recognised by its ID. */
export async function receiveRazorpay(
  db: PrismaClient,
  payload: unknown,
  eventId: string,
) {
  return db.$transaction(async (tx) => {
    const key = { provider: "razorpay", externalId: eventId };
    const stored = await tx.webhookReceipt.createMany({
      data: [{ ...key, outcome: "RECEIVED" }],
      skipDuplicates: true,
    });
    if (!stored.count) return "DUPLICATE" as const;
    const update = parseRazorpayEvent(payload);
    const outcome = update ? await applyProviderUpdate(tx, update) : "IGNORED";
    await tx.webhookReceipt.update({
      where: { provider_externalId: key },
      data: { outcome },
    });
    await tx.integrationSetting.updateMany({
      where: { id: "razorpay" },
      data: { lastWebhookAt: new Date() },
    });
    return outcome;
  });
}
/** Ask the provider about one checkout and apply the answer. */
export async function syncCheckout(
  db: PrismaClient,
  checkout: BillingCheckout,
) {
  if (checkout.provider !== "RAZORPAY" || !checkout.providerRef) return;
  await db.billingCheckout.update({
    where: { id: checkout.id },
    data: { lastCheckedAt: new Date() },
  });
  const update = await (
    await razorpay(db)
  ).provider.check(checkout.providerRef, checkout.kind);
  await db.$transaction((tx) => applyProviderUpdate(tx, update));
}
/** Runs every minute in the worker, so nothing depends on a webhook arriving. */
export async function runBillingAutomation(db: PrismaClient) {
  const now = Date.now();
  const failures: string[] = [];
  const attempt = async (id: string, work: () => Promise<unknown>) => {
    try {
      await work();
    } catch (error) {
      failures.push(id);
      await db.billingCheckout.update({
        where: { id },
        data: {
          lastCheckedAt: new Date(),
          lastError:
            error instanceof PaymentError
              ? error.message
              : "Automatic check failed",
        },
      });
    }
  };
  const recheck = {
    OR: [
      { lastCheckedAt: null },
      { lastCheckedAt: { lt: new Date(now - 10 * 60000) } },
    ],
  };
  const cancellations = await db.billingCheckout.findMany({
    where: {
      cancelState: "NOW",
      AND: [
        recheck,
        {
          // Without a reference, its payment page may still be opening.
          OR: [
            { providerRef: { not: null } },
            { createdAt: { lt: new Date(now - 2 * 60000) } },
          ],
        },
      ],
    },
    orderBy: { lastCheckedAt: { sort: "asc", nulls: "first" } },
    take: 20,
  });
  for (const checkout of cancellations)
    await attempt(checkout.id, async () => {
      // The customer may have paid moments before this cancellation. Learn that first.
      await syncCheckout(db, checkout);
      const fresh = await db.billingCheckout.findUniqueOrThrow({
        where: { id: checkout.id },
      });
      if (fresh.cancelState !== "NOW") return;
      if (fresh.provider === "RAZORPAY" && fresh.providerRef)
        await (
          await razorpay(db)
        ).provider.cancelSubscription(fresh.providerRef, false);
      await db.billingCheckout.update({
        where: { id: fresh.id },
        data: {
          cancelState: null,
          status: fresh.currentEnd ? "ENDED" : "EXPIRED",
          lastError: null,
        },
      });
    });
  const due = await db.billingCheckout.findMany({
    where: {
      provider: "RAZORPAY",
      providerRef: { not: null },
      AND: { OR: [{ cancelState: null }, { cancelState: "AT_PERIOD_END" }] },
      OR: [
        {
          status: "PENDING",
          createdAt: { gt: new Date(now - 60 * 60000) },
          OR: [
            { lastCheckedAt: null },
            { lastCheckedAt: { lt: new Date(now - 60000) } },
          ],
        },
        {
          status: "PENDING",
          createdAt: { gt: new Date(now - 7 * DAY) },
          ...recheck,
        },
        {
          status: { in: ["ACTIVE", "PAST_DUE"] },
          currentEnd: {
            gt: new Date(now - 7 * DAY),
            lt: new Date(now + 3600000),
          },
          ...recheck,
        },
        {
          // Long unpaid, but the customer can still pay. Once a day is enough.
          status: { in: ["ACTIVE", "PAST_DUE"] },
          currentEnd: { lte: new Date(now - 7 * DAY) },
          lastCheckedAt: { lt: new Date(now - DAY) },
        },
      ],
    },
    orderBy: { lastCheckedAt: { sort: "asc", nulls: "first" } },
    take: 20,
  });
  for (const checkout of due)
    await attempt(checkout.id, () => syncCheckout(db, checkout));
  // Plans without automatic payment need a reminder before they return to the free plan.
  const expiring = await db.tenantSubscription.findMany({
    where: {
      status: "ACTIVE",
      source: { in: ["MANUAL", "OFFLINE"] },
      expiresAt: { gt: new Date(now), lt: new Date(now + 5 * DAY) },
      tenant: { suspendedAt: null },
    },
    orderBy: { expiresAt: "asc" },
    take: 200,
  });
  for (const sub of expiring)
    await db.$transaction((tx) =>
      noticeOwners(
        tx,
        sub.tenantId,
        `expiring:${sub.id}:${sub.expiresAt.getTime()}`,
        `Your ${sub.planName} plan ends soon`,
        `Your ${sub.planName} plan ends on ${sub.expiresAt.toLocaleDateString("en-IN", { dateStyle: "long", timeZone: "Asia/Kolkata" })}. Renew it to keep your limits: ${webOrigin()}/dashboard/billing`,
      ),
    );
  await db.webhookReceipt.deleteMany({
    where: { createdAt: { lt: new Date(now - 90 * DAY) } },
  });
  return { checked: due.length, cancelled: cancellations.length, failures };
}
/** Finish a pretend payment. Refused whenever real payments are configured or in production. */
export async function completeMockCheckout(
  db: PrismaClient,
  tenantId: string,
  checkoutId: string,
  succeed: boolean,
) {
  if ((await paymentMode(db)) !== "MOCK")
    throw new PaymentError("Test payments are turned off.");
  const checkout = await db.billingCheckout.findFirst({
    where: { id: checkoutId, tenantId, provider: "MOCK", status: "PENDING" },
  });
  if (!checkout?.providerRef)
    throw new PaymentError("This test payment is no longer open.");
  const now = new Date(),
    end = new Date(now);
  end.setUTCMonth(
    end.getUTCMonth() + (checkout.interval === "YEARLY" ? 12 : 1),
  );
  const topup = checkout.kind === "TOPUP";
  await db.$transaction((tx) =>
    applyProviderUpdate(tx, {
      ref: checkout.providerRef!,
      status: succeed
        ? topup
          ? "PAID"
          : "ACTIVE"
        : topup
          ? "EXPIRED"
          : "ENDED",
      currentEnd: succeed && !topup ? end : null,
      occurredAt: now,
      payments: succeed
        ? [
            {
              id: `mock_pay_${checkout.id}`,
              amountPaise: checkout.totalPaise,
              currency: "INR",
              paidAt: now,
            },
          ]
        : [],
    }),
  );
}
