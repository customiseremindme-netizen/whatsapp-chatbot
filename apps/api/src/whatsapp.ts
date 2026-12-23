import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Inject,
  Injectable,
  Param,
  Post,
  Req,
} from "@nestjs/common";
import { ApiCookieAuth, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import {
  connectionSecret,
  connectNumber,
  disconnectNumber,
  publicConnection,
  recheckConnection,
  webhookUrl,
  type ConnectInput,
} from "@portalflow/core";
import type { WhatsAppConnection } from "@portalflow/database";
import {
  canManage,
  connectNumberSchema,
  type WhatsAppConnectionRecord,
} from "@portalflow/shared";
import { Database } from "./database";
import { AuthRequest } from "./auth";
import { parse } from "./controllers";
/** Shared by the client panel and the super admin panel, so both behave the same. */
@Injectable()
export class Connections {
  constructor(@Inject(Database) private readonly database: Database) {}
  private view(connection: WhatsAppConnection): WhatsAppConnectionRecord {
    return {
      ...publicConnection(connection),
      // Needed only to finish by hand; the token confirms this address to Meta, nothing more.
      ...(connection.mode === "OWN" &&
      connection.phoneNumberId &&
      connection.status === "WEBHOOK_PENDING"
        ? {
            manualSetup: {
              callbackUrl: webhookUrl(connection.id),
              verifyToken: connectionSecret.verifyToken(connection),
            },
          }
        : {}),
    };
  }
  async list(tenantId: string) {
    const rows = await this.database.db.whatsAppConnection.findMany({
      where: { tenantId, phoneNumberId: { not: null } },
      orderBy: { createdAt: "asc" },
    });
    return rows.map((row) => this.view(row));
  }
  private async log(
    tenantId: string,
    actorId: string,
    action: string,
    resourceId: string,
  ) {
    await this.database.db.auditLog.create({
      data: { tenantId, actorId, action, resourceId },
    });
  }
  async connect(tenantId: string, actorId: string, input: ConnectInput) {
    const saved = await connectNumber(this.database.db, tenantId, input);
    await this.log(tenantId, actorId, "whatsapp.connected", saved.id);
    return this.view(saved);
  }
  async recheck(tenantId: string, id: string) {
    return this.view(
      await recheckConnection(
        this.database.db,
        tenantId,
        parse(z.string().uuid(), id),
      ),
    );
  }
  async disconnect(tenantId: string, actorId: string, id: string) {
    parse(z.string().uuid(), id);
    await this.database.db.$transaction((tx) =>
      disconnectNumber(tx, tenantId, id),
    );
    await this.log(tenantId, actorId, "whatsapp.disconnected", id);
    return { ok: true };
  }
}
function manage(req: AuthRequest) {
  if (!canManage(req.auth.role))
    throw new ForbiddenException("Workspace administrator required");
}
@ApiTags("WhatsApp numbers")
@ApiCookieAuth()
@Controller("whatsapp/connections")
export class WhatsAppController {
  constructor(@Inject(Connections) private readonly connections: Connections) {}
  @Get() list(@Req() req: AuthRequest) {
    manage(req);
    return this.connections.list(req.auth.tenantId);
  }
  @Post() connect(@Req() req: AuthRequest, @Body() body: unknown) {
    manage(req);
    return this.connections.connect(req.auth.tenantId, req.auth.userId, {
      ...parse(connectNumberSchema, body),
      managedByPlatform: false,
    });
  }
  @Post(":id/recheck") recheck(
    @Req() req: AuthRequest,
    @Param("id") id: string,
  ) {
    manage(req);
    return this.connections.recheck(req.auth.tenantId, id);
  }
  @Delete(":id") disconnect(@Req() req: AuthRequest, @Param("id") id: string) {
    manage(req);
    return this.connections.disconnect(req.auth.tenantId, req.auth.userId, id);
  }
}
