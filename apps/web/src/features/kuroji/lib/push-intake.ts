// A bank's push notification, from the iPhone Shortcut, on its way to the ledger.
// No auth here: the route checks the key.

import {
	accounts,
	and,
	asc,
	bankRules,
	db,
	desc,
	eq,
	gte,
	inArray,
	isNotNull,
	isNull,
	kurojiCaptures,
	kurojiPushCards,
	lt,
	notificationPrefs,
	notLike,
	sql,
	transactionEntries,
	transactions,
} from "@seikatsu/db";
import { dayIn, isValidZone } from "@/lib/timezone";
import { type BankPush, PUSH_BANKS, type PushBank, parseBankPush } from "./bank-push";
import { CAPTURE_EXTERNAL_PREFIX } from "./capture-intake";
import { getExchangeRate } from "./exchange-rates";
import { matchRule } from "./import-core";
import { followLockedPush } from "./locked";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Card = typeof kurojiPushCards.$inferSelect;

/** Description of a move between own cards at one bank. */
const OWN_CARD = "CC";

// The Wallet and the bank report one payment within moments of each other.
const SAME_PAYMENT_MS = 15 * 60 * 1000;
// Rounding of a converted amount against the balance.
const CENT = 0.021;

const near = (a: number, b: number) => Math.abs(a - b) < CENT;

/**
 * Which card a push is about, from its balance. `duplicate` = this very push came before.
 * When no card's balance leads to the new one (the first push, or one was missed), a balance
 * below zero is the card with no account.
 */
export function pickCard(
	cards: { accountId: string | null; balance: number | null }[],
	push: Pick<BankPush, "cardAmount" | "isInflow" | "balance">,
): { index: number; duplicate: boolean } | null {
	const delta =
		push.cardAmount === null ? null : push.isInflow ? push.cardAmount : -push.cardAmount;
	if (delta !== null) {
		const next = cards.findIndex(
			(c) => c.balance !== null && near(c.balance + delta, push.balance),
		);
		if (next !== -1) return { index: next, duplicate: false };
	}
	const same = cards.findIndex((c) => c.balance !== null && near(c.balance, push.balance));
	if (same !== -1) return { index: same, duplicate: true };
	const fallback = cards.findIndex((c) => (push.balance < 0 ? !c.accountId : !!c.accountId));
	return fallback === -1 ? null : { index: fallback, duplicate: false };
}

/** Where this payee's money went last time, else the first import rule that matches it. */
async function knownCategory(tx: Tx, workspaceId: string, payee: string): Promise<string | null> {
	const last = (by: ReturnType<typeof sql>) =>
		tx
			.select({ accountId: accounts.id })
			.from(transactions)
			.innerJoin(transactionEntries, eq(transactionEntries.transactionId, transactions.id))
			.innerJoin(accounts, eq(accounts.id, transactionEntries.accountId))
			.leftJoin(kurojiCaptures, eq(kurojiCaptures.transactionId, transactions.id))
			.where(
				and(
					eq(transactions.workspaceId, workspaceId),
					eq(accounts.type, "EXPENSE"),
					isNull(accounts.archivedAt),
					notLike(accounts.name, "Uncategorized%"),
					by,
				),
			)
			.orderBy(desc(transactions.date), desc(transactions.createdAt))
			.limit(1);
	const name = payee.toLowerCase();
	const [hit] = await last(
		sql`(lower(${transactions.description}) = ${name} or lower(${kurojiCaptures.merchant}) = ${name})`,
	);
	if (hit) return hit.accountId;

	const rules = await tx
		.select({ matchText: bankRules.matchText, accountId: bankRules.accountId })
		.from(bankRules)
		.innerJoin(accounts, eq(accounts.id, bankRules.accountId))
		.where(
			and(
				eq(bankRules.workspaceId, workspaceId),
				eq(accounts.type, "EXPENSE"),
				isNull(accounts.archivedAt),
			),
		)
		.orderBy(asc(bankRules.priority), asc(bankRules.createdAt));
	return matchRule(payee, rules);
}

async function timeZoneOf(workspaceId: string): Promise<string> {
	const [prefs] = await db
		.select({ timeZone: notificationPrefs.timeZone })
		.from(notificationPrefs)
		.where(eq(notificationPrefs.workspaceId, workspaceId))
		.limit(1);
	return isValidZone(prefs?.timeZone) ? prefs.timeZone : "UTC";
}

