import { z } from "zod";
export const roles = ["OWNER", "ADMIN", "MANAGER", "AGENT", "VIEWER"] as const;
export type Role = (typeof roles)[number];
export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email("Enter a complete email address, such as name@example.com")
  .max(254);
const obvious =
  /^(p[a@]ssw[o0]rd|qwerty(uiop)?|admin(istrator)?|welcome|iloveyou|letmein|abc|india|whatsapp)+[\d\W_]*$/i;
const runs = [
  "0123456789012345678901234567890",
  "9876543210987654321098765432109",
  "abcdefghijklmnopqrstuvwxyz",
  "qwertyuiopasdfghjklzxcvbnm",
];
/** Passwords that attackers try first, even when they are long. */
export function easyToGuess(password: string) {
  const value = password.toLowerCase();
  return (
    obvious.test(value) ||
    new Set(value).size < 5 ||
    runs.some((run) => run.includes(value))
  );
}
export const passwordSchema = z
  .string()
  .min(12, "Use 12 or more characters")
  .max(128, "Use 128 characters or fewer")
  .refine((v) => !easyToGuess(v), "This password is too easy to guess");
/** From the authenticator app, or a recovery code. */
const codeSchema = z.string().trim().min(6).max(20);
export const loginSchema = z
  .object({
    email: emailSchema,
    password: z.string().min(1).max(128),
    code: codeSchema.optional(),
  })
  .strict();
export const registerSchema = z
  .object({
    email: emailSchema,
    password: passwordSchema,
    name: z.string().trim().min(2).max(80),
    workspace: z.string().trim().min(2).max(100),
    /** The chatbot chosen on the website. An unknown one is ignored. */
    template: z.string().max(40).optional(),
  })
  .strict();
const currentPassword = z.string().min(1).max(128);
export const changePasswordSchema = z
  .object({ currentPassword, password: passwordSchema })
  .strict();
export const twoStepStartSchema = z
  .object({ password: currentPassword })
  .strict();
export const twoStepConfirmSchema = z.object({ code: codeSchema }).strict();
export const twoStepStopSchema = z
  .object({ password: currentPassword, code: codeSchema })
  .strict();
export interface TwoStepSetup {
  secret: string;
  uri: string;
}
export interface DeviceSession {
  id: string;
  device: string | null;
  createdAt: string;
  updatedAt: string;
}
export const tenantSchema = z
  .object({
    name: z.string().trim().min(2).max(100),
    timezone: z.string().refine((v) => {
      try {
        new Intl.DateTimeFormat("en", { timeZone: v });
        return true;
      } catch {
        return false;
      }
    }, "Invalid timezone"),
    language: z.enum(["en", "ta", "hi"]),
  })
  .strict();
export const inviteSchema = z
  .object({
    email: emailSchema,
    role: z.enum(["ADMIN", "MANAGER", "AGENT", "VIEWER"]),
  })
  .strict();
export const tokenSchema = z
  .object({ token: z.string().regex(/^[a-f0-9]{64}$/) })
  .strict();
export const resetSchema = tokenSchema.extend({ password: passwordSchema });
export function canManage(role: Role): boolean {
  return role === "OWNER" || role === "ADMIN";
}
export function canChangeMember(actor: Role, target: Role): boolean {
  return (
    target !== "OWNER" &&
    (actor === "OWNER" || (actor === "ADMIN" && target !== "ADMIN"))
  );
}
export interface Identity {
  user: {
    id: string;
    email: string;
    name: string;
    emailVerifiedAt: string | null;
    platformAdmin: boolean;
    twoStepEnabledAt: string | null;
  };
  tenant: {
    id: string;
    name: string;
    timezone: string;
    language: string;
    currency: string;
  };
  role: Role;
  sessionId: string;
}
export interface Workspace {
  id: string;
  name: string;
  role: Role;
}
export interface Member {
  id: string;
  role: Role;
  user: { id: string; name: string; email: string };
}

export const phoneSchema = z
  .string()
  .regex(/^\+[1-9]\d{7,14}$/, "Use E.164 format, for example +919876543210");
export const contactSchema = z
  .object({
    name: z.string().trim().min(1).max(100),
    phone: phoneSchema,
    email: emailSchema.optional(),
    company: z.string().trim().max(100).optional(),
    tags: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
    notes: z.string().max(4000).default(""),
  })
  .strict();
export const interactiveSchema = z
  .object({
    kind: z.enum(["buttons", "list"]),
    options: z
      .array(
        z
          .object({
            id: z.string().regex(/^[a-zA-Z][a-zA-Z0-9_]{0,39}$/),
            title: z.string().min(1).max(20),
          })
          .strict(),
      )
      .min(1)
      .max(10),
  })
  .strict()
  .refine((v) => v.kind !== "buttons" || v.options.length <= 3);
export type InteractiveMessage = z.infer<typeof interactiveSchema>;
export const replySchema = z
  .object({
    messageId: z.string().uuid(),
    optionId: z.string().regex(/^[a-zA-Z][a-zA-Z0-9_]{0,39}$/),
  })
  .strict();
export type InteractiveReply = z.infer<typeof replySchema>;
export const incomingSchema = z
  .object({
    externalId: z.string().uuid(),
    reply: replySchema.optional(),
    phone: phoneSchema,
    text: z.string().trim().min(1).max(4096),
  })
  .strict();
export const messageSchema = z
  .object({
    text: z.string().trim().min(1).max(4096),
    idempotencyKey: z.string().uuid(),
  })
  .strict();
export const pageSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  search: z.string().max(100).default(""),
});
export interface ContactRecord {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  company: string | null;
  tags: string[];
  notes: string;
  optedInAt: string | null;
  optInSource?: string | null;
  optedOutAt: string | null;
  createdAt: string;
  /** Only in the list of contacts: their chat, when they have one. */
  conversation?: { id: string } | null;
}
export const leadStatuses = [
  "NEW",
  "CONTACTED",
  "QUALIFIED",
  "QUOTATION_SENT",
  "FOLLOW_UP",
  "WON",
  "LOST",
] as const;
export type LeadStatus = (typeof leadStatuses)[number];
export interface LeadRecord {
  id: string;
  status: LeadStatus;
  values: Record<string, string>;
  conversationId: string;
  contact: { name: string; phone: string };
  createdAt: string;
}
export interface LeadPage extends PageResult<LeadRecord> {
  /** How many leads each stage holds, whatever the list is showing. */
  stages: Partial<Record<LeadStatus, number>>;
}
export interface MessageRecord {
  idempotencyKey: string;
  interactive: InteractiveMessage | null;
  reply: InteractiveReply | null;
  id: string;
  direction: "INBOUND" | "OUTBOUND";
  status: string;
  text: string;
  createdAt: string;
  error: string | null;
}
export interface ConversationRecord {
  id: string;
  status: "OPEN" | "CLOSED";
  /** Null for a test conversation, whose replies never reach a real phone. */
  connectionId: string | null;
  humanTakeover: boolean;
  unread: boolean;
  lastInboundAt: string | null;
  contact: ContactRecord;
  assignedUserId: string | null;
  messages: MessageRecord[];
}
export interface PageResult<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

export * from "./flows";
export * from "./rehearsal";
export * from "./admin";
export * from "./commerce";
