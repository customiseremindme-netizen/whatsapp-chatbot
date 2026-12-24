import type { LeadStatus } from "@portalflow/shared";
/** The words people see in place of the short codes that the system stores. */
export const leadStages: Record<LeadStatus, string> = {
  NEW: "New",
  CONTACTED: "Contacted",
  QUALIFIED: "Interested",
  QUOTATION_SENT: "Quotation sent",
  FOLLOW_UP: "Follow up",
  WON: "Won",
  LOST: "Lost",
};
export const roleNames: Record<string, string> = {
  OWNER: "Owner",
  ADMIN: "Administrator",
  MANAGER: "Manager",
  AGENT: "Agent",
  VIEWER: "Viewer",
};
/** What each role may do, for the person who has to choose one. */
export const roleNotes: Record<string, string> = {
  ADMIN: "Everything, except changing the owner or another administrator.",
  MANAGER: "Inbox, contacts, leads and chatbots.",
  AGENT: "Inbox, contacts and leads.",
  VIEWER: "Can look, but not reply or change anything.",
};
export const messageStates: Record<string, string> = {
  QUEUED: "Sending",
  SENDING: "Sending",
  SENT: "Sent",
  DELIVERED: "Delivered",
  READ: "Read",
  FAILED: "Not sent",
  RECEIVED: "Received",
};
/** "bot.published" becomes "Bot published" when there is no better wording. */
const actions: Record<string, string> = {
  "workspace.created": "Workspace created",
  "workspace.updated": "Workspace details changed",
  "member.invited": "Team member invited",
  "member.joined": "Team member joined",
  "member.removed": "Team member removed",
  "member.role_changed": "Role of a team member changed",
  "bot.published": "Chatbot published",
};
export const actionName = (action: string) =>
  actions[action] ??
  action
    .replaceAll(/[._]/g, " ")
    .replace(/^./, (letter) => letter.toUpperCase());
/** "order_number" becomes "Order number". */
export const answerLabel = (name: string) =>
  name.replaceAll("_", " ").replace(/^./, (letter) => letter.toUpperCase());
