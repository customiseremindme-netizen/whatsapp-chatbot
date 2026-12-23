import type { MessageStatus, Prisma } from "@portalflow/database";
const ranks: Record<MessageStatus, number> = {
  QUEUED: 0,
  RECEIVED: 0,
  SENT: 1,
  FAILED: 2,
  DELIVERED: 3,
  READ: 4,
};
export function advanceStatus(
  current: MessageStatus,
  incoming: MessageStatus,
): MessageStatus {
  return ranks[incoming] > ranks[current] ? incoming : current;
}
export async function recordStatus(
  tx: Prisma.TransactionClient,
  tenantId: string,
  messageId: string,
  status: MessageStatus,
) {
  await tx.$queryRaw`SELECT id FROM "Message" WHERE id=${messageId}::uuid AND "tenantId"=${tenantId}::uuid FOR UPDATE`;
  const message = await tx.message.findFirstOrThrow({
    where: { id: messageId, tenantId },
  });
  await tx.messageEvent.upsert({
    where: { messageId_status: { messageId, status } },
    create: { tenantId, messageId, status },
    update: {},
  });
  return tx.message.update({
    where: { id: messageId },
    data: { status: advanceStatus(message.status, status) },
  });
}
