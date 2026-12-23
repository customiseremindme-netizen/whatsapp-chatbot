import { z } from "zod";
import type { BillingInterval, SubscriptionSummary } from "./admin";
const interval = z.enum(["MONTHLY", "YEARLY"]);
/** Values copied from another website often carry spaces or line breaks. */
const pasted = (max: number) =>
  z
    .string()
    .transform((value) => value.replace(/\s+/g, ""))
    .pipe(z.string().min(1).max(max));
const metaId = (label: string) =>
  z
    .string()
    .transform((value) => value.replace(/\s+/g, ""))
    .pipe(z.string().regex(/^\d{5,25}$/, `${label} contains digits only`));
export const connectNumberSchema = z
  .object({
    label: z.string().trim().min(1).max(60),
    phoneNumberId: metaId("Phone Number ID"),
    wabaId: metaId("WhatsApp Business Account ID"),
    accessToken: pasted(1000).optional(),
    appSecret: pasted(100).optional(),
    pin: z
      .string()
      .regex(/^\d{6}$/, "The PIN has 6 digits")
      .optional(),
  })
  .strict();
export type ConnectNumberValues = z.input<typeof connectNumberSchema>;
export const adminConnectNumberSchema = connectNumberSchema
  .extend({ managedByPlatform: z.boolean().default(false) })
  .strict();
export const checkoutSchema = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z.literal("SUBSCRIPTION"),
      planId: z.string().uuid(),
      interval,
    })
    .strict(),
  z.object({ kind: z.literal("TOPUP"), packId: z.string().uuid() }).strict(),
]);
export type CheckoutValues = z.infer<typeof checkoutSchema>;
export const messagePackSchema = z
  .object({
    name: z.string().trim().min(1).max(60),
    messages: z.number().int().min(1).max(10000000),
    pricePaise: z.number().int().min(100).max(1000000000),
    archived: z.boolean().default(false),
  })
  .strict();
export type MessagePackValues = z.infer<typeof messagePackSchema>;
export type MessagePackRecord = MessagePackValues & {
  id: string;
  revision: number;
};
export const offlinePaymentSchema = z
  .object({
    planId: z.string().uuid(),
    interval,
    basePaise: z.number().int().min(0).max(1000000000),
    reference: z.string().trim().min(3).max(200),
  })
  .strict();
export const creditAdjustmentSchema = z
  .object({
    messages: z
      .number()
      .int()
      .min(-10000000)
      .max(10000000)
      .refine((value) => value !== 0, "Enter a number other than 0"),
    reason: z.string().trim().min(3).max(500),
  })
  .strict();
export const addClientSchema = z
  .object({
    workspaceName: z.string().trim().min(1).max(100),
    ownerName: z.string().trim().min(1).max(100),
    ownerEmail: z
      .string()
      .trim()
      .email()
      .max(254)
      .transform((v) => v.toLowerCase()),
  })
  .strict();
/** Secrets are optional on update: an empty box keeps the saved value. */
export const razorpaySettingsSchema = z
  .object({
    keyId: pasted(100).pipe(
      z
        .string()
        .regex(
          /^rzp_(test|live)_[A-Za-z0-9]+$/,
          "The Key ID starts with rzp_test_ or rzp_live_",
        ),
    ),
    keySecret: pasted(200).optional(),
  })
  .strict();
export const metaSettingsSchema = z
  .object({
    appId: metaId("App ID"),
    appSecret: pasted(100).optional(),
    systemToken: pasted(1000).optional(),
  })
  .strict();
export const businessSettingsSchema = z
  .object({
    legalName: z.string().trim().max(150),
    gstin: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^([0-9]{2}[A-Z0-9]{13})?$/, "GSTIN has 15 characters"),
    address: z.string().trim().max(500),
    taxPercent: z.number().min(0).max(50),
  })
  .strict();
export type BusinessSettings = z.infer<typeof businessSettingsSchema>;
export interface WhatsAppConnectionRecord {
  id: string;
  label: string;
  mode: "OWN" | "PLATFORM";
  displayPhone: string;
  verifiedName: string | null;
  quality: string | null;
  phoneNumberId: string | null;
  wabaId: string;
  status: string;
  lastError: string | null;
  webhookVerifiedAt: string | null;
  lastWebhookAt: string | null;
  createdAt: string;
  /** Shown only when automatic webhook setup did not finish. */
  manualSetup?: { callbackUrl: string; verifyToken: string };
}
export interface PaymentRecord {
  id: string;
  receiptNumber: number;
  description: string;
  basePaise: number;
  taxPaise: number;
  totalPaise: number;
  currency: string;
  status: string;
  provider: string;
  reference: string | null;
  paidAt: string;
}
export interface PlanOffer {
  id: string;
  name: string;
  description: string;
  monthlyPaise: number;
  yearlyPaise: number;
  maxNumbers: number;
  maxMembers: number;
  maxContacts: number;
  maxBots: number;
  monthlyMessages: number;
  isDefault: boolean;
}
export interface PackOffer {
  id: string;
  name: string;
  messages: number;
  pricePaise: number;
}
export interface PricingCatalogue {
  plans: PlanOffer[];
  packs: PackOffer[];
  taxPercent: number;
}
export interface BillingOverview extends PricingCatalogue {
  subscription: SubscriptionSummary;
  paymentMode: "RAZORPAY" | "MOCK" | "NONE";
  testMode: boolean;
  pendingCheckout: CheckoutRecord | null;
  renewal: {
    status: "ACTIVE" | "PAST_DUE";
    totalPaise: number;
    interval: BillingInterval | null;
    nextPaymentAt: string | null;
    cancelled: boolean;
  } | null;
}
export interface CheckoutRecord {
  id: string;
  kind: "SUBSCRIPTION" | "TOPUP";
  provider: string;
  description: string;
  interval: BillingInterval | null;
  basePaise: number;
  taxPaise: number;
  totalPaise: number;
  status: string;
  url: string | null;
}
