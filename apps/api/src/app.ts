import { AdminCommerceController } from "./admin-commerce";
import { BillingController, PricingController } from "./billing";
import "reflect-metadata";
import {
  ensureCatalogue,
  EntitlementError,
  PaymentError,
  SetupError,
} from "@portalflow/core";
import {
  AdminController,
  ConfigurationController,
  PlatformAdminGuard,
} from "./admin";
import { BotsController, LeadsController } from "./bots";
import {
  Module,
  Catch,
  ArgumentsHost,
  ExceptionFilter,
  HttpException,
  Controller,
  Get,
  Inject,
} from "@nestjs/common";
import { APP_GUARD, NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { SwaggerModule, DocumentBuilder } from "@nestjs/swagger";
import { json, Response, Request, NextFunction } from "express";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import Redis from "ioredis";
import { Database } from "./database";
import { Accounts } from "./accounts";
import { AuthGuard, Public } from "./auth";
import { AuthController, TenantController } from "./controllers";
import { config } from "./config";
import {
  ContactsController,
  ConversationsController,
  MockWhatsAppController,
} from "./messaging";
import { InboxGateway } from "./inbox.gateway";
import { WebhooksController } from "./webhooks";
import { Connections, WhatsAppController } from "./whatsapp";
@Catch()
class Errors implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    const expected =
      error instanceof SetupError || error instanceof PaymentError;
    const status = expected
      ? 400
      : error instanceof EntitlementError
        ? 403
        : error instanceof HttpException
          ? error.getStatus()
          : 500;
    if (status === 500)
      console.error(
        JSON.stringify({
          event: "request.error",
          type: error instanceof Error ? error.name : "Unknown",
        }),
      );
    res.status(status).json({
      statusCode: status,
      error:
        error instanceof EntitlementError
          ? { message: error.message, code: error.code }
          : expected
            ? { message: error.message }
            : error instanceof HttpException
              ? error.getResponse()
              : "Internal server error",
    });
  }
}
@Controller("health")
class Health {
  constructor(@Inject(Database) private readonly database: Database) {}
  @Public() @Get() async health() {
    await this.database.db.$queryRaw`SELECT 1`;
    return { status: "ok" };
  }
}
@Module({
  controllers: [
    BillingController,
    PricingController,
    WebhooksController,
    WhatsAppController,
    AdminController,
    AdminCommerceController,
    ConfigurationController,
    BotsController,
    LeadsController,
    AuthController,
    TenantController,
    Health,
    ContactsController,
    ConversationsController,
    MockWhatsAppController,
  ],
  providers: [
    PlatformAdminGuard,
    Database,
    Accounts,
    Connections,
    InboxGateway,
    { provide: APP_GUARD, useClass: AuthGuard },
  ],
})
class AppModule {}
export async function createApp() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    rawBody: true,
    logger: ["error", "warn", "log"],
  });
  app.set("trust proxy", config.TRUST_PROXY);
  app.enableShutdownHooks();
  await ensureCatalogue(app.get(Database).db);
  app.setGlobalPrefix("api/v1");
  app.useGlobalFilters(new Errors());
  app.use(helmet());
  app.use(cookieParser());
  app.enableCors({
    origin: config.WEB_ORIGIN,
    credentials: true,
    methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "X-CSRF-Token"],
  });
  const redis = new Redis(config.REDIS_URL, {
    maxRetriesPerRequest: 1,
    lazyConnect: true,
  });
  redis.on("error", () =>
    console.error(JSON.stringify({ event: "redis.unavailable" })),
  );
  await redis.connect();
  app.use(async (req: Request, res: Response, next: NextFunction) => {
    // Meta and Razorpay send no Origin. Their requests are authenticated by signature.
    const webhook = req.path.startsWith("/api/v1/webhooks/");
    if (
      !webhook &&
      !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
      req.headers.origin !== config.WEB_ORIGIN
    ) {
      res.status(403).json({ error: "Origin not permitted" });
      return;
    }
    try {
      const auth =
        req.path.startsWith("/api/v1/auth/") &&
        ![
          "/api/v1/auth/me",
          "/api/v1/auth/sessions",
          "/api/v1/auth/refresh",
        ].includes(req.path);
      const [bucket, limit] = webhook
        ? ["webhook", 3000]
        : auth
          ? ["auth", 30]
          : // A whole office can share one address, with an open inbox on every desk.
            ["api", 1200];
      const key = `limit:${bucket}:${req.ip}:${Math.floor(Date.now() / 60000)}`;
      const count = (await redis.eval(
        "local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],60) end; return n",
        1,
        key,
      )) as number;
      if (count > (limit as number)) {
        res.setHeader("Retry-After", "60");
        res
          .status(429)
          .json({ error: "Too many requests. Wait a minute and try again." });
        return;
      }
      next();
    } catch {
      res.status(503).json({ error: "Rate limiter unavailable" });
    }
  });
  // Meta may send up to 3 MB. Other routes keep the framework's small default. The wrapper
  // is required: the framework skips its own JSON parser when it finds one registered directly.
  const webhookBody = json({
    limit: "3mb",
    verify: (req, _res, body) => {
      (req as Request & { rawBody?: Buffer }).rawBody = body;
    },
  });
  app.use(
    "/api/v1/webhooks",
    (req: Request, res: Response, next: NextFunction) =>
      webhookBody(req, res, next),
  );
  const document = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle("PortalFlow Phase 1 API")
      .setVersion("0.1.0")
      .addCookieAuth("pf_access")
      .build(),
  );
  // The developer reference is not for the public website.
  if (config.NODE_ENV !== "production")
    SwaggerModule.setup("api/docs", app, document);
  const close = app.close.bind(app);
  app.close = async () => {
    redis.disconnect();
    await close();
  };
  return app;
}
