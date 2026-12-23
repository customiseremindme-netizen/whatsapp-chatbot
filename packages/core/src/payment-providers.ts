import { z } from "zod";
export type BillingInterval = "MONTHLY" | "YEARLY";
/** A payment problem that is safe to show to the person paying. */
export class PaymentError extends Error {
  constructor(
    message: string,
    readonly notFound = false,
  ) {
    super(message);
  }
}
export interface ProviderPayment {
  id: string;
  amountPaise: number;
  currency: string;
  paidAt: Date;
}
/** One provider-neutral shape for webhooks and status checks, so both follow the same rules. */
export interface ProviderUpdate {
  ref: string;
  status: "PENDING" | "ACTIVE" | "PAST_DUE" | "ENDED" | "PAID" | "EXPIRED";
  currentEnd: Date | null;
  occurredAt: Date;
  payments: ProviderPayment[];
}
interface CheckoutRequest {
  checkoutId: string;
  tenantId: string;
  description: string;
  totalPaise: number;
  customer: { name: string; email: string };
  returnUrl: string;
}
const money = z.object({
  id: z.string().min(1),
  amount: z.coerce.number().int(),
  currency: z.string(),
  status: z.string().optional(),
  created_at: z.number().optional(),
});
const subscription = z.object({
  id: z.string().min(1),
  status: z.string(),
  current_end: z.number().nullish(),
  short_url: z.string().optional(),
});
const link = z.object({
  id: z.string().min(1),
  status: z.string(),
  short_url: z.string().optional(),
  payments: z
    .array(
      z.object({
        payment_id: z.string(),
        amount: z.coerce.number(),
        status: z.string().optional(),
        created_at: z.number().optional(),
      }),
    )
    .nullish(),
});
const invoices = z.object({
  items: z.array(
    z.object({
      status: z.string().nullish(),
      payment_id: z.string().nullish(),
      amount: z.number().nullish(),
      currency: z.string().nullish(),
      paid_at: z.number().nullish(),
    }),
  ),
});
const date = (seconds: number | null | undefined) =>
  seconds ? new Date(seconds * 1000) : null;
