-- AlterTable
ALTER TABLE "Chat" ADD COLUMN     "revision" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Message" ADD COLUMN     "generatedPrompt" BOOLEAN;
