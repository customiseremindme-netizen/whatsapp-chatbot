import {
  interactiveSchema,
  replySchema,
  type InteractiveMessage,
} from "@portalflow/shared";
import type { Prisma, PrismaClient } from "@portalflow/database";
import { liveProvider } from "./connections";
import { executeInbound } from "./engine";
import {
  assertActive,
  assertCapacity,
  EntitlementError,
  lockTenant,
  refundMessage,
  reserveMessage,
} from "./entitlements";
import { noticeOwners, webOrigin } from "./notices";
import { ProviderError, type WhatsAppProvider } from "./provider";
import { advanceStatus } from "./status";
export * from "./billing";
export * from "./connections";
export * from "./defaults";
export * from "./entitlements";
export * from "./meta";
export * from "./notices";
export * from "./payment-providers";
export * from "./provider";
export * from "./secrets";
export * from "./settings";
export * from "./status";
export * from "./two-step";
export * from "./whatsapp-webhook";
export { executeInbound, processScheduledExecutions } from "./engine";
export function withinServiceWindow(
  lastInbound: Date | null,
  now = new Date(),
) {
  return (
    !!lastInbound &&
    lastInbound.getTime() <= now.getTime() &&
    now.getTime() - lastInbound.getTime() < 24 * 60 * 60 * 1000
  );
}
export interface InboxEvent {
  tenantId: string;
  conversationId: string;
}
const MAX_ATTEMPTS = 3;
const MAX_INBOUND_ATTEMPTS = 5;
/** Longer than any provider timeout: an older claim means the worker stopped mid-send. */
const CLAIM_EXPIRY_MS = 5 * 60 * 1000;
export async function drainMessaging(
  db: PrismaClient,
  mock: WhatsAppProvider,
): Promise<InboxEvent[]> {
  return [...(await drainInbound(db)), ...(await drainOutbound(db, mock))];
}
async function drainInbound(db: PrismaClient) {
  const changed: InboxEvent[] = [];
  const pending = await db.inboundEvent.findMany({
    where: { status: "PENDING", tenant: { suspendedAt: null } },
    select: { id: true, tenantId: true },
    orderBy: [{ createdAt: "asc" }, { receivedAt: "asc" }],
    take: 50,
  });
  for (const { id, tenantId } of pending) {
    try {
      // One transaction per message: a failure cannot hold up other customers.
      const result = await db.$transaction((tx) => admit(tx, tenantId, id), {
        timeout: 30000,
      });
      if (result) changed.push(result);
    } catch (error) {
      console.error(
        JSON.stringify({
          event: "messaging.inbound_failed",
          id,
          type: error instanceof Error ? error.name : "Unknown",
        }),
      );
      const row = await db.inboundEvent.update({
        where: { id },
        data: { attempts: { increment: 1 } },
      });
      if (row.attempts >= MAX_INBOUND_ATTEMPTS)
        await db.inboundEvent.updateMany({
          where: { id, status: "PENDING" },
          data: { status: "FAILED", error: "Processing failed repeatedly" },
        });
    }
  }
  return changed;
}
async function admit(
  tx: Prisma.TransactionClient,
  tenantId: string,
  id: string,
): Promise<InboxEvent | null> {
  await lockTenant(tx, tenantId);
  const event = await tx.inboundEvent.findFirst({
    where: { id, tenantId, status: "PENDING" },
  });
  if (!event) return null;
  // Another worker may hold an earlier message from the same person. Keep their order.
  const earlier = await tx.inboundEvent.findFirst({
    where: {
      tenantId,
      phone: event.phone,
      status: "PENDING",
      id: { not: id },
      OR: [
        { createdAt: { lt: event.createdAt } },
        { createdAt: event.createdAt, receivedAt: { lt: event.receivedAt } },
      ],
    },
    select: { id: true },
  });
  if (earlier) return null;
  const finish = async (status: string, error: string | null = null) => {
    await tx.inboundEvent.update({
      where: { id },
      data: {
        status,
        error,
        processedAt: status === "QUOTA_BLOCKED" ? null : new Date(),
      },
    });
    return null;
  };
  const address = { tenantId_phone: { tenantId, phone: event.phone } };
  const existing = await tx.contact.findUnique({
    where: address,
    include: { conversation: true },
  });
  if (!event.connectionId && existing?.conversation?.connectionId)
    return finish(
      "SUPPRESSED",
      "Test messages cannot be added to a real customer's conversation",
    );
  if (!existing) {
    try {
      await assertCapacity(tx, tenantId, "contacts");
    } catch (error) {
      if (!(error instanceof EntitlementError)) throw error;
      return finish("QUOTA_BLOCKED", error.message);
    }
  }
  const contact = await tx.contact.upsert({
    where: address,
    create: {
      tenantId,
      name: event.contactName ?? event.phone,
      phone: event.phone,
      source: event.connectionId ? "whatsapp" : "mock-whatsapp",
    },
    update:
      existing?.name === event.phone && event.contactName
        ? { name: event.contactName }
        : {},
  });
  await tx.$queryRaw`SELECT id FROM "Contact" WHERE id=${contact.id}::uuid AND "tenantId"=${tenantId}::uuid FOR UPDATE`;
  if (contact.deletedAt) return finish("SUPPRESSED");
  if (/^(stop|unsubscribe)$/i.test(event.text.trim())) {
    await tx.contact.update({
      where: { id: contact.id },
      data: { optedOutAt: event.createdAt, optedInAt: null },
    });
    await tx.contactConsent.create({
      data: {
        tenantId,
        contactId: contact.id,
        optedIn: false,
        source: "Customer STOP/UNSUBSCRIBE message",
      },
    });
  }
  const conversation = await tx.conversation.upsert({
    where: { contactId: contact.id },
    create: {
      tenantId,
      contactId: contact.id,
      connectionId: event.connectionId,
      lastInboundAt: event.createdAt,
      lastActivityAt: event.createdAt,
    },
    update: {
      unread: true,
      status: "OPEN",
      // Replies go out from the number the customer used most recently.
      ...(event.connectionId ? { connectionId: event.connectionId } : {}),
    },
  });
  await tx.conversation.updateMany({
    where: {
      id: conversation.id,
      OR: [{ lastInboundAt: null }, { lastInboundAt: { lt: event.createdAt } }],
    },
    data: { lastInboundAt: event.createdAt, lastActivityAt: event.createdAt },
  });
  const reply = event.reply ? replySchema.parse(event.reply) : undefined;
  await tx.message.create({
    data: {
      createdAt: event.createdAt,
      tenantId,
      conversationId: conversation.id,
      connectionId: event.connectionId,
      direction: "INBOUND",
      status: "RECEIVED",
      text: event.text,
      ...(reply ? { reply } : {}),
      idempotencyKey: `in:${event.externalId}`,
      providerId: event.connectionId ? event.externalId : `mock-in-${event.id}`,
      events: { create: { status: "RECEIVED" } },
    },
  });
  await executeInbound(tx, { ...event, reply }, conversation.id, contact.id);
  await finish("PROCESSED");
  return { tenantId, conversationId: conversation.id };
}
interface Claim {
  id: string;
  tenantId: string;
  conversationId: string;
  connectionId: string | null;
  to: string;
  text: string;
  attempts: number;
  interactive?: InteractiveMessage;
}
async function claimOutbound(db: PrismaClient) {
  const changed: InboxEvent[] = [],
    claims: Claim[] = [];
  await db.$transaction(
    async (tx) => {
      const now = new Date();
      const rows = await tx.$queryRaw<
        Array<{
          id: string;
          tenantId: string;
          conversationId: string;
          text: string;
          attempts: number;
          executionStatus: string | null;
          interactive: Prisma.JsonValue;
        }>
      >`SELECT m.*, b.status AS "executionStatus" FROM "Message" m JOIN "Tenant" t ON t.id=m."tenantId" JOIN "Conversation" c ON c.id=m."conversationId" LEFT JOIN "BotExecution" b ON b.id=m."botExecutionId" WHERE m.status='QUEUED' AND m."claimedAt" IS NULL AND (m."nextAttemptAt" IS NULL OR m."nextAttemptAt"<=${now}) AND t."suspendedAt" IS NULL AND (m."botExecutionId" IS NULL OR NOT c."humanTakeover" OR b.status='HANDOFF') AND NOT EXISTS (SELECT 1 FROM "Message" p WHERE p."conversationId"=m."conversationId" AND p.status='QUEUED' AND p.sequence<m.sequence AND (p."claimedAt" IS NOT NULL OR p."nextAttemptAt">${now})) ORDER BY m."tenantId", m.sequence LIMIT 40 FOR UPDATE OF m SKIP LOCKED`;
      for (const message of rows) {
        const fail = async (error: string) => {
          await tx.message.update({
            where: { id: message.id },
            data: {
              status: "FAILED",
              error,
              events: { create: { status: "FAILED" } },
            },
          });
          changed.push(message);
        };
        try {
          await assertActive(tx, message.tenantId);
          const conversation = await tx.conversation.findFirstOrThrow({
            where: { id: message.conversationId, tenantId: message.tenantId },
            include: { contact: true },
          });
          if (
            (message.executionStatus !== null &&
              ["TIMED_OUT", "CANCELLED", "FAILED"].includes(
                message.executionStatus,
              )) ||
            conversation.contact.deletedAt ||
            conversation.contact.optedOutAt ||
            !withinServiceWindow(conversation.lastInboundAt)
          ) {
            await fail(
              "Contact suppressed, execution terminated, or service window closed",
            );
            continue;
          }
          // Test conversations never use the plan's messages and never reach a real phone.
          const quota = conversation.connectionId
            ? await reserveMessage(
                tx,
                message.tenantId,
                conversation.connectionId,
              )
            : null;
          await tx.message.update({
            where: { id: message.id },
            data: {
              claimedAt: now,
              nextAttemptAt: null,
              attempts: { increment: 1 },
              connectionId: conversation.connectionId,
              quotaPeriod: quota?.period ?? null,
              quotaSource: quota?.source ?? null,
            },
          });
          claims.push({
            id: message.id,
            tenantId: message.tenantId,
            conversationId: message.conversationId,
            connectionId: conversation.connectionId,
            to: conversation.contact.phone,
            text: message.text,
            attempts: message.attempts + 1,
            ...(message.interactive
              ? { interactive: interactiveSchema.parse(message.interactive) }
              : {}),
          });
        } catch (error) {
          if (!(error instanceof EntitlementError)) throw error;
          await fail(error.message);
        }
      }
    },
    { timeout: 30000 },
  );
  return { changed, claims };
}
async function drainOutbound(db: PrismaClient, mock: WhatsAppProvider) {
  // A worker stopped between sending and saving. Never send again: the customer may already
  // have the message, and WhatsApp's own status callback corrects this record if so.
  await db.message.updateMany({
    where: {
      status: "QUEUED",
      claimedAt: { lt: new Date(Date.now() - CLAIM_EXPIRY_MS) },
    },
    data: {
      status: "FAILED",
      claimedAt: null,
      error: "Sending was interrupted, so delivery is not confirmed",
    },
  });
  const { changed, claims } = await claimOutbound(db);
  const conversations = new Map<string, Claim[]>();
  for (const claim of claims)
    conversations.set(claim.conversationId, [
      ...(conversations.get(claim.conversationId) ?? []),
      claim,
    ]);
  // Different customers in parallel; one customer's messages strictly in order.
  await Promise.all(
    [...conversations.values()].map(async (queue) => {
      for (const [index, claim] of queue.entries()) {
        const later = await deliver(db, mock, claim);
        changed.push(claim);
        if (later) {
          for (const waiting of queue.slice(index + 1))
            await release(db, waiting);
          return;
        }
      }
    }),
  );
  return changed.map(({ tenantId, conversationId }) => ({
    tenantId,
    conversationId,
  }));
}
/** Undo a claim that was never attempted, because an earlier message must be retried first. */
async function release(db: PrismaClient, claim: Claim) {
  await db.$transaction(async (tx) => {
    const message = await tx.message.update({
      where: { id: claim.id },
      data: { claimedAt: null, attempts: { decrement: 1 } },
    });
    await refundMessage(tx, message);
  });
}
/** Returns true when the message will be tried again, so later ones must wait. */
async function deliver(db: PrismaClient, mock: WhatsAppProvider, claim: Claim) {
  try {
    const connection = claim.connectionId
      ? await db.whatsAppConnection.findFirstOrThrow({
          where: { id: claim.connectionId, tenantId: claim.tenantId },
        })
      : null;
    const provider = connection ? await liveProvider(db, connection) : mock;
    const sent = await provider.send({
      messageId: claim.id,
      to: claim.to,
      text: claim.text,
      ...(claim.interactive ? { interactive: claim.interactive } : {}),
    });
    await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Message" WHERE id=${claim.id}::uuid FOR UPDATE`;
      // A status callback can arrive before this save, so never move the status backwards.
      const current = await tx.message.findUniqueOrThrow({
        where: { id: claim.id },
      });
      await tx.message.update({
        where: { id: claim.id },
        data: {
          status: advanceStatus(current.status, sent.status),
          ...(current.status === "FAILED" ? {} : { error: null }),
          providerId: sent.providerId,
          claimedAt: null,
        },
      });
      await tx.messageEvent.createMany({
        data: (sent.status === "DELIVERED"
          ? (["SENT", "DELIVERED"] as const)
          : (["SENT"] as const)
        ).map((status) => ({
          tenantId: claim.tenantId,
          messageId: claim.id,
          status,
        })),
        skipDuplicates: true,
      });
    });
    return false;
  } catch (error) {
    const known = error instanceof ProviderError ? error : null;
    const retry =
      (known?.options.retryable ?? true) && claim.attempts < MAX_ATTEMPTS;
    const text = known?.message ?? "Provider send failed";
    await db.$transaction(async (tx) => {
      const updated = await tx.message.updateMany({
        where: { id: claim.id, status: "QUEUED" },
        data: {
          claimedAt: null,
          error: text,
          ...(retry
            ? {
                nextAttemptAt: known?.options.retryAfterMs
                  ? new Date(
                      Date.now() + known.options.retryAfterMs * claim.attempts,
                    )
                  : null,
              }
            : { status: "FAILED" }),
        },
      });
      if (!updated.count) return;
      if (!retry)
        await tx.messageEvent.createMany({
          data: [
            {
              tenantId: claim.tenantId,
              messageId: claim.id,
              status: "FAILED",
            },
          ],
          skipDuplicates: true,
        });
      await refundMessage(
        tx,
        await tx.message.findUniqueOrThrow({ where: { id: claim.id } }),
      );
      if (known?.options.connectionBroken && claim.connectionId)
        await tx.whatsAppConnection.updateMany({
          where: { id: claim.connectionId, phoneNumberId: { not: null } },
          data: { status: "ERROR", lastError: text },
        });
      if (known?.options.connectionBroken && claim.connectionId)
        await noticeOwners(
          tx,
          claim.tenantId,
          `connection:${claim.connectionId}:${new Date().toISOString().slice(0, 10)}`,
          "Your WhatsApp number needs attention",
          `Replies are not being sent. ${text} Fix it here: ${webOrigin()}/dashboard/whatsapp`,
        );
    });
    return retry;
  }
}
