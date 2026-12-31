ALTER TABLE "accounts" ADD COLUMN "tax_rate" numeric(5, 2);--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "pays_tax" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "workspaces" ADD COLUMN "monthly_contributions" numeric(19, 4);--> statement-breakpoint
ALTER TABLE "kuroji_locked_accounts" ADD COLUMN "kind" text DEFAULT 'credit' NOT NULL;--> statement-breakpoint
ALTER TABLE "kuroji_locked_accounts" ADD COLUMN "linked_account_id" uuid;--> statement-breakpoint
ALTER TABLE "kuroji_locked_accounts" ADD COLUMN "linked_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "kuroji_locked_accounts" ADD CONSTRAINT "kuroji_locked_accounts_linked_account_id_accounts_id_fk" FOREIGN KEY ("linked_account_id") REFERENCES "public"."accounts"("id") ON DELETE set null ON UPDATE no action;