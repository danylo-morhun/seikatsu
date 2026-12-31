import { date, index, integer, numeric, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { accounts, workspaces } from "./kuroji";

// Accounts behind a PIN. They live apart from `accounts`, so no balance, chart, search, export
// or MCP tool can reach them by accident.

export const kurojiLocks = pgTable("kuroji_locks", {
	workspaceId: uuid("workspace_id")
		.primaryKey()
		.references(() => workspaces.id, { onDelete: "cascade" }),
	pinHash: text("pin_hash").notNull(),
	/** Wrong PINs since the last right one. */
	failures: integer("failures").notNull().default(0),
	blockedUntil: timestamp("blocked_until", { withTimezone: true }),
	createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const kurojiLockedAccounts = pgTable(
	"kuroji_locked_accounts",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		workspaceId: uuid("workspace_id")
			.notNull()
			.references(() => workspaces.id, { onDelete: "cascade" }),
		name: text("name").notNull(),
		/** A credit (bank card, loan) or a debt to a person. */
		kind: text("kind", { enum: ["credit", "debt"] })
			.notNull()
			.default("credit"),
		currency: text("currency").notNull(),
		balance: numeric("balance", { precision: 19, scale: 4 }).notNull().default("0"),
		/** The bank whose pushes for a card with no account (kuroji_push_cards) belong here. */
		pushBank: text("push_bank"),
		/** Day of the month a payment is due, and how much. */
		dueDay: integer("due_day"),
		dueAmount: numeric("due_amount", { precision: 19, scale: 4 }),
		/** Category whose transactions pay this debt off, counted when added after `linkedAt`. */
		linkedAccountId: uuid("linked_account_id").references(() => accounts.id, {
			onDelete: "set null",
		}),
		linkedAt: timestamp("linked_at", { withTimezone: true }),
		createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
	},
	(t) => [index("kuroji_locked_accounts_workspace_idx").on(t.workspaceId)],
);

/** What moved a locked account's balance: money in is positive. */
export const kurojiLockedEntries = pgTable(
	"kuroji_locked_entries",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		accountId: uuid("account_id")
			.notNull()
			.references(() => kurojiLockedAccounts.id, { onDelete: "cascade" }),
		date: date("date", { mode: "string" }).notNull(),
		amount: numeric("amount", { precision: 19, scale: 4 }).notNull(),
		description: text("description").notNull().default(""),
		createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
	},
	(t) => [index("kuroji_locked_entries_account_idx").on(t.accountId, t.date)],
);
