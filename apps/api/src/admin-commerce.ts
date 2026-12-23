import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import { ApiCookieAuth, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import {
  EMAIL_LIFETIME_MS,
  businessProfile,
  cancelRenewal,
  graph,
  lockTenant,
  ProviderError,
  randomSecret,
  RazorpayProvider,
  readIntegration,
  recordOfflinePayment,
  SetupError,
  subscribeApp,
  subscriptionSummary,
  webhookUrl,
  webOrigin,
  writeIntegration,
} from "@portalflow/core";
import type { Prisma } from "@portalflow/database";
import {
  addClientSchema,
  adminConnectNumberSchema,
  businessSettingsSchema,
  creditAdjustmentSchema,
  messagePackSchema,
  metaSettingsSchema,
  offlinePaymentSchema,
  pageSchema,
  razorpaySettingsSchema,
} from "@portalflow/shared";
import { Accounts } from "./accounts";
import { PlatformAdminGuard } from "./admin";
import { AuthRequest } from "./auth";
import { config } from "./config";
import { parse } from "./controllers";
import { Database } from "./database";
import { Connections } from "./whatsapp";
const idSchema = z.string().uuid();
/** Everything a super admin runs without a developer. Every change is in the platform audit log. */
@ApiTags("Platform clients, payments and integrations")
@ApiCookieAuth()
@UseGuards(PlatformAdminGuard)
@Controller("admin")
export class AdminCommerceController {
  constructor(
    @Inject(Database) private readonly database: Database,
    @Inject(Accounts) private readonly accounts: Accounts,
    @Inject(Connections) private readonly connections: Connections,
  ) {}
  private log(
    tx: Prisma.TransactionClient,
    req: AuthRequest,
    action: string,
    resourceId: string,
    details: Prisma.InputJsonObject = {},
  ) {
    return tx.platformAuditLog.create({
      data: { actorId: req.auth.userId, action, resourceId, details },
    });
  }
  private async tenant(id: string) {
    const tenant = await this.database.db.tenant.findUnique({
      where: { id: parse(idSchema, id) },
    });
    if (!tenant) throw new NotFoundException();
    return tenant;
  }
  /** One screen that answers "is everything working, and what do I still need to do?" */
  @Get("setup") async setup() {
    const { db } = this.database,
      late = new Date(Date.now() - 3 * 60000),
      recent = new Date(Date.now() - EMAIL_LIFETIME_MS),
      now = new Date(),
      month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const [
      razorpay,
      meta,
      profile,
      numbers,
      brokenNumbers,
      paidThisMonth,
      reviewPayments,
      subscribers,
      lateEmails,
      failedEmails,
      lateMessages,
      sentThisMonth,
    ] = await Promise.all([
      db.integrationSetting.findUnique({ where: { id: "razorpay" } }),
      db.integrationSetting.findUnique({ where: { id: "meta" } }),
      businessProfile(db),
      db.whatsAppConnection.count({ where: { phoneNumberId: { not: null } } }),
      db.whatsAppConnection.count({
        where: { phoneNumberId: { not: null }, status: { not: "ACTIVE" } },
      }),
      db.payment.aggregate({
        where: {
          status: "PAID",
          provider: { not: "MOCK" },
          paidAt: { gte: month },
        },
        _sum: { totalPaise: true },
        _count: true,
      }),
      db.payment.count({ where: { status: "REVIEW" } }),
      db.tenantSubscription.findMany({
        where: {
          status: "ACTIVE",
          source: { in: ["RAZORPAY", "OFFLINE"] },
          expiresAt: { gt: now },
        },
        select: { monthlyPaise: true, yearlyPaise: true, interval: true },
      }),
      db.emailOutbox.count({
        // An email that failed before is waiting for its next try, not for the worker.
        where: {
          sentAt: null,
          attempts: 0,
          createdAt: { lt: late, gt: recent },
        },
      }),
      db.emailOutbox.count({
        where: {
          sentAt: null,
          attempts: { gte: 3 },
          createdAt: { gt: recent },
        },
      }),
      db.inboundEvent.count({
        where: { status: "PENDING", receivedAt: { lt: late } },
      }),
      db.messageUsage.aggregate({
        where: { period: now.toISOString().slice(0, 7) },
        _sum: { sent: true },
      }),
    ]);
    const keys = razorpay && (await readIntegration(db, "razorpay"));
    return {
      website: { url: webOrigin(), live: webOrigin().startsWith("https://") },
      payments: {
        configured: !!keys,
        testMode: !!keys?.keyId.startsWith("rzp_test_"),
        lastWebhookAt: razorpay?.lastWebhookAt ?? null,
        pretend: !keys && config.NODE_ENV !== "production",
      },
      whatsapp: {
        platformApp: meta?.status ?? null,
        numbers,
        brokenNumbers,
        sentThisMonth: sentThisMonth._sum.sent ?? 0,
      },
      business: { complete: !!profile.legalName && !!profile.address },
      email: {
        enabled: process.env.EMAIL_DELIVERY_ENABLED !== "false",
        late: lateEmails,
        failed: failedEmails,
      },
      workerLate:
        lateMessages > 0 ||
        (lateEmails > 0 && process.env.EMAIL_DELIVERY_ENABLED !== "false"),
      revenue: {
        paidThisMonthPaise: paidThisMonth._sum.totalPaise ?? 0,
        paymentsThisMonth: paidThisMonth._count,
        subscribers: subscribers.length,
        // A yearly plan counts as one twelfth, so months are comparable.
        monthlyRecurringPaise: subscribers.reduce(
          (sum, s) =>
            sum +
            (s.interval === "YEARLY"
              ? Math.round(s.yearlyPaise / 12)
              : s.monthlyPaise),
          0,
        ),
        reviewPayments,
      },
    };
  }
  @Post("tenants") async addClient(
    @Req() req: AuthRequest,
    @Body() body: unknown,
  ) {
    const input = parse(addClientSchema, body);
    return this.database.db.$transaction(async (tx) => {
      const tenant = await this.accounts.createClient(tx, input);
      await this.log(tx, req, "tenant.created", tenant.id, {
        name: tenant.name,
      });
      return tenant;
    });
  }
  @Get("tenants/:id/connections") async numbers(@Param("id") id: string) {
    return this.connections.list((await this.tenant(id)).id);
  }
  @Post("tenants/:id/connections") async connect(
    @Req() req: AuthRequest,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const input = parse(adminConnectNumberSchema, body);
    await this.tenant(id);
    const saved = await this.connections.connect(id, req.auth.userId, input);
    await this.log(this.database.db, req, "whatsapp.connected", id, {
      phone: saved.displayPhone,
      managedByPlatform: input.managedByPlatform,
    });
    return saved;
  }
  @Post("tenants/:id/connections/:connectionId/recheck") recheck(
    @Param("id") id: string,
    @Param("connectionId") connectionId: string,
  ) {
    return this.connections.recheck(parse(idSchema, id), connectionId);
  }
  @Delete("tenants/:id/connections/:connectionId") async disconnect(
    @Req() req: AuthRequest,
    @Param("id") id: string,
    @Param("connectionId") connectionId: string,
  ) {
    const result = await this.connections.disconnect(
      parse(idSchema, id),
      req.auth.userId,
      connectionId,
    );
    await this.log(this.database.db, req, "whatsapp.disconnected", id);
    return result;
  }
  @Post("tenants/:id/payments") async offline(
    @Req() req: AuthRequest,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const input = parse(offlinePaymentSchema, body);
    await this.tenant(id);
    return this.database.db.$transaction(async (tx) => {
      const payment = await recordOfflinePayment(tx, {
        ...input,
        tenantId: id,
        recordedBy: req.auth.userId,
      });
      await this.log(tx, req, "payment.recorded_offline", id, {
        totalPaise: payment.totalPaise,
        reference: input.reference,
        receiptNumber: payment.receiptNumber,
      });
      return subscriptionSummary(tx, id);
    });
  }
  @Post("tenants/:id/credits") async credits(
    @Req() req: AuthRequest,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const input = parse(creditAdjustmentSchema, body);
    await this.tenant(id);
    return this.database.db.$transaction(async (tx) => {
      await lockTenant(tx, id);
      const changed = await tx.tenant.updateMany({
        where: {
          id,
          messageCredits: { gte: Math.max(0, -input.messages) },
        },
        data: { messageCredits: { increment: input.messages } },
      });
      if (!changed.count)
        throw new BadRequestException(
          "This client does not have that many extra messages to remove",
        );
      await this.log(tx, req, "messages.adjusted", id, input);
      return subscriptionSummary(tx, id);
    });
  }
  @Post("tenants/:id/cancel-renewal") async cancel(
    @Req() req: AuthRequest,
    @Param("id") id: string,
  ) {
    await this.tenant(id);
    await cancelRenewal(this.database.db, id);
    await this.log(this.database.db, req, "subscription.renewal_cancelled", id);
    return this.database.db.$transaction((tx) => subscriptionSummary(tx, id));
  }
  @Get("payments") async payments(@Query() query: unknown) {
    const { page, limit, search } = parse(pageSchema, query),
      { db } = this.database;
    const where: Prisma.PaymentWhereInput = search
      ? {
          OR: [
            { tenant: { name: { contains: search, mode: "insensitive" } } },
            { reference: { contains: search, mode: "insensitive" } },
            { providerPaymentId: { contains: search } },
          ],
        }
      : {};
    const [items, total] = await db.$transaction([
      db.payment.findMany({
        where,
        include: { tenant: { select: { name: true } } },
        orderBy: [{ paidAt: "desc" }, { id: "asc" }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      db.payment.count({ where }),
    ]);
    return { items, total, page, limit };
  }
  @Get("packs") packs() {
    return this.database.db.messagePack.findMany({
      orderBy: [{ messages: "asc" }, { id: "asc" }],
    });
  }
  @Post("packs") async createPack(
    @Req() req: AuthRequest,
    @Body() body: unknown,
  ) {
    const input = parse(messagePackSchema, body);
    return this.database.db.$transaction(async (tx) => {
      const pack = await tx.messagePack.create({ data: input });
      await this.log(tx, req, "pack.created", pack.id, input);
      return pack;
    });
  }
  @Patch("packs/:id") async updatePack(
    @Req() req: AuthRequest,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    parse(idSchema, id);
    const { revision, ...data } = parse(
      messagePackSchema.extend({ revision: z.number().int().positive() }),
      body,
    );
    return this.database.db.$transaction(async (tx) => {
      const changed = await tx.messagePack.updateMany({
        where: { id, revision },
        data: { ...data, revision: { increment: 1 } },
      });
      if (!changed.count)
        throw new ConflictException(
          "Message pack changed or no longer exists. Reload before saving.",
        );
      await this.log(tx, req, "pack.updated", id, data);
      return tx.messagePack.findUniqueOrThrow({ where: { id } });
    });
  }
  /** Secrets never leave the server. The panel only learns whether they are saved. */
  @Get("integrations") async integrations() {
    const { db } = this.database;
    const [rows, razorpay, meta, business] = await Promise.all([
      db.integrationSetting.findMany(),
      readIntegration(db, "razorpay"),
      readIntegration(db, "meta"),
      businessProfile(db),
    ]);
    const state = (id: string) => {
      const row = rows.find((r) => r.id === id);
      return {
        status: row?.status ?? null,
        lastError: row?.lastError ?? null,
        lastWebhookAt: row?.lastWebhookAt ?? null,
      };
    };
    return {
      razorpay: {
        ...state("razorpay"),
        keyId: razorpay?.keyId ?? "",
        webhookUrl: `${webOrigin()}/api/v1/webhooks/razorpay`,
        // The admin pastes this one into Razorpay. It only signs notifications to this server.
        webhookSecret: razorpay?.webhookSecret ?? null,
      },
      meta: {
        ...state("meta"),
        appId: meta?.appId ?? "",
        webhookUrl: webhookUrl(),
        verifyToken: meta?.verifyToken ?? null,
      },
      business,
    };
  }
  @Patch("integrations/razorpay") async saveRazorpay(
    @Req() req: AuthRequest,
    @Body() body: unknown,
  ) {
    const input = parse(razorpaySettingsSchema, body),
      { db } = this.database;
    const saved = await readIntegration(db, "razorpay");
    const keySecret =
      input.keySecret ??
      (saved?.keyId === input.keyId ? saved.keySecret : undefined);
    if (!keySecret)
      throw new SetupError("Enter the Key Secret for this Key ID.");
    await new RazorpayProvider(input.keyId, keySecret).verifyKeys();
    await writeIntegration(
      db,
      "razorpay",
      { keyId: input.keyId },
      { keySecret, webhookSecret: saved?.webhookSecret ?? randomSecret() },
      { status: "ACTIVE" },
    );
    await this.log(db, req, "integration.razorpay_saved", "razorpay", {
      keyId: input.keyId,
    });
    return this.integrations();
  }
  @Patch("integrations/meta") async saveMeta(
    @Req() req: AuthRequest,
    @Body() body: unknown,
  ) {
    const input = parse(metaSettingsSchema, body),
      { db } = this.database;
    const saved = await readIntegration(db, "meta");
    const same = saved?.appId === input.appId ? saved : null;
    const appSecret = input.appSecret ?? same?.appSecret,
      systemToken = input.systemToken ?? same?.systemToken;
    if (!appSecret || !systemToken)
      throw new SetupError(
        "Enter the App Secret and the permanent access token.",
      );
    try {
      await graph(`${input.appId}?fields=id`, `${input.appId}|${appSecret}`);
    } catch (error) {
      if (!(error instanceof ProviderError)) throw error;
      throw new SetupError(
        error.options.code === undefined
          ? error.message
          : "Meta did not accept this App ID and App Secret. Copy both from App settings > Basic.",
      );
    }
    try {
      await graph("me?fields=id", systemToken);
    } catch (error) {
      if (!(error instanceof ProviderError)) throw error;
      throw new SetupError(error.message);
    }
    const verifyToken = saved?.verifyToken ?? randomSecret();
    const save = (status: string, lastError?: string) =>
      writeIntegration(
        db,
        "meta",
        { appId: input.appId },
        { appSecret, systemToken, verifyToken },
        { status, lastError },
      );
    // Saved first, because Meta calls our address back while subscribing.
    await save("WEBHOOK_PENDING");
    try {
      await subscribeApp(input.appId, appSecret, webhookUrl(), verifyToken);
      await save("ACTIVE");
    } catch (error) {
      if (!(error instanceof ProviderError)) throw error;
      await save(
        "WEBHOOK_PENDING",
        `Automatic message delivery setup did not finish: ${error.message}`,
      );
    }
    await this.log(db, req, "integration.meta_saved", "meta", {
      appId: input.appId,
    });
    return this.integrations();
  }
  @Patch("integrations/business") async saveBusiness(
    @Req() req: AuthRequest,
    @Body() body: unknown,
  ) {
    const input = parse(businessSettingsSchema, body),
      { db } = this.database;
    await writeIntegration(db, "business", input, {});
    await this.log(db, req, "integration.business_saved", "business", input);
    return this.integrations();
  }
}
