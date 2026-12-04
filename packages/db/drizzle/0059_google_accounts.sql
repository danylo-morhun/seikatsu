-- Several Google accounts per workspace: an account gets its own id, a calendar belongs to an
-- account, and the account already connected becomes the one seikatsu writes its rows to.
ALTER TABLE "google_calendars" DROP CONSTRAINT "google_calendars_workspace_id_google_accounts_workspace_id_fk";--> statement-breakpoint
ALTER TABLE "google_mirror" DROP CONSTRAINT "google_mirror_workspace_id_google_accounts_workspace_id_fk";--> statement-breakpoint
DROP INDEX "google_calendars_workspace_google_idx";--> statement-breakpoint
ALTER TABLE "google_accounts" DROP CONSTRAINT "google_accounts_pkey";--> statement-breakpoint
ALTER TABLE "google_accounts" ADD COLUMN "id" uuid DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
ALTER TABLE "google_accounts" ADD PRIMARY KEY ("id");--> statement-breakpoint
ALTER TABLE "google_accounts" ADD COLUMN "mirror" boolean DEFAULT false NOT NULL;--> statement-breakpoint
UPDATE "google_accounts" SET "mirror" = true;--> statement-breakpoint
ALTER TABLE "google_calendars" ADD COLUMN "account_id" uuid;--> statement-breakpoint
UPDATE "google_calendars" c SET "account_id" = a."id" FROM "google_accounts" a WHERE a."workspace_id" = c."workspace_id";--> statement-breakpoint
DELETE FROM "google_calendars" WHERE "account_id" IS NULL;--> statement-breakpoint
ALTER TABLE "google_calendars" ALTER COLUMN "account_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "google_calendars" ADD CONSTRAINT "google_calendars_account_id_google_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."google_accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "google_calendars" ADD CONSTRAINT "google_calendars_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "google_mirror" ADD CONSTRAINT "google_mirror_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "google_accounts_workspace_email_idx" ON "google_accounts" USING btree ("workspace_id","email");--> statement-breakpoint
CREATE UNIQUE INDEX "google_calendars_account_google_idx" ON "google_calendars" USING btree ("account_id","google_id");--> statement-breakpoint
CREATE INDEX "google_calendars_workspace_idx" ON "google_calendars" USING btree ("workspace_id");
