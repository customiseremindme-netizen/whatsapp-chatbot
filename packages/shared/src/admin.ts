import { z } from "zod";
export const planSchema = z
  .object({
    name: z.string().trim().min(1).max(60),
    description: z.string().trim().max(200).default(""),
    monthlyPaise: z.number().int().min(0).max(100000000),
    yearlyPaise: z.number().int().min(0).max(1000000000),
    maxNumbers: z.number().int().min(1).max(1000),
    maxMembers: z.number().int().min(1).max(10000),
    maxContacts: z.number().int().min(1).max(10000000),
    maxBots: z.number().int().min(1).max(10000),
    monthlyMessages: z.number().int().min(0).max(100000000).default(1000),
    isDefault: z.boolean().default(false),
    archived: z.boolean().default(false),
  })
  .strict()
  .refine(
    (p) => !p.isDefault || (!p.archived && !p.monthlyPaise && !p.yearlyPaise),
    {
      message: "The free starting plan must cost ₹0 and cannot be archived",
      path: ["isDefault"],
    },
  );
export type PlanValues = z.infer<typeof planSchema>;
export type PlanRecord = PlanValues & {
  id: string;
  currency: string;
  revision: number;
};
const colourSchema = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, "Use a colour such as #293E95");
export const configurationSchema = z
  .object({
    brandName: z.string().trim().min(1).max(60),
    primaryColor: colourSchema,
    accentColor: colourSchema,
    supportEmail: z.string().trim().email().max(254),
  })
  .strict();
export type PlatformConfiguration = z.infer<typeof configurationSchema> & {
  revision: number;
};
export const defaultConfiguration: PlatformConfiguration = {
  brandName: "PortalFlow",
  primaryColor: "#293E95",
  accentColor: "#ACDA21",
  supportEmail: "support@example.com",
  revision: 0,
};

export const assignmentSchema = z
  .object({
    planId: z.string().uuid(),
    status: z.enum(["ACTIVE", "PAUSED", "CANCELLED"]),
    expiresAt: z.string().datetime(),
    revision: z.number().int().min(0),
    reason: z.string().trim().min(3).max(500),
  })
  .strict();
export type BillingInterval = "MONTHLY" | "YEARLY";
export interface SubscriptionSummary {
  source: "FREE" | "TRIAL" | "MANUAL" | "OFFLINE" | "RAZORPAY" | "MOCK";
  status: string;
  active: boolean;
  planName: string;
  planId: string | null;
  planRevision: number | null;
  revision: number;
  interval: BillingInterval | null;
  cancelAtPeriodEnd: boolean;
  /** Set when a paid plan ended and the workspace returned to the free plan. */
  previousPlanName: string | null;
  expiresAt: string | null;
  limits: {
    contacts: number;
    bots: number;
    members: number;
    numbers: number;
    messages: number;
  };
  usage: {
    contacts: number;
    bots: number;
    members: number;
    invitations: number;
    numbers: number;
    blockedInbound: number;
  };
  messages: {
    period: string;
    sent: number;
    fromPlan: number;
    credits: number;
    remaining: number;
  };
}