type CaptureRow = typeof kurojiCaptures.$inferSelect;

/**
 * The Wallet may have reported this payment a moment ago. Then the bank's figures go onto that
 * one, and if it is already saved, its estimate becomes the amount the card was charged.
 */
async function joinWalletCapture(
	tx: Tx,
	workspaceId: string,
	accountId: string,
	push: BankPush,
	now: Date,
): Promise<CaptureRow | null> {
	if (push.isInflow) return null;
	const [twin] = await tx
		.select()
		.from(kurojiCaptures)
		.where(
			and(
				eq(kurojiCaptures.workspaceId, workspaceId),
				inArray(kurojiCaptures.state, ["pending", "added"]),
				eq(kurojiCaptures.amount, push.amount.toFixed(4)),
				eq(kurojiCaptures.currency, push.currency),
				isNull(kurojiCaptures.accountId),
				gte(kurojiCaptures.paidAt, new Date(now.getTime() - SAME_PAYMENT_MS)),
			),
		)
		.orderBy(asc(kurojiCaptures.paidAt))
		.limit(1);
	if (!twin) return null;
	const [joined] = await tx
		.update(kurojiCaptures)
		.set({
			accountId,
			cardAmount: push.cardAmount?.toFixed(4) ?? null,
			cardCurrency: push.cardCurrency,
		})
		.where(eq(kurojiCaptures.id, twin.id))
		.returning();
	if (twin.transactionId && push.cardAmount !== null && push.cardCurrency !== push.currency) {
		// The other leg and both base amounts stay, so the entries still sum to zero.
		await tx
			.update(transactionEntries)
			.set({ amount: (-push.cardAmount).toFixed(4) })
			.where(
				and(
					eq(transactionEntries.transactionId, twin.transactionId),
					eq(transactionEntries.accountId, accountId),
					eq(transactionEntries.currency, push.cardCurrency),
					lt(transactionEntries.amount, "0"),
				),
			);
	}
	return joined;
}

/** Saves a waiting payment into its category with the bank's own figures. */
async function bookCapture(
	ws: { id: string; baseCurrency: string },
	capture: CaptureRow,
	accountId: string,
	push: BankPush & { cardAmount: number },
	categoryId: string,
): Promise<boolean> {
	const [category] = await db
		.select({ currency: accounts.currency })
		.from(accounts)
		.where(and(eq(accounts.id, categoryId), eq(accounts.workspaceId, ws.id)))
		.limit(1);
	if (!category) return false;
	const date = dayIn(await timeZoneOf(ws.id), capture.paidAt);
	// What was paid in `currency`: a figure the bank gave, else the day's rate.
	const paidIn = async (currency: string) => {
		if (currency === push.currency) return push.amount;
		if (currency === push.cardCurrency) return push.cardAmount;
		return push.amount * (await getExchangeRate(push.currency, currency, date));
	};
	const [spent, base] = await Promise.all([paidIn(category.currency), paidIn(ws.baseCurrency)]);

	return db.transaction(async (tx) => {
		const [taken] = await tx
			.update(kurojiCaptures)
			.set({ state: "added" })
			.where(and(eq(kurojiCaptures.id, capture.id), eq(kurojiCaptures.state, "pending")))
			.returning({ id: kurojiCaptures.id });
		if (!taken) return false;
		const [txn] = await tx
			.insert(transactions)
			.values({
				workspaceId: ws.id,
				date,
				description: capture.merchant,
				externalId: `${CAPTURE_EXTERNAL_PREFIX}${capture.id}`,
			})
			.returning({ id: transactions.id });
		await tx
			.update(kurojiCaptures)
			.set({ transactionId: txn.id })
			.where(eq(kurojiCaptures.id, capture.id));
		await tx.insert(transactionEntries).values([
			{
				transactionId: txn.id,
				accountId,
				amount: (-push.cardAmount).toFixed(4),
				currency: push.cardCurrency,
				baseAmount: (-base).toFixed(4),
			},
			{
				transactionId: txn.id,
				accountId: categoryId,
				amount: spent.toFixed(4),
				currency: category.currency,
				baseAmount: base.toFixed(4),
			},
		]);
		return true;
	});
}

export type PushResult =
	| { status: "unread" | "off" | "duplicate" | "ignored" }
	/** `booked` went straight into its category; `waiting` is in the inbox. */
	| { status: "booked" | "waiting"; capture: CaptureRow };

