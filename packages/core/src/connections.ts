import type {
  Prisma,
  PrismaClient,
  WhatsAppConnection,
} from "@portalflow/database";
import { z } from "zod";
import { assertCapacity, lockTenant } from "./entitlements";
import { graph, MetaCloudProvider } from "./meta";
import { ProviderError } from "./provider";
import { decryptSecret, encryptSecret, randomSecret } from "./secrets";
import { readIntegration } from "./settings";
import { webOrigin } from "./notices";
/** A setup problem the person filling in the form can fix. */
export class SetupError extends Error {}
const purpose = (id: string, field: string) => `whatsapp:${id}:${field}`;
export const connectionSecret = {
  token: (c: WhatsAppConnection) =>
    c.tokenCipher ? decryptSecret(c.tokenCipher, purpose(c.id, "token")) : null,
  appSecret: (c: WhatsAppConnection) =>
    c.appSecretCipher
      ? decryptSecret(c.appSecretCipher, purpose(c.id, "appSecret"))
      : null,
  verifyToken: (c: WhatsAppConnection) =>
    decryptSecret(c.verifyTokenCipher, purpose(c.id, "verifyToken")),
};
export const webhookUrl = (connectionId?: string) =>
  `${webOrigin()}/api/v1/webhooks/whatsapp${connectionId ? `/${connectionId}` : ""}`;
export async function liveProvider(
  db: PrismaClient | Prisma.TransactionClient,
  connection: WhatsAppConnection,
) {
  const token =
    connection.mode === "PLATFORM"
      ? (await readIntegration(db, "meta"))?.systemToken
      : connectionSecret.token(connection);
  if (!connection.phoneNumberId || !token)
    throw new ProviderError(
      "This WhatsApp number is disconnected. Connect it again to reply.",
      { retryable: false, connectionBroken: false },
    );
  return new MetaCloudProvider(connection.phoneNumberId, token);
}
const phoneInfo = z.object({
  display_phone_number: z.string(),
  verified_name: z.string().optional(),
  quality_rating: z.string().optional(),
  platform_type: z.string().optional(),
});
async function readPhone(phoneNumberId: string, token: string) {
  const info = phoneInfo.safeParse(
    await graph(
      `${phoneNumberId}?fields=display_phone_number,verified_name,quality_rating,platform_type`,
      token,
    ),
  );
  if (!info.success)
    throw new SetupError(
      "Meta did not recognise this Phone Number ID. Copy it from WhatsApp > API Setup; it is not the phone number itself.",
    );
  return info.data;
}
/** Tell Meta where to deliver this app's messages. Needs the App ID and App Secret only. */
export async function subscribeApp(
  appId: string,
  appSecret: string,
  callbackUrl: string,
  verifyToken: string,
) {
  await graph(`${appId}/subscriptions`, `${appId}|${appSecret}`, {
    method: "POST",
    body: {
      object: "whatsapp_business_account",
      callback_url: callbackUrl,
      verify_token: verifyToken,
      fields: "messages",
    },
  });
}
export interface ConnectInput {
  label: string;
  phoneNumberId: string;
  wabaId: string;
  accessToken?: string;
  appSecret?: string;
  pin?: string;
  managedByPlatform: boolean;
}
export function publicConnection(connection: WhatsAppConnection) {
  return {
    id: connection.id,
    label: connection.label,
    mode: connection.mode as "OWN" | "PLATFORM",
    displayPhone: connection.displayPhone,
    verifiedName: connection.verifiedName,
    quality: connection.quality,
    phoneNumberId: connection.phoneNumberId,
    wabaId: connection.wabaId,
    status: connection.phoneNumberId ? connection.status : "DISCONNECTED",
    lastError: connection.lastError,
    webhookVerifiedAt: connection.webhookVerifiedAt?.toISOString() ?? null,
    lastWebhookAt: connection.lastWebhookAt?.toISOString() ?? null,
    createdAt: connection.createdAt.toISOString(),
  };
}
const reason = (error: unknown) =>
  error instanceof ProviderError || error instanceof SetupError
    ? error.message
    : "Unexpected setup error";
