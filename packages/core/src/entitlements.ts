import type { Prisma } from "@portalflow/database";
import type { SubscriptionSummary } from "@portalflow/shared";
import { noticeOwners, webOrigin } from "./notices";
export class EntitlementError extends Error {
  readonly code = "ENTITLEMENT_LIMIT";
}
export const TRIAL_DAYS = 14;
export async function lockTenant(
  tx: Prisma.TransactionClient,
  tenantId: string,
) {
  await tx.$queryRaw`SELECT id FROM "Tenant" WHERE id=${tenantId}::uuid FOR UPDATE`;
}
/** Calendar month in the workspace timezone, matching how WhatsApp resets its free allowance. */
export function usagePeriod(timezone: string, now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now);
  const part = (type: string) => parts.find((p) => p.type === type)!.value;
  return `${part("year")}-${part("month")}`;
}
export async function subscriptionSummary(
  tx: Prisma.TransactionClient,
  tenantId: string,
): Promise<SubscriptionSummary> {
  const tenant = await tx.tenant.findUniqueOrThrow({
    where: { id: tenantId },
    include: { subscription: true },
  });
  const now = new Date(),
    period = usagePeriod(tenant.timezone, now);
  const [
    contacts,
    bots,
    members,
    invitations,
    blockedInbound,
    numbers,
    sentTotals,
    free,
  ] = await Promise.all([
    tx.contact.count({ where: { tenantId, deletedAt: null } }),
    tx.botFlow.count({ where: { tenantId, deletedAt: null } }),
    tx.tenantMembership.count({ where: { tenantId } }),
    tx.invitation.count({
      where: { tenantId, acceptedAt: null, expiresAt: { gt: now } },
    }),
    tx.inboundEvent.count({ where: { tenantId, status: "QUOTA_BLOCKED" } }),
    tx.whatsAppConnection.count({
      where: { tenantId, phoneNumberId: { not: null } },
    }),
    tx.messageUsage.aggregate({
      where: { tenantId, period },
      _sum: { sent: true, fromCredits: true },
    }),
    tx.subscriptionPlan.findFirst({
      where: { isDefault: true, archived: false },
    }),
  ]);
  const sub = tenant.subscription;
  // Paused/cancelled is a deliberate administrator block. A plan that simply ran out
  // falls back to the free plan, so a customer is never cut off without a way to renew.
  const blocked = !!sub && sub.status !== "ACTIVE";
  const current = sub && !blocked && sub.expiresAt > now;
  const fallback = !blocked && !current ? free : null;
  const trialEnd = new Date(tenant.createdAt.getTime() + TRIAL_DAYS * 86400000);
  const base = {
    planId: null as string | null,
    planRevision: null as number | null,
    interval: null as "MONTHLY" | "YEARLY" | null,
    cancelAtPeriodEnd: false,
  };
  const plan = fallback
    ? {
        ...base,
        source: "FREE" as const,
        status: "ACTIVE",
        planName: fallback.name,
        planId: fallback.id,
        planRevision: fallback.revision,
        expiresAt: null,
        limits: fallback,
      }
    : sub
      ? {
          ...base,
          source: sub.source as SubscriptionSummary["source"],
          status: sub.expiresAt <= now ? "EXPIRED" : sub.status,
          planName: sub.planName,
          planId: sub.planId,
          planRevision: sub.planRevision,
          interval: sub.interval as "MONTHLY" | "YEARLY" | null,
          cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
          expiresAt: sub.expiresAt.toISOString(),
          limits: sub,
        }
      : {
          ...base,
          source: "TRIAL" as const,
          status: trialEnd <= now ? "EXPIRED" : "TRIAL",
          planName: `${TRIAL_DAYS}-day trial`,
          expiresAt: trialEnd.toISOString(),
          limits: {
            maxContacts: 1000,
            maxBots: 25,
            maxMembers: 3,
            maxNumbers: 1,
            monthlyMessages: 1000,
          },
        };
  const sent = sentTotals._sum.sent ?? 0,
    fromPlan = sent - (sentTotals._sum.fromCredits ?? 0);
  return {
    source: plan.source,
    status: plan.status,
    active:
      !tenant.suspendedAt &&
      !blocked &&
      (!!fallback || plan.status !== "EXPIRED"),
    planName: plan.planName,
    planId: plan.planId,
    planRevision: plan.planRevision,
    revision: sub?.revision ?? 0,
    interval: plan.interval,
    cancelAtPeriodEnd: plan.cancelAtPeriodEnd,
    previousPlanName: fallback && sub ? sub.planName : null,
    expiresAt: plan.expiresAt,
    limits: {
      contacts: plan.limits.maxContacts,
      bots: plan.limits.maxBots,
      members: plan.limits.maxMembers,
      numbers: plan.limits.maxNumbers,
      messages: plan.limits.monthlyMessages,
    },
    usage: { contacts, bots, members, invitations, blockedInbound, numbers },
    messages: {
      period,
      sent,
      fromPlan,
      credits: tenant.messageCredits,
      remaining:
        Math.max(0, plan.limits.monthlyMessages - fromPlan) +
        tenant.messageCredits,
    },
  };
}
export async function assertActive(
  tx: Prisma.TransactionClient,
  tenantId: string,
) {
  await lockTenant(tx, tenantId);
  const summary = await subscriptionSummary(tx, tenantId);
  if (!summary.active)
    throw new EntitlementError(
      "This workspace is paused or its plan has ended. Open Plan and usage, or contact support.",
    );
  return summary;
}
const rooms = {
  contacts: ["contact", "contacts"],
  bots: ["chatbot", "chatbots"],
  members: ["person", "people"],
  numbers: ["WhatsApp number", "WhatsApp numbers"],
} as const;
export async function assertCapacity(
  tx: Prisma.TransactionClient,
  tenantId: string,
  resource: keyof typeof rooms,
  reserveInvitations = false,
) {
  const summary = await assertActive(tx, tenantId);
  const used =
    summary.usage[resource] +
    (resource === "members" && reserveInvitations
      ? summary.usage.invitations
      : 0);
  const limit = summary.limits[resource];
  if (used >= limit)
    throw new EntitlementError(
      `The ${summary.planName} plan has room for ${limit.toLocaleString("en-IN")} ${rooms[resource][limit === 1 ? 0 : 1]}. Choose a bigger plan, or remove one first.`,
    );
}
export const QUOTA_MESSAGE =
  "This month's messages are used up. Buy more messages or choose a bigger plan.";
