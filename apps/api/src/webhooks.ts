import { createHash } from "node:crypto";
import {
  BadRequestException,
  Controller,
  ForbiddenException,
  Get,
  Header,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  Post,
  Query,
  Req,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { Request } from "express";
import { z } from "zod";
import {
  connectionSecret,
  readIntegration,
  receiveRazorpay,
  receiveWhatsApp,
  sameSecret,
  validSignature,
} from "@portalflow/core";
import { Database } from "./database";
import { Public } from "./auth";
import { InboxGateway } from "./inbox.gateway";
type RawRequest = Request & { rawBody?: Buffer };
const challengeSchema = z.object({
  "hub.mode": z.literal("subscribe"),
  "hub.verify_token": z.string().min(1).max(200),
  "hub.challenge": z.string().regex(/^[\w-]{1,200}$/),
});
/**
 * Called by Meta and Razorpay, not by browsers. There is no session here: every request is
 * accepted only when its signature matches the exact bytes received.
 */
@ApiTags("Provider webhooks")
@Public()
@Controller("webhooks")
export class WebhooksController {
  constructor(
    @Inject(Database) private readonly database: Database,
    @Inject(InboxGateway) private readonly gateway: InboxGateway,
  ) {}
  private answer(query: unknown, verifyToken: string | undefined) {
    const input = challengeSchema.safeParse(query);
    if (
      !input.success ||
      !verifyToken ||
      !sameSecret(input.data["hub.verify_token"], verifyToken)
    )
      throw new ForbiddenException("Verification failed");
    return input.data["hub.challenge"];
  }
  private signed(req: RawRequest, secret: string | null | undefined) {
    const header = req.headers["x-hub-signature-256"];
    if (
      !req.rawBody ||
      !secret ||
      typeof header !== "string" ||
      !header.startsWith("sha256=") ||
      !validSignature(req.rawBody, header.slice(7), secret)
    )
      throw new ForbiddenException("Invalid signature");
  }
  private async publish(
    changed: Array<{ tenantId: string; conversationId: string }>,
  ) {
    for (const event of changed)
      await this.gateway.publish(event.tenantId, event.conversationId);
    return { ok: true };
  }
  private connection(id: string) {
    if (!z.string().uuid().safeParse(id).success) throw new NotFoundException();
    return this.database.db.whatsAppConnection.findFirst({
      where: { id, mode: "OWN", phoneNumberId: { not: null } },
    });
  }
  @Get("whatsapp") @Header("Content-Type", "text/plain") async verifyPlatform(
    @Query() query: unknown,
  ) {
    const settings = await readIntegration(this.database.db, "meta");
    const answer = this.answer(query, settings?.verifyToken);
    await this.database.db.integrationSetting.updateMany({
      where: { id: "meta" },
      data: { status: "ACTIVE", lastError: null },
    });
    return answer;
  }
  @Post("whatsapp") @HttpCode(200) async receivePlatform(
    @Req() req: RawRequest,
  ) {
    const settings = await readIntegration(this.database.db, "meta");
    this.signed(req, settings?.appSecret);
    const result = await receiveWhatsApp(this.database.db, req.body, {
      mode: "PLATFORM",
    });
    await this.database.db.integrationSetting.updateMany({
      where: { id: "meta" },
      data: { lastWebhookAt: new Date() },
    });
    return this.publish(result.changed);
  }
  @Get("whatsapp/:id") @Header("Content-Type", "text/plain") async verify(
    @Param("id") id: string,
    @Query() query: unknown,
  ) {
    const connection = await this.connection(id);
    const answer = this.answer(
      query,
      connection ? connectionSecret.verifyToken(connection) : undefined,
    );
    await this.database.db.whatsAppConnection.update({
      where: { id },
      data: { webhookVerifiedAt: new Date() },
    });
    return answer;
  }
  @Post("whatsapp/:id") @HttpCode(200) async receive(
    @Param("id") id: string,
    @Req() req: RawRequest,
  ) {
    const connection = await this.connection(id);
    this.signed(req, connection && connectionSecret.appSecret(connection));
    const result = await receiveWhatsApp(this.database.db, req.body, {
      connectionId: id,
    });
    return this.publish(result.changed);
  }
  @Post("razorpay") @HttpCode(200) async razorpay(@Req() req: RawRequest) {
    const settings = await readIntegration(this.database.db, "razorpay");
    if (
      !req.rawBody ||
      !settings ||
      !validSignature(
        req.rawBody,
        req.headers["x-razorpay-signature"],
        settings.webhookSecret,
      )
    )
      throw new ForbiddenException("Invalid signature");
    if (!req.body || typeof req.body !== "object")
      throw new BadRequestException();
    const header = req.headers["x-razorpay-event-id"];
    const id =
      typeof header === "string" && header
        ? header.slice(0, 200)
        : createHash("sha256").update(req.rawBody).digest("hex");
    return { result: await receiveRazorpay(this.database.db, req.body, id) };
  }
}
