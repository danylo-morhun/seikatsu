CREATE TYPE "public"."seiryu_assignee" AS ENUM('me', 'claude');--> statement-breakpoint
ALTER TABLE "seiryu_cards" ADD COLUMN "assignee" "seiryu_assignee" DEFAULT 'me' NOT NULL;