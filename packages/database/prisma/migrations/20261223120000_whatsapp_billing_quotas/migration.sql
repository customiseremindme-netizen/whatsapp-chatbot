-- AlterTable
ALTER TABLE "Tenant" ADD COLUMN     "messageCredits" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "EmailOutbox" ADD COLUMN     "dedupeKey" TEXT;

-- AlterTable
ALTER TABLE "Conversation" ADD COLUMN     "connectionId" UUID;

-- AlterTable
ALTER TABLE "Message" ADD COLUMN     "claimedAt" TIMESTAMP(3),
ADD COLUMN     "connectionId" UUID,
ADD COLUMN     "nextAttemptAt" TIMESTAMP(3),
ADD COLUMN     "quotaPeriod" TEXT,
ADD COLUMN     "quotaSource" TEXT;

-- AlterTable
ALTER TABLE "InboundEvent" ADD COLUMN     "attempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "connectionId" UUID,
ADD COLUMN     "contactName" TEXT,
ADD COLUMN     "kind" TEXT NOT NULL DEFAULT 'TEXT';

-- AlterTable
ALTER TABLE "SubscriptionPlan" ADD COLUMN     "description" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "isDefault" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "monthlyMessages" INTEGER NOT NULL DEFAULT 1000;

-- AlterTable
ALTER TABLE "TenantSubscription" ADD COLUMN     "cancelAtPeriodEnd" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "checkoutId" UUID,
ADD COLUMN     "interval" TEXT,
ADD COLUMN     "monthlyMessages" INTEGER NOT NULL DEFAULT 1000;

-- CreateTable
CREATE TABLE "WhatsAppConnection" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "label" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "phoneNumberId" TEXT,
    "previousPhoneNumberId" TEXT,
    "wabaId" TEXT NOT NULL,
    "displayPhone" TEXT NOT NULL,
    "verifiedName" TEXT,
    "quality" TEXT,
    "tokenCipher" TEXT,
    "appSecretCipher" TEXT,
    "verifyTokenCipher" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "lastError" TEXT,
    "webhookVerifiedAt" TIMESTAMP(3),
    "lastWebhookAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WhatsAppConnection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MessageUsage" (
    "tenantId" UUID NOT NULL,
    "connectionId" UUID NOT NULL,
    "period" TEXT NOT NULL,
    "sent" INTEGER NOT NULL DEFAULT 0,
    "fromCredits" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MessageUsage_pkey" PRIMARY KEY ("tenantId","period","connectionId")
);

