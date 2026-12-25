CREATE TABLE "kuroji_push_cards" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"bank" text NOT NULL,
	"account_id" uuid,
	"balance" numeric(19, 4),
	"last_push_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "kuroji_push_cards_account_key" UNIQUE NULLS NOT DISTINCT("workspace_id","bank","account_id")
);
--> statement-breakpoint
ALTER TABLE "kuroji_captures" ADD COLUMN "is_inflow" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "kuroji_captures" ADD COLUMN "account_id" uuid;--> statement-breakpoint
ALTER TABLE "kuroji_captures" ADD COLUMN "card_amount" numeric(19, 4);--> statement-breakpoint
ALTER TABLE "kuroji_captures" ADD COLUMN "card_currency" text;--> statement-breakpoint
ALTER TABLE "kuroji_push_cards" ADD CONSTRAINT "kuroji_push_cards_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kuroji_push_cards" ADD CONSTRAINT "kuroji_push_cards_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kuroji_captures" ADD CONSTRAINT "kuroji_captures_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE set null ON UPDATE no action;