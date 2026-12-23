import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Inject,
  NotFoundException,
  Param,
  Post,
  Query,
  Req,
} from "@nestjs/common";
import { ApiTags, ApiCookieAuth } from "@nestjs/swagger";
import { z } from "zod";
import {
  assertActive,
  businessProfile,
  cancelRenewal,
  completeMockCheckout,
  PaymentError,
  paymentMode,
  readIntegration,
  startCheckout,
  subscriptionSummary,
  syncCheckout,
} from "@portalflow/core";
import type { BillingCheckout } from "@portalflow/database";
import {
  canManage,
  checkoutSchema,
  pageSchema,
  type CheckoutRecord,
} from "@portalflow/shared";
import { Database } from "./database";
import { AuthRequest, Public } from "./auth";
import { parse } from "./controllers";
const planFields = {
  id: true,
  name: true,
  description: true,
  monthlyPaise: true,
  yearlyPaise: true,
  maxNumbers: true,
  maxMembers: true,
  maxContacts: true,
  maxBots: true,
  monthlyMessages: true,
  isDefault: true,
  revision: true,
} as const;
const paymentFields = {
  id: true,
  receiptNumber: true,
  description: true,
  basePaise: true,
  taxPaise: true,
  totalPaise: true,
  currency: true,
  status: true,
  provider: true,
  reference: true,
  paidAt: true,
} as const;
const view = (c: BillingCheckout): CheckoutRecord => ({
  id: c.id,
  kind: c.kind as CheckoutRecord["kind"],
  provider: c.provider,
  description: c.description,
  interval: c.interval as CheckoutRecord["interval"],
  basePaise: c.basePaise,
  taxPaise: c.taxPaise,
  totalPaise: c.totalPaise,
  status: c.status,
  url: c.status === "PENDING" ? c.url : null,
});
function manage(req: AuthRequest) {
  if (!canManage(req.auth.role))
    throw new ForbiddenException("Workspace administrator required");
}
async function catalogue(database: Database) {
  const { db } = database;
  const [plans, packs, profile] = await Promise.all([
    db.subscriptionPlan.findMany({
      // A ₹0 plan that is not the free starting plan is a private one, given out by the admin.
      where: {
        archived: false,
        OR: [{ isDefault: true }, { monthlyPaise: { gt: 0 } }],
      },
      select: planFields,
      orderBy: [{ monthlyPaise: "asc" }, { createdAt: "asc" }],
    }),
    db.messagePack.findMany({
      where: { archived: false },
      select: { id: true, name: true, messages: true, pricePaise: true },
      orderBy: { messages: "asc" },
    }),
    businessProfile(db),
  ]);
  return { plans, packs, taxPercent: profile.taxPercent };
}
@ApiTags("Public pricing")
@Controller("pricing")
export class PricingController {
  constructor(@Inject(Database) private readonly database: Database) {}
  @Public() @Get() get() {
    return catalogue(this.database);
  }
}
@ApiTags("Workspace access and usage")
@ApiCookieAuth()
@Controller("billing")
export class BillingController {
  constructor(@Inject(Database) private readonly database: Database) {}
  @Get("subscription") get(@Req() req: AuthRequest) {
    return this.database.db.$transaction((tx) =>
      subscriptionSummary(tx, req.auth.tenantId),
    );
  }
  @Get("overview") async overview(@Req() req: AuthRequest) {
    const { db } = this.database,
      { tenantId } = req.auth;
    const [subscription, offers, mode, razorpay, current, pending] =
      await Promise.all([
        this.get(req),
        catalogue(this.database),
        paymentMode(db),
        readIntegration(db, "razorpay"),
        db.tenantSubscription.findUnique({ where: { tenantId } }),
        db.billingCheckout.findFirst({
          where: {
            tenantId,
            status: "PENDING",
            cancelState: null,
            url: { not: null },
            createdAt: { gt: new Date(Date.now() - 86400000) },
          },
          orderBy: { createdAt: "desc" },
        }),
      ]);
    const checkout = current?.checkoutId
      ? await db.billingCheckout.findFirst({
          where: { id: current.checkoutId, tenantId },
        })
      : null;
    return {
      subscription,
      ...offers,
      paymentMode: mode,
      testMode: mode === "MOCK" || !!razorpay?.keyId.startsWith("rzp_test_"),
      pendingCheckout:
        pending && canManage(req.auth.role) ? view(pending) : null,
      renewal:
        checkout && ["ACTIVE", "PAST_DUE"].includes(checkout.status)
          ? {
              status: checkout.status,
              totalPaise: checkout.totalPaise,
              interval: checkout.interval,
              nextPaymentAt: checkout.currentEnd,
              cancelled: !!checkout.cancelState,
            }
          : null,
    };
  }
  @Post("checkout") async checkout(
    @Req() req: AuthRequest,
    @Body() body: unknown,
  ) {
    manage(req);
    return view(
      await startCheckout(this.database.db, req.auth.tenantId, {
        ...parse(checkoutSchema, body),
        userId: req.auth.userId,
      }),
    );
  }
  /** Used by the page a customer returns to. The answer comes from Razorpay, not the browser. */
  @Get("checkout/:id") async status(
    @Req() req: AuthRequest,
    @Param("id") id: string,
  ) {
    manage(req);
    const where = {
      id: parse(z.string().uuid(), id),
      tenantId: req.auth.tenantId,
    };
    const { db } = this.database;
    const checkout = await db.billingCheckout.findFirst({ where });
    if (!checkout) throw new NotFoundException();
    if (
      checkout.status === "PENDING" &&
      (checkout.lastCheckedAt?.getTime() ?? 0) < Date.now() - 4000
    )
      // The worker keeps checking too, so a slow provider only delays the answer.
      await syncCheckout(db, checkout).catch((error: unknown) => {
        if (!(error instanceof PaymentError)) throw error;
      });
    return view(await db.billingCheckout.findFirstOrThrow({ where }));
  }
  @Post("checkout/:id/test-payment") async testPayment(
    @Req() req: AuthRequest,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    manage(req);
    const { succeed } = parse(
      z.object({ succeed: z.boolean() }).strict(),
      body,
    );
    await completeMockCheckout(
      this.database.db,
      req.auth.tenantId,
      parse(z.string().uuid(), id),
      succeed,
    );
    return this.status(req, id);
  }
  @Post("cancel-renewal") async cancel(@Req() req: AuthRequest) {
    manage(req);
    await cancelRenewal(this.database.db, req.auth.tenantId);
    return this.get(req);
  }
  @Get("payments") async payments(
    @Req() req: AuthRequest,
    @Query() query: unknown,
  ) {
    manage(req);
    const { page, limit } = parse(pageSchema, query),
      where = { tenantId: req.auth.tenantId },
      { db } = this.database;
    const [items, total] = await db.$transaction([
      db.payment.findMany({
        where,
        select: paymentFields,
        orderBy: { paidAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
      db.payment.count({ where }),
    ]);
    return { items, total, page, limit };
  }
  @Get("payments/:id") async receipt(
    @Req() req: AuthRequest,
    @Param("id") id: string,
  ) {
    manage(req);
    const payment = await this.database.db.payment.findFirst({
      where: { id: parse(z.string().uuid(), id), tenantId: req.auth.tenantId },
      select: { ...paymentFields, tenant: { select: { name: true } } },
    });
    if (!payment) throw new NotFoundException();
    const { tenant, ...details } = payment;
    const seller = await businessProfile(this.database.db);
    return { ...details, customer: tenant.name, seller };
  }
  @Post("retry-blocked") async retry(@Req() req: AuthRequest) {
    manage(req);
    return this.database.db.$transaction(async (tx) => {
      await assertActive(tx, req.auth.tenantId);
      const rows = await tx.inboundEvent.findMany({
        where: { tenantId: req.auth.tenantId, status: "QUOTA_BLOCKED" },
        select: { id: true },
        orderBy: { createdAt: "asc" },
        take: 25,
      });
      const result = await tx.inboundEvent.updateMany({
        where: {
          tenantId: req.auth.tenantId,
          id: { in: rows.map((r) => r.id) },
          status: "QUOTA_BLOCKED",
        },
        data: { status: "PENDING", error: null },
      });
      await tx.auditLog.create({
        data: {
          tenantId: req.auth.tenantId,
          actorId: req.auth.userId,
          action: "inbound.retry_quota_blocked",
        },
      });
      return { queued: result.count };
    });
  }
}