-- CreateTable
CREATE TABLE "MessagePack" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "messages" INTEGER NOT NULL,
    "pricePaise" INTEGER NOT NULL,
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MessagePack_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProviderPlan" (
    "id" UUID NOT NULL,
    "account" TEXT NOT NULL,
    "planId" UUID NOT NULL,
    "interval" TEXT NOT NULL,
    "amountPaise" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "providerPlanId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProviderPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BillingCheckout" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "planId" UUID,
    "packId" UUID,
    "interval" TEXT,
    "description" TEXT NOT NULL,
    "basePaise" INTEGER NOT NULL,
    "taxPaise" INTEGER NOT NULL,
    "totalPaise" INTEGER NOT NULL,
    "snapshot" JSONB NOT NULL,
    "providerRef" TEXT,
    "url" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "currentEnd" TIMESTAMP(3),
    "cancelState" TEXT,
    "lastEventAt" TIMESTAMP(3),
    "lastCheckedAt" TIMESTAMP(3),
    "lastError" TEXT,
    "createdBy" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BillingCheckout_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Payment" (
    "id" UUID NOT NULL,
    "receiptNumber" SERIAL NOT NULL,
    "tenantId" UUID NOT NULL,
    "checkoutId" UUID,
    "provider" TEXT NOT NULL,
    "providerPaymentId" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "basePaise" INTEGER NOT NULL,
    "taxPaise" INTEGER NOT NULL,
    "totalPaise" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "status" TEXT NOT NULL,
    "reference" TEXT,
    "recordedBy" UUID,
    "paidAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IntegrationSetting" (
    "id" TEXT NOT NULL,
    "config" JSONB NOT NULL DEFAULT '{}',
    "secretCipher" TEXT,
    "status" TEXT NOT NULL DEFAULT 'SAVED',
    "lastError" TEXT,
    "lastWebhookAt" TIMESTAMP(3),
    "revision" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IntegrationSetting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WebhookReceipt" (
    "id" UUID NOT NULL,
    "provider" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "outcome" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WebhookReceipt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "WhatsAppConnection_phoneNumberId_key" ON "WhatsAppConnection"("phoneNumberId");

-- CreateIndex
CREATE INDEX "WhatsAppConnection_tenantId_createdAt_idx" ON "WhatsAppConnection"("tenantId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "WhatsAppConnection_id_tenantId_key" ON "WhatsAppConnection"("id", "tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "ProviderPlan_account_planId_interval_amountPaise_name_key" ON "ProviderPlan"("account", "planId", "interval", "amountPaise", "name");

-- CreateIndex
CREATE UNIQUE INDEX "BillingCheckout_providerRef_key" ON "BillingCheckout"("providerRef");

-- CreateIndex
CREATE INDEX "BillingCheckout_tenantId_createdAt_idx" ON "BillingCheckout"("tenantId", "createdAt");

-- CreateIndex
CREATE INDEX "BillingCheckout_status_lastCheckedAt_idx" ON "BillingCheckout"("status", "lastCheckedAt");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_receiptNumber_key" ON "Payment"("receiptNumber");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_providerPaymentId_key" ON "Payment"("providerPaymentId");

-- CreateIndex
CREATE INDEX "Payment_tenantId_paidAt_idx" ON "Payment"("tenantId", "paidAt");

-- CreateIndex
CREATE INDEX "Payment_paidAt_idx" ON "Payment"("paidAt");

-- CreateIndex
CREATE INDEX "WebhookReceipt_createdAt_idx" ON "WebhookReceipt"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "WebhookReceipt_provider_externalId_key" ON "WebhookReceipt"("provider", "externalId");

-- CreateIndex
CREATE UNIQUE INDEX "EmailOutbox_dedupeKey_key" ON "EmailOutbox"("dedupeKey");

-- AddForeignKey
ALTER TABLE "Conversation" ADD CONSTRAINT "Conversation_connectionId_tenantId_fkey" FOREIGN KEY ("connectionId", "tenantId") REFERENCES "WhatsAppConnection"("id", "tenantId") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "InboundEvent" ADD CONSTRAINT "InboundEvent_connectionId_tenantId_fkey" FOREIGN KEY ("connectionId", "tenantId") REFERENCES "WhatsAppConnection"("id", "tenantId") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "WhatsAppConnection" ADD CONSTRAINT "WhatsAppConnection_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MessageUsage" ADD CONSTRAINT "MessageUsage_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MessageUsage" ADD CONSTRAINT "MessageUsage_connectionId_tenantId_fkey" FOREIGN KEY ("connectionId", "tenantId") REFERENCES "WhatsAppConnection"("id", "tenantId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProviderPlan" ADD CONSTRAINT "ProviderPlan_planId_fkey" FOREIGN KEY ("planId") REFERENCES "SubscriptionPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BillingCheckout" ADD CONSTRAINT "BillingCheckout_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BillingCheckout" ADD CONSTRAINT "BillingCheckout_planId_fkey" FOREIGN KEY ("planId") REFERENCES "SubscriptionPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BillingCheckout" ADD CONSTRAINT "BillingCheckout_packId_fkey" FOREIGN KEY ("packId") REFERENCES "MessagePack"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_checkoutId_fkey" FOREIGN KEY ("checkoutId") REFERENCES "BillingCheckout"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- At most one free/default plan. Prisma cannot express partial unique indexes.
CREATE UNIQUE INDEX "SubscriptionPlan_single_default" ON "SubscriptionPlan" ("isDefault") WHERE "isDefault";
ALTER TABLE "Tenant" ADD CONSTRAINT "Tenant_messageCredits_nonnegative" CHECK ("messageCredits" >= 0);