/** Subscribe the app and account to messages. Failure leaves a saved number plus manual steps. */
async function configureWebhook(
  db: PrismaClient,
  connection: WhatsAppConnection,
  token: string,
) {
  try {
    if (connection.mode === "OWN") {
      const appSecret = connectionSecret.appSecret(connection);
      const app = z
        .object({ id: z.string() })
        .safeParse(await graph("app?fields=id", token));
      if (!app.success || !appSecret)
        throw new SetupError("Meta did not identify the app for this token.");
      await subscribeApp(
        app.data.id,
        appSecret,
        webhookUrl(connection.id),
        connectionSecret.verifyToken(connection),
      );
    }
    await graph(`${connection.wabaId}/subscribed_apps`, token, {
      method: "POST",
    });
    return db.whatsAppConnection.update({
      where: { id: connection.id },
      data: { status: "ACTIVE", lastError: null },
    });
  } catch (error) {
    return db.whatsAppConnection.update({
      where: { id: connection.id },
      data: {
        status: "WEBHOOK_PENDING",
        lastError: `Automatic message delivery setup did not finish: ${reason(error)}`,
      },
    });
  }
}
export async function connectNumber(
  db: PrismaClient,
  tenantId: string,
  input: ConnectInput,
) {
  const token = input.managedByPlatform
    ? (await readIntegration(db, "meta"))?.systemToken
    : input.accessToken;
  if (!token)
    throw new SetupError(
      input.managedByPlatform
        ? "Save the platform's Meta app under WhatsApp setup first."
        : "Enter the permanent access token from Meta.",
    );
  if (!input.managedByPlatform && !input.appSecret)
    throw new SetupError("Enter the App Secret from your Meta app.");
  try {
    let info = await readPhone(input.phoneNumberId, token);
    // Reading the phone list proves that this account owns the number.
    const phones = z
      .object({ data: z.array(z.object({ id: z.string() })) })
      .safeParse(
        await graph(`${input.wabaId}/phone_numbers?fields=id&limit=100`, token),
      );
    if (
      !phones.success ||
      !phones.data.data.some((p) => p.id === input.phoneNumberId)
    )
      throw new SetupError(
        "This Phone Number ID does not belong to that WhatsApp Business Account ID. Copy both from the same API Setup page.",
      );
    if (input.pin) {
      await graph(`${input.phoneNumberId}/register`, token, {
        method: "POST",
        body: { messaging_product: "whatsapp", pin: input.pin },
      });
      info = await readPhone(input.phoneNumberId, token);
    }
    const connection = await db.$transaction(async (tx) => {
      await lockTenant(tx, tenantId);
      const taken = await tx.whatsAppConnection.findUnique({
        where: { phoneNumberId: input.phoneNumberId },
      });
      if (taken && taken.tenantId !== tenantId)
        throw new SetupError(
          "This number is already connected to another workspace. Disconnect it there first.",
        );
      // Reconnecting keeps the same record, so earlier conversations stay replyable.
      const previous =
        taken ??
        (await tx.whatsAppConnection.findFirst({
          where: {
            tenantId,
            phoneNumberId: null,
            previousPhoneNumberId: input.phoneNumberId,
          },
          orderBy: { updatedAt: "desc" },
        }));
      if (!taken) await assertCapacity(tx, tenantId, "numbers");
      const id = previous?.id ?? crypto.randomUUID();
      const data = {
        label: input.label,
        mode: input.managedByPlatform ? "PLATFORM" : "OWN",
        phoneNumberId: input.phoneNumberId,
        previousPhoneNumberId: input.phoneNumberId,
        wabaId: input.wabaId,
        displayPhone: info.display_phone_number,
        verifiedName: info.verified_name ?? null,
        quality: info.quality_rating ?? null,
        tokenCipher: input.managedByPlatform
          ? null
          : encryptSecret(token, purpose(id, "token")),
        appSecretCipher: input.managedByPlatform
          ? null
          : encryptSecret(input.appSecret!, purpose(id, "appSecret")),
        status: "WEBHOOK_PENDING",
        lastError: null,
      };
      return tx.whatsAppConnection.upsert({
        where: { id },
        create: {
          ...data,
          id,
          tenantId,
          verifyTokenCipher: encryptSecret(
            randomSecret(),
            purpose(id, "verifyToken"),
          ),
        },
        update: data,
      });
    });
    return configureWebhook(db, connection, token);
  } catch (error) {
    if (error instanceof ProviderError)
      throw new SetupError(
        input.managedByPlatform && error.options.code === 200
          ? "Meta did not let your app use this WhatsApp account. If the account belongs to the client's business, Meta must first approve your app (App Review, Advanced access). Until then choose the client's Meta app."
          : error.message,
      );
    throw error;
  }
}
export async function recheckConnection(
  db: PrismaClient,
  tenantId: string,
  id: string,
) {
  const connection = await db.whatsAppConnection.findFirst({
    where: { id, tenantId, phoneNumberId: { not: null } },
  });
  if (!connection) throw new SetupError("Connected number not found.");
  const token =
    connection.mode === "PLATFORM"
      ? (await readIntegration(db, "meta"))?.systemToken
      : connectionSecret.token(connection);
  try {
    if (!token) throw new SetupError("The platform's Meta app is not saved.");
    const info = await readPhone(connection.phoneNumberId!, token);
    await db.whatsAppConnection.update({
      where: { id },
      data: {
        displayPhone: info.display_phone_number,
        verifiedName: info.verified_name ?? null,
        quality: info.quality_rating ?? null,
      },
    });
    return configureWebhook(db, connection, token);
  } catch (error) {
    return db.whatsAppConnection.update({
      where: { id },
      data: { status: "ERROR", lastError: reason(error) },
    });
  }
}
export async function disconnectNumber(
  tx: Prisma.TransactionClient,
  tenantId: string,
  id: string,
) {
  const changed = await tx.whatsAppConnection.updateMany({
    where: { id, tenantId, phoneNumberId: { not: null } },
    data: {
      phoneNumberId: null,
      tokenCipher: null,
      appSecretCipher: null,
      status: "DISCONNECTED",
      lastError: null,
    },
  });
  if (!changed.count) throw new SetupError("Connected number not found.");
}