/**
 * Reserve one real WhatsApp message. The plan allowance is used first, then purchased messages.
 * The caller holds the tenant lock, so two workers can never spend the same message.
 */
export async function reserveMessage(
  tx: Prisma.TransactionClient,
  tenantId: string,
  connectionId: string,
) {
  const summary = await assertActive(tx, tenantId);
  const { period, fromPlan, credits, remaining } = summary.messages;
  // Sent with the last message, because the chatbot stops asking once none are left.
  if (remaining <= 1)
    await noticeOwners(
      tx,
      tenantId,
      `usage-100:${tenantId}:${period}`,
      "Your WhatsApp messages for this month are used up",
      `Your ${summary.planName} plan's ${summary.limits.messages.toLocaleString("en-IN")} messages for this month are used up, so chatbot and team replies are paused. Incoming messages are still saved in your inbox. Buy more messages or upgrade: ${webOrigin()}/dashboard/billing`,
    );
  if (remaining <= 0) throw new EntitlementError(QUOTA_MESSAGE);
  const source = fromPlan < summary.limits.messages ? "PLAN" : "CREDIT";
  if (source === "CREDIT")
    await tx.tenant.update({
      where: { id: tenantId },
      data: { messageCredits: { decrement: 1 } },
    });
  const fromCredits = source === "CREDIT" ? 1 : 0;
  await tx.messageUsage.upsert({
    where: {
      tenantId_period_connectionId: { tenantId, period, connectionId },
    },
    create: { tenantId, period, connectionId, sent: 1, fromCredits },
    update: {
      sent: { increment: 1 },
      fromCredits: { increment: fromCredits },
    },
  });
  const warnAt = Math.ceil(summary.limits.messages * 0.8);
  if (source === "PLAN" && fromPlan + 1 >= warnAt && credits === 0)
    await noticeOwners(
      tx,
      tenantId,
      `usage-80:${tenantId}:${period}`,
      "You have used 80% of this month's WhatsApp messages",
      `You have used ${(fromPlan + 1).toLocaleString("en-IN")} of ${summary.limits.messages.toLocaleString("en-IN")} messages this month. When they run out, chatbot replies pause until next month. Buy more messages or upgrade: ${webOrigin()}/dashboard/billing`,
    );
  return { period, source };
}
/** Return a reserved message that WhatsApp did not deliver. Safe to call more than once. */
export async function refundMessage(
  tx: Prisma.TransactionClient,
  message: {
    id: string;
    tenantId: string;
    connectionId: string | null;
    quotaPeriod: string | null;
    quotaSource: string | null;
  },
) {
  if (!message.quotaSource || !message.quotaPeriod || !message.connectionId)
    return;
  await lockTenant(tx, message.tenantId);
  const cleared = await tx.message.updateMany({
    where: { id: message.id, quotaSource: message.quotaSource },
    data: { quotaSource: null, quotaPeriod: null },
  });
  if (!cleared.count) return;
  const credit = message.quotaSource === "CREDIT";
  await tx.messageUsage.updateMany({
    where: {
      tenantId: message.tenantId,
      period: message.quotaPeriod,
      connectionId: message.connectionId,
    },
    data: {
      sent: { decrement: 1 },
      ...(credit ? { fromCredits: { decrement: 1 } } : {}),
    },
  });
  if (credit)
    await tx.tenant.update({
      where: { id: message.tenantId },
      data: { messageCredits: { increment: 1 } },
    });
}
