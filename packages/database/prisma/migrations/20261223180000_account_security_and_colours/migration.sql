-- Two-step sign-in
ALTER TABLE "User" ADD COLUMN     "recoveryCodes" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "twoStepEnabledAt" TIMESTAMP(3),
ADD COLUMN     "twoStepSecret" TEXT,
ADD COLUMN     "twoStepUsedStep" INTEGER;

-- Recognisable devices, and room for two open tabs to renew a session at the same moment
ALTER TABLE "Session" ADD COLUMN     "device" TEXT,
ADD COLUMN     "rotatedAt" TIMESTAMP(3);

-- New colours. A colour that the owner already chose stays as it is.
ALTER TABLE "PlatformConfiguration" ADD COLUMN     "accentColor" TEXT NOT NULL DEFAULT '#ACDA21',
ALTER COLUMN "primaryColor" SET DEFAULT '#293E95';
UPDATE "PlatformConfiguration" SET "primaryColor" = '#293E95' WHERE upper("primaryColor") = '#2563EB';
