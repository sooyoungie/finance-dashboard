-- AlterTable
ALTER TABLE "users" ADD COLUMN     "onboarding_state" JSONB,
ADD COLUMN     "onboarding_updated_at" TIMESTAMP(3);
