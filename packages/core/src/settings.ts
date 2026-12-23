import type { Prisma, PrismaClient } from "@portalflow/database";
import { z } from "zod";
import { decryptSecret, encryptSecret } from "./secrets";
type Db = PrismaClient | Prisma.TransactionClient;
/** Every value a super admin saves in the panel. Secrets are one encrypted JSON document. */
const definitions = {
  razorpay: {
    config: z.object({ keyId: z.string() }),
    secrets: z.object({ keySecret: z.string(), webhookSecret: z.string() }),
  },
  meta: {
    config: z.object({ appId: z.string() }),
    secrets: z.object({
      appSecret: z.string(),
      verifyToken: z.string(),
      systemToken: z.string(),
    }),
  },
  business: {
    config: z.object({
      legalName: z.string(),
      gstin: z.string(),
      address: z.string(),
      taxPercent: z.number(),
    }),
    secrets: z.object({}),
  },
};
type Definitions = typeof definitions;
export type IntegrationId = keyof Definitions;
export type IntegrationValue<K extends IntegrationId> = z.infer<
  Definitions[K]["config"]
> &
  z.infer<Definitions[K]["secrets"]>;
export async function readIntegration<K extends IntegrationId>(
  db: Db,
  id: K,
): Promise<IntegrationValue<K> | null> {
  const row = await db.integrationSetting.findUnique({ where: { id } });
  if (!row) return null;
  const config = definitions[id].config.parse(row.config);
  const secrets = row.secretCipher
    ? definitions[id].secrets.parse(
        JSON.parse(decryptSecret(row.secretCipher, `integration:${id}`)),
      )
    : {};
  return { ...config, ...secrets } as IntegrationValue<K>;
}
export async function writeIntegration<K extends IntegrationId>(
  db: Db,
  id: K,
  config: z.infer<Definitions[K]["config"]>,
  secrets: z.infer<Definitions[K]["secrets"]>,
  state: { status: string; lastError?: string | null } = { status: "SAVED" },
) {
  const data = {
    config: definitions[id].config.parse(config) as Prisma.InputJsonObject,
    secretCipher: encryptSecret(
      JSON.stringify(definitions[id].secrets.parse(secrets)),
      `integration:${id}`,
    ),
    status: state.status,
    lastError: state.lastError ?? null,
  };
  await db.integrationSetting.upsert({
    where: { id },
    create: { id, ...data },
    update: { ...data, revision: { increment: 1 } },
  });
}
export async function businessProfile(db: Db) {
  return (
    (await readIntegration(db, "business")) ?? {
      legalName: "",
      gstin: "",
      address: "",
      taxPercent: 0,
    }
  );
}
