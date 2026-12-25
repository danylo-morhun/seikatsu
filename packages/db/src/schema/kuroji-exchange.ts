import { numeric, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { accounts, workspaces } from "./kuroji";

/** A Binance account read with a read-only API key, one per workspace. The key is sealed (web lib/seal.ts). */
export const kurojiBinance = pgTable("kuroji_binance", {
	workspaceId: uuid("workspace_id")
		.primaryKey()
		.references(() => workspaces.id, { onDelete: "cascade" }),
	/** The account its USDT is kept in. */
	accountId: uuid("account_id")
		.notNull()
		.references(() => accounts.id, { onDelete: "cascade" }),
	apiKey: text("api_key").notNull(),
	apiSecret: text("api_secret").notNull(),
	/** What happened before this stays as the user recorded it. */
	since: timestamp("since", { withTimezone: true }).notNull().defaultNow(),
	/** USDT at the last sync, as Binance reports it. */
	balance: numeric("balance", { precision: 19, scale: 8 }),
	lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
	lastError: text("last_error"),
	createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