export async function recordPush(
	ws: { id: string; baseCurrency: string },
	bank: PushBank,
	text: string,
	now = new Date(),
): Promise<PushResult> {
	const push = parseBankPush(text);
	if (!push) return { status: "unread" };

	const day = dayIn(await timeZoneOf(ws.id), now);
	const step = await db.transaction(async (tx) => {
		// Two pushes of one transfer arrive together: the lock takes them one at a time.
		const cards: Card[] = await tx
			.select()
			.from(kurojiPushCards)
			.where(and(eq(kurojiPushCards.workspaceId, ws.id), eq(kurojiPushCards.bank, bank)))
			.orderBy(asc(kurojiPushCards.createdAt))
			.for("update");
		if (!cards.some((c) => c.accountId)) return { status: "off" as const };

		const seen = { balance: push.balance.toFixed(4), lastPushAt: now };
		const pick = pickCard(
			cards.map((c) => ({
				accountId: c.accountId,
				balance: c.balance === null ? null : Number(c.balance),
			})),
			push,
		);
		if (!pick) {
			// The first push of a card with no account: from now on its balance tells it.
			await tx.insert(kurojiPushCards).values({ workspaceId: ws.id, bank, ...seen });
			await followLockedPush(tx, ws.id, bank, push, day);
			return { status: "ignored" as const };
		}
		if (pick.duplicate) return { status: "duplicate" as const };
		const card = cards[pick.index];
		await tx.update(kurojiPushCards).set(seen).where(eq(kurojiPushCards.id, card.id));
		const accountId = card.accountId;
		if (!accountId) {
			await followLockedPush(tx, ws.id, bank, push, day);
			return { status: "ignored" as const };
		}

		let capture = await joinWalletCapture(tx, ws.id, accountId, push, now);
		if (!capture) {
			const bankName = PUSH_BANKS.find((b) => b.id === bank)?.name ?? bank;
			[capture] = await tx
				.insert(kurojiCaptures)
				.values({
					workspaceId: ws.id,
					amount: push.amount.toFixed(4),
					currency: push.currency,
					merchant: (push.ownTransfer ? OWN_CARD : push.description) || bankName,
					isInflow: push.isInflow,
					accountId,
					cardAmount: push.cardAmount?.toFixed(4) ?? null,
					cardCurrency: push.cardCurrency,
					paidAt: now,
				})
				.returning();
		}
		if (capture.state !== "pending") return { status: "booked" as const, capture };
		const [account] = await tx
			.select({ currency: accounts.currency })
			.from(accounts)
			.where(eq(accounts.id, accountId))
			.limit(1);
		const categoryId =
			push.isInflow || account?.currency !== push.cardCurrency
				? null
				: await knownCategory(tx, ws.id, capture.merchant);
		return { status: "waiting" as const, capture, accountId, categoryId };
	});

	if (step.status !== "waiting") return step;
	const { capture, accountId, categoryId } = step;
	const { cardAmount } = push;
	if (categoryId && cardAmount !== null) {
		// No rate for the day, say: the payment stays in the inbox instead of being lost.
		const booked = await bookCapture(
			ws,
			capture,
			accountId,
			{ ...push, cardAmount },
			categoryId,
		).catch(() => false);
		if (booked) return { status: "booked", capture };
	}
	return { status: "waiting", capture };
}

/** The bank's push came before the Wallet's report of the same payment: that one, marked. */
export async function joinPushCapture(
	workspaceId: string,
	payment: { amount: number; currency: string; card: string | null },
	now = new Date(),
): Promise<string | null> {
	const [twin] = await db
		.select({ id: kurojiCaptures.id })
		.from(kurojiCaptures)
		.where(
			and(
				eq(kurojiCaptures.workspaceId, workspaceId),
				eq(kurojiCaptures.amount, payment.amount.toFixed(4)),
				eq(kurojiCaptures.currency, payment.currency),
				eq(kurojiCaptures.isInflow, false),
				isNotNull(kurojiCaptures.accountId),
				isNull(kurojiCaptures.card),
				gte(kurojiCaptures.paidAt, new Date(now.getTime() - SAME_PAYMENT_MS)),
			),
		)
		.orderBy(asc(kurojiCaptures.paidAt))
		.limit(1);
	if (!twin) return null;
	await db
		.update(kurojiCaptures)
		.set({ card: payment.card ?? "Apple Pay" })
		.where(eq(kurojiCaptures.id, twin.id));
	return twin.id;
}
