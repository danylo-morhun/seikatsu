// A move between two of the user's own accounts reaches Kuroji twice, once from each account.
// The second booking joins the first, so it is one transfer and not an expense plus an income.

import {
	accounts,
	and,
	bankBookings,
	type db,
	eq,
	gte,
	inArray,
	lte,
	ne,
	transactionEntries,
	transactions,
} from "@seikatsu/db";
import { getRate } from "./exchange-rates";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type Counterparty =
	/** One of the user's own accounts, by its IBAN. */
	| { kind: "own"; accountId: string }
	/** Someone else's IBAN. */
	| { kind: "other" }
	/** The bank gave none. */
	| { kind: "unknown" };

type Booking = {
	workspaceId: string;
	date: string;
	description: string;
	bankAccountId: string;
	amount: number;
	currency: string;
	isInflow: boolean;
	counterparty: Counterparty;
	baseCurrency: string;
	/** The amount in the base currency, always positive. */
	baseAmount: number;
};

const UNCATEGORIZED = ["Uncategorized Expenses", "Uncategorized Income"];
/** Days between the two bookings; tighter when nothing but the amount says they belong together. */
const LAG_DAYS = 4;
const BLIND_LAG_DAYS = 1;
/** How far a bank's exchange rate may sit from the official one. */
const RATE_SPREAD = 0.06;
const EXCHANGE = /wymiana walut|currency exchange|(sell|sprzedaż|kupno|buy) (eur|usd|gbp|chf|pln)/i;

const dayNumber = (day: string) => Date.parse(`${day}T00:00:00Z`) / 86_400_000;
const shift = (day: string, by: number) =>
	new Date((dayNumber(day) + by) * 86_400_000).toISOString().slice(0, 10);

/** The transaction this booking is the other side of, now holding both accounts; else null. */
export async function joinOwnTransfer(tx: Tx, booking: Booking): Promise<string | null> {
	const { workspaceId, bankAccountId, currency, counterparty } = booking;
	const signed = booking.isInflow ? booking.amount : -booking.amount;

	const near = await tx
		.select({
			id: transactions.id,
			date: transactions.date,
			description: transactions.description,
			externalId: transactions.externalId,
		})
		.from(transactions)
		.where(
			and(
				eq(transactions.workspaceId, workspaceId),
				gte(transactions.date, shift(booking.date, -LAG_DAYS)),
				lte(transactions.date, shift(booking.date, LAG_DAYS)),
			),
		);
	if (near.length === 0) return null;
	const ids = near.map((t) => t.id);
	const [entries, bookings] = await Promise.all([
		tx
			.select({
				id: transactionEntries.id,
				transactionId: transactionEntries.transactionId,
				accountId: transactionEntries.accountId,
				amount: transactionEntries.amount,
				currency: transactionEntries.currency,
				type: accounts.type,
				name: accounts.name,
			})
			.from(transactionEntries)
			.innerJoin(accounts, eq(accounts.id, transactionEntries.accountId))
			.where(inArray(transactionEntries.transactionId, ids)),
		tx
			.select({ transactionId: bankBookings.transactionId, accountId: bankBookings.accountId })
			.from(bankBookings)
			.where(
				and(eq(bankBookings.workspaceId, workspaceId), inArray(bankBookings.transactionId, ids)),
			),
	]);
	const byNearest = near
		.map((t) => ({
			...t,
			lag: Math.abs(dayNumber(t.date) - dayNumber(booking.date)),
			legs: entries.filter((e) => e.transactionId === t.id),
			bookedBy: bookings.filter((b) => b.transactionId === t.id).map((b) => b.accountId),
		}))
		.filter((t) => t.legs.length === 2 && !t.bookedBy.includes(bankAccountId))
		.sort((a, b) => a.lag - b.lag);

	// A transfer already whole (typed by hand, say) that the other account's bank has confirmed.
	const whole = byNearest.find((t) => {
		const here = t.legs.find((l) => l.accountId === bankAccountId);
		const there = t.legs.find((l) => l.accountId !== bankAccountId);
		return (
			here &&
			there?.type === "ASSET" &&
			t.bookedBy.includes(there.accountId) &&
			here.currency === currency &&
			Math.abs(Number(here.amount) - signed) <= 0.011
		);
	});
	if (whole) return whole.id;

	// The other side alone, still without a category.
	const halves = byNearest.flatMap((t) => {
		const loose = t.legs.find((l) => UNCATEGORIZED.includes(l.name));
		const bank = t.legs.find((l) => l !== loose);
		if (!loose || !bank || bank.type !== "ASSET" || bank.accountId === bankAccountId) return [];
		if (!t.bookedBy.includes(bank.accountId)) return [];
		if (Math.sign(Number(bank.amount)) === Math.sign(signed)) return [];
		return [{ ...t, loose, bank }];
	});
	const named = (accountId: string) =>
		counterparty.kind === "own" && counterparty.accountId === accountId;

	const same = halves.filter(
		(h) =>
			h.bank.currency === currency &&
			Math.abs(Math.abs(Number(h.bank.amount)) - booking.amount) < 0.005,
	);
	let match = same.find((h) => named(h.bank.accountId));
	if (!match && counterparty.kind === "unknown") {
		const close = same.filter((h) => h.lag <= BLIND_LAG_DAYS);
		// Two that fit equally well: a guess could join strangers.
		if (close.length === 1) match = close[0];
	}
	if (!match) {
		for (const h of halves) {
			if (h.bank.currency === currency) continue;
			const exchange = EXCHANGE.test(booking.description) && EXCHANGE.test(h.description ?? "");
			if (!named(h.bank.accountId) && !exchange) continue;
			const official = await getRate(h.bank.currency, currency, booking.date);
			const actual = booking.amount / Math.abs(Number(h.bank.amount));
			if (!official || Math.abs(actual / official - 1) > RATE_SPREAD) continue;
			match = h;
			break;
		}
	}
	if (!match) return null;

	const { loose, bank } = match;
	await tx
		.update(transactionEntries)
		.set({ accountId: bankAccountId, amount: signed.toFixed(4), currency })
		.where(eq(transactionEntries.id, loose.id));
	// In an exchange the base-currency side is what the money was really worth.
	if (currency !== bank.currency && currency === booking.baseCurrency) {
		const base = Math.sign(signed) * booking.baseAmount;
		await tx
			.update(transactionEntries)
			.set({ baseAmount: base.toFixed(4) })
			.where(eq(transactionEntries.id, loose.id));
		await tx
			.update(transactionEntries)
			.set({ baseAmount: (-base).toFixed(4) })
			.where(
				and(eq(transactionEntries.transactionId, match.id), ne(transactionEntries.id, loose.id)),
			);
	}
	return match.id;
}
