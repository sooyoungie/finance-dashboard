-- AlterTable
ALTER TABLE "users" ADD COLUMN     "avatar_bytes" BYTEA,
ADD COLUMN     "avatar_mime_type" TEXT,
ADD COLUMN     "avatar_updated_at" TIMESTAMP(3);