const subscriptionStatus: Record<string, ProviderUpdate["status"]> = {
  created: "PENDING",
  authenticated: "PENDING",
  active: "ACTIVE",
  pending: "PAST_DUE",
  halted: "PAST_DUE",
  paused: "PAST_DUE",
  cancelled: "ENDED",
  completed: "ENDED",
  expired: "ENDED",
};
const linkStatus: Record<string, ProviderUpdate["status"]> = {
  created: "PENDING",
  partially_paid: "PENDING",
  paid: "PAID",
  cancelled: "EXPIRED",
  expired: "EXPIRED",
};
export class RazorpayProvider {
  constructor(
    private readonly keyId: string,
    private readonly keySecret: string,
  ) {}
  private async call<T>(
    schema: z.ZodType<T>,
    path: string,
    body?: unknown,
  ): Promise<T> {
    let response: Response;
    try {
      response = await fetch(
        `${(process.env.RAZORPAY_BASE_URL ?? "https://api.razorpay.com").replace(/\/$/, "")}/v1${path}`,
        {
          method: body === undefined ? "GET" : "POST",
          headers: {
            Authorization: `Basic ${Buffer.from(`${this.keyId}:${this.keySecret}`).toString("base64")}`,
            "Content-Type": "application/json",
          },
          ...(body === undefined ? {} : { body: JSON.stringify(body) }),
          redirect: "error",
          signal: AbortSignal.timeout(15000),
        },
      );
    } catch {
      throw new PaymentError(
        "Razorpay could not be reached. Try again in a minute.",
      );
    }
    const data: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const detail = z
        .object({ error: z.object({ description: z.string() }) })
        .safeParse(data);
      throw new PaymentError(
        response.status === 401
          ? "Razorpay rejected the API keys. Check the Key ID and Key Secret."
          : detail.success
            ? `Razorpay: ${detail.data.error.description.slice(0, 200)}`
            : "Razorpay rejected the request.",
        response.status === 404,
      );
    }
    const parsed = schema.safeParse(data);
    if (!parsed.success)
      throw new PaymentError("Razorpay returned an unexpected response.");
    return parsed.data;
  }
  async verifyKeys() {
    await this.call(
      z.object({ items: z.array(z.unknown()) }),
      "/plans?count=1",
    );
  }
  async createPlan(
    name: string,
    interval: BillingInterval,
    totalPaise: number,
  ) {
    const plan = await this.call(
      z.object({ id: z.string().min(1) }),
      "/plans",
      {
        period: interval === "MONTHLY" ? "monthly" : "yearly",
        interval: 1,
        item: { name: name.slice(0, 100), amount: totalPaise, currency: "INR" },
      },
    );
    return plan.id;
  }
  async createSubscription(
    request: CheckoutRequest & { planId: string; interval: BillingInterval },
  ) {
    const created = await this.call(subscription, "/subscriptions", {
      plan_id: request.planId,
      // Ten years of renewals. Either side can cancel at any time.
      total_count: request.interval === "MONTHLY" ? 120 : 10,
      customer_notify: 1,
      expire_by: Math.floor(Date.now() / 1000) + 86400,
      notes: { checkoutId: request.checkoutId, tenantId: request.tenantId },
    });
    if (!created.short_url)
      throw new PaymentError("Razorpay did not return a payment page.");
    return { ref: created.id, url: created.short_url };
  }
  async createOneTime(request: CheckoutRequest) {
    const created = await this.call(link, "/payment_links", {
      amount: request.totalPaise,
      currency: "INR",
      accept_partial: false,
      description: request.description,
      reference_id: request.checkoutId,
      customer: request.customer,
      notify: { email: false, sms: false },
      expire_by: Math.floor(Date.now() / 1000) + 86400,
      callback_url: request.returnUrl,
      callback_method: "get",
      notes: { checkoutId: request.checkoutId, tenantId: request.tenantId },
    });
    if (!created.short_url)
      throw new PaymentError("Razorpay did not return a payment page.");
    return { ref: created.id, url: created.short_url };
  }
  async cancelSubscription(ref: string, atPeriodEnd: boolean) {
    await this.call(
      subscription,
      `/subscriptions/${encodeURIComponent(ref)}/cancel`,
      { cancel_at_cycle_end: atPeriodEnd ? 1 : 0 },
    );
  }
  /** Ask Razorpay directly. Used when a webhook is late, lost or not configured. */
  async check(ref: string, kind: string): Promise<ProviderUpdate> {
    const id = encodeURIComponent(ref),
      occurredAt = new Date();
    if (kind === "TOPUP") {
      const value = await this.call(link, `/payment_links/${id}`);
      return {
        ref,
        status: linkStatus[value.status] ?? "PENDING",
        currentEnd: null,
        occurredAt,
        payments: (value.payments ?? [])
          .filter((p) => p.status === undefined || p.status === "captured")
          .map((p) => ({
            id: p.payment_id,
            amountPaise: p.amount,
            currency: "INR",
            paidAt: date(p.created_at) ?? occurredAt,
          })),
      };
    }
    const value = await this.call(subscription, `/subscriptions/${id}`);
    const list = await this.call(
      invoices,
      `/invoices?subscription_id=${id}&count=100`,
    );
    return {
      ref,
      status: subscriptionStatus[value.status] ?? "PENDING",
      currentEnd: date(value.current_end),
      occurredAt,
      payments: list.items
        .filter((i) => i.status === "paid" && i.payment_id)
        .map((i) => ({
          id: i.payment_id!,
          amountPaise: i.amount ?? 0,
          currency: i.currency ?? "INR",
          paidAt: date(i.paid_at) ?? occurredAt,
        })),
    };
  }
}
const event = z.object({
  event: z.string(),
  created_at: z.number(),
  payload: z.object({
    subscription: z.object({ entity: subscription }).optional(),
    payment_link: z.object({ entity: link }).optional(),
    payment: z.object({ entity: money }).optional(),
  }),
});
/** Read an already verified webhook. Returns null for events this product does not use. */
export function parseRazorpayEvent(payload: unknown): ProviderUpdate | null {
  const parsed = event.safeParse(payload);
  if (!parsed.success) return null;
  const { subscription: sub, payment_link, payment } = parsed.data.payload;
  const occurredAt = new Date(parsed.data.created_at * 1000);
  const captured =
    payment && payment.entity.status === "captured"
      ? [
          {
            id: payment.entity.id,
            amountPaise: payment.entity.amount,
            currency: payment.entity.currency,
            paidAt: date(payment.entity.created_at) ?? occurredAt,
          },
        ]
      : [];
  if (parsed.data.event.startsWith("subscription.") && sub)
    return {
      ref: sub.entity.id,
      status: subscriptionStatus[sub.entity.status] ?? "PENDING",
      currentEnd: date(sub.entity.current_end),
      occurredAt,
      payments: captured,
    };
  if (parsed.data.event.startsWith("payment_link.") && payment_link)
    return {
      ref: payment_link.entity.id,
      status: linkStatus[payment_link.entity.status] ?? "PENDING",
      currentEnd: null,
      occurredAt,
      payments: captured,
    };
  return null;
}
