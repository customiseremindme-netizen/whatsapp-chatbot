import type { Prisma, PrismaClient } from "@portalflow/database";
import {
  explainMetaError,
  inboundContent,
  parseInboundMessage,
  parseStatusUpdate,
  webhookSchema,
} from "./meta";
import { refundMessage } from "./entitlements";
import { recordStatus } from "./status";
const statuses = {
  sent: "SENT",
  delivered: "DELIVERED",
  read: "READ",
  failed: "FAILED",
} as const;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const optionId = /^[a-zA-Z][a-zA-Z0-9_]{0,39}$/;
/**
 * Store a webhook whose signature is already verified. `scope` says which numbers that
 * signature may speak for, so one Meta app can never write into another customer's inbox.
 */
export async function receiveWhatsApp(
  db: PrismaClient,
  payload: unknown,
  scope: { connectionId: string } | { mode: "PLATFORM" },
) {
  const parsed = webhookSchema.safeParse(payload);
  const changed: Array<{ tenantId: string; conversationId: string }> = [];
  if (!parsed.success) return { accepted: 0, ignored: 1, changed };
  let accepted = 0,
    ignored = 0;
  for (const change of parsed.data.entry.flatMap((e) => e.changes)) {
    const phoneNumberId = change.value.metadata?.phone_number_id;
    if (change.field !== "messages" || !phoneNumberId) {
      ignored++;
      continue;
    }
    const connection = await db.whatsAppConnection.findFirst({
      where: {
        phoneNumberId,
        ...("connectionId" in scope ? { id: scope.connectionId } : scope),
      },
    });
    if (!connection) {
      ignored++;
      continue;
    }
    const { tenantId } = connection;
    await db.whatsAppConnection.update({
      where: { id: connection.id },
      data: {
        lastWebhookAt: new Date(),
        ...(connection.status === "WEBHOOK_PENDING"
          ? { status: "ACTIVE", lastError: null }
          : {}),
      },
    });
    for (const raw of change.value.messages ?? []) {
      const message = parseInboundMessage(raw);
      // System notices (for example a number change) are not customer messages.
      if (!message.success || message.data.type === "system") {
        ignored++;
        continue;
      }
      const m = message.data;
      const phone = m.from
        ? `+${m.from.replace(/\D/g, "")}`
        : (m.from_user_id?.slice(0, 128) ?? "");
      if (phone.length < 8) {
        ignored++;
        continue;
      }
      if (m.type === "reaction") continue;
      const profile = change.value.contacts?.find(
        (c) =>
          (m.from && c.wa_id === m.from) ||
          (m.from_user_id && c.user_id === m.from_user_id),
      )?.profile?.name;
      const choice = m.interactive?.button_reply ?? m.interactive?.list_reply;
      const prompt =
        choice && optionId.test(choice.id) && m.context?.id
          ? await db.message.findFirst({
              where: { providerId: m.context.id, tenantId },
              select: { id: true },
            })
          : null;
      const seconds = Number(m.timestamp);
      const sentAt =
        Number.isFinite(seconds) && seconds > 0
          ? new Date(Math.min(seconds * 1000, Date.now()))
          : new Date();
      const data: Prisma.InboundEventCreateManyInput = {
        ...inboundContent(m),
        tenantId,
        connectionId: connection.id,
        externalId: m.id,
        phone,
        contactName: profile?.trim().slice(0, 100) || null,
        createdAt: sentAt,
        ...(prompt
          ? { reply: { messageId: prompt.id, optionId: choice!.id } }
          : {}),
      };
      // Meta repeats webhooks until they succeed; the unique message ID keeps one copy.
      accepted += (
        await db.inboundEvent.createMany({ data: [data], skipDuplicates: true })
      ).count;
    }
    for (const raw of change.value.statuses ?? []) {
      const update = parseStatusUpdate(raw);
      const status =
        update.success && statuses[update.data.status as keyof typeof statuses];
      if (!update.success || !status) {
        ignored++;
        continue;
      }
      const reference = update.data.biz_opaque_callback_data ?? "";
      const message = await db.message.findFirst({
        where: {
          tenantId,
          direction: "OUTBOUND",
          connectionId: connection.id,
          OR: [
            { providerId: update.data.id },
            ...(uuid.test(reference) ? [{ id: reference }] : []),
          ],
        },
      });
      if (!message) {
        ignored++;
        continue;
      }
      await db.$transaction(async (tx) => {
        const saved = await recordStatus(tx, tenantId, message.id, status);
        const failure = update.data.errors?.[0];
        await tx.message.update({
          where: { id: message.id },
          data: {
            providerId: saved.providerId ?? update.data.id,
            claimedAt: null,
            error:
              saved.status === "FAILED"
                ? explainMetaError(
                    failure?.code,
                    failure?.title?.slice(0, 200) ??
                      "WhatsApp could not deliver this message.",
                  )
                : null,
          },
        });
        if (saved.status === "FAILED") await refundMessage(tx, saved);
      });
      accepted++;
      changed.push({ tenantId, conversationId: message.conversationId });
    }
  }
  return { accepted, ignored, changed };
}
