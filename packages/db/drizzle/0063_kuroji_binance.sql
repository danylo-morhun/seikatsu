CREATE TABLE "kuroji_binance" (
	"workspace_id" uuid PRIMARY KEY NOT NULL,
	"account_id" uuid NOT NULL,
	"api_key" text NOT NULL,
	"api_secret" text NOT NULL,
	"since" timestamp with time zone DEFAULT now() NOT NULL,
	"balance" numeric(19, 8),
	"last_synced_at" timestamp with time zone,
	"last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "kuroji_binance" ADD CONSTRAINT "kuroji_binance_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kuroji_binance" ADD CONSTRAINT "kuroji_binance_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;