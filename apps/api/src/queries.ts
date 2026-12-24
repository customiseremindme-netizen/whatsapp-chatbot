import type { Prisma } from "@portalflow/database";
/** The chatbot is off in these chats and the customer's last message is unread. */
export const waitingForTeam = {
  status: "OPEN",
  humanTakeover: true,
  unread: true,
} satisfies Prisma.ConversationWhereInput;
