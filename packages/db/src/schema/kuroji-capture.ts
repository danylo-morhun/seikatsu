import {
	boolean,
	index,
	numeric,
	pgEnum,
	pgTable,
	text,
	timestamp,
	unique,
	uuid,
} from "drizzle-orm/pg-core";
import { accounts, transactions, workspaces } from "./kuroji";

/** The key an iPhone Shortcut sends with each Apple Pay payment. Shown once, stored hashed. */
export const kurojiCaptureKeys = pgTable("kuroji_capture_keys", {
	workspaceId: uuid("workspace_id")
		.primaryKey()
		.references(() => workspaces.id, { onDelete: "cascade" }),
	keyHash: text("key_hash").notNull().unique(),
	createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
	lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
});

// pending   → waiting in the inbox for the user to add it
// added     → the user saved it as a transaction (`transactionId`)
// matched   → a bank import booked it first (`transactionId` is the imported one)
// dismissed → the user threw it away
export const kurojiCaptureStateEnum = pgEnum("kuroji_capture_state", [
	"pending",
	"added",
	"matched",
	"dismissed",
]);

/** One payment as the Wallet or the bank's push reported it, before it is a transaction. */
export const kurojiCaptures = pgTable(
	"kuroji_captures",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		workspaceId: uuid("workspace_id")
			.notNull()
			.references(() => workspaces.id, { onDelete: "cascade" }),
		amount: numeric("amount", { precision: 19, scale: 4 }).notNull(),
		currency: text("currency").notNull(),
		merchant: text("merchant").notNull(),
		card: text("card"),
		/** Money in (only a bank's push reports it). */
		isInflow: boolean("is_inflow").notNull().default(false),
		// From the bank's push: the account, and exactly what left or reached it. Null while
		// only the Wallet has reported the payment.
		accountId: uuid("account_id").references(() => accounts.id, { onDelete: "set null" }),
		cardAmount: numeric("card_amount", { precision: 19, scale: 4 }),
		cardCurrency: text("card_currency"),
		paidAt: timestamp("paid_at", { withTimezone: true }).notNull().defaultNow(),
		state: kurojiCaptureStateEnum("state").notNull().default("pending"),
		transactionId: uuid("transaction_id").references(() => transactions.id, {
			onDelete: "set null",
		}),
		createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
	},
	(t) => [index("kuroji_captures_workspace_state_idx").on(t.workspaceId, t.state)],
);

/**
 * A bank card whose push notifications arrive here. The push doesn't name the card, so it is
 * told by its balance: the last one plus the payment gives the new one.
 * `accountId` null = a card with no account: only its balance is followed.
 */
export const kurojiPushCards = pgTable(
	"kuroji_push_cards",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		workspaceId: uuid("workspace_id")
			.notNull()
			.references(() => workspaces.id, { onDelete: "cascade" }),
		bank: text("bank").notNull(),
		accountId: uuid("account_id").references(() => accounts.id, { onDelete: "cascade" }),
		/** The balance in the last push; null until the first one. */
		balance: numeric("balance", { precision: 19, scale: 4 }),
		lastPushAt: timestamp("last_push_at", { withTimezone: true }),
		createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
	},
	(t) => [
		unique("kuroji_push_cards_account_key")
			.on(t.workspaceId, t.bank, t.accountId)
			.nullsNotDistinct(),
	],
);

export type KurojiCapture = typeof kurojiCaptures.$inferSelect;
