// Locked accounts: read and changed only with a PIN. A right PIN gives a pass that lives in the
// open dialog's memory (no cookie, no URL), so closing the dialog locks them again.
// No auth here: the actions check the session first.

import { createHmac, timingSafeEqual } from "node:crypto";
import {
	accounts,
	and,
	asc,
	db,
	desc,
	eq,
	gt,
	gte,
	inArray,
	isNotNull,
	isNull,
	kurojiLockedAccounts,
	kurojiLockedEntries,
	kurojiLocks,
	sql,
	transactionEntries,
	transactions,
	workspaces,
} from "@seikatsu/db";
import bcrypt from "bcryptjs";
import type { BankPush } from "./bank-push";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const PASS_MS = 10 * 60_000;
const TRIES = 5;
const BLOCK_MS = 15 * 60_000;
const ENTRIES_SHOWN = 10;

/** Six digits, and not the ones tried first. */
export function pinError(pin: string): string | null {
	if (!/^\d{6}$/.test(pin)) return "Use 6 digits";
	const steps = new Set([...pin].slice(1).map((d, i) => Number(d) - Number(pin[i])));
	if (steps.size === 1 && [0, 1, -1].includes([...steps][0])) return "Too easy to guess";
	return null;
}

function sign(workspaceId: string, until: number, pinHash: string): string {
	const secret = process.env.AUTH_SECRET;
	if (!secret) throw new Error("AUTH_SECRET is not set");
	return createHmac("sha256", secret)
		.update(`kuroji-locked.${workspaceId}.${until}.${pinHash}`)
		.digest("base64url");
}

const passFor = (workspaceId: string, pinHash: string, now: Date) => {
	const until = now.getTime() + PASS_MS;
	return `${until}.${sign(workspaceId, until, pinHash)}`;
};

export async function hasPin(workspaceId: string): Promise<boolean> {
	const [lock] = await db
		.select({ id: kurojiLocks.workspaceId })
		.from(kurojiLocks)
		.where(eq(kurojiLocks.workspaceId, workspaceId))
		.limit(1);
	return !!lock;
}

/** Whether `pass` still opens this workspace's locked accounts. A new PIN ends every pass. */
export async function passOpens(
	workspaceId: string,
	pass: string,
	now = new Date(),
): Promise<boolean> {
	const [until, mac] = pass.split(".");
	if (!mac || !(Number(until) > now.getTime())) return false;
	const [lock] = await db
		.select({ pinHash: kurojiLocks.pinHash })
		.from(kurojiLocks)
		.where(eq(kurojiLocks.workspaceId, workspaceId))
		.limit(1);
	if (!lock) return false;
	const expected = Buffer.from(sign(workspaceId, Number(until), lock.pinHash));
	const given = Buffer.from(mac);
	return expected.length === given.length && timingSafeEqual(expected, given);
}

/** The first PIN; never replaces one. */
export async function createPin(
	workspaceId: string,
	pin: string,
	now = new Date(),
): Promise<{ error: string } | { pass: string }> {
	const weak = pinError(pin);
	if (weak) return { error: weak };
	const pinHash = await bcrypt.hash(pin, 12);
	const [made] = await db
		.insert(kurojiLocks)
		.values({ workspaceId, pinHash })
		.onConflictDoNothing()
		.returning({ id: kurojiLocks.workspaceId });
	return made ? { pass: passFor(workspaceId, pinHash, now) } : { error: "Wrong PIN" };
}

export async function enterPin(
	workspaceId: string,
	pin: string,
	now = new Date(),
): Promise<{ error: string } | { pass: string }> {
	return db.transaction(async (tx) => {
		// The lock on the row takes guesses one at a time, so many at once can't slip past the count.
		const [lock] = await tx
			.select()
			.from(kurojiLocks)
			.where(eq(kurojiLocks.workspaceId, workspaceId))
			.for("update");
		if (!lock) return { error: "Wrong PIN" };
		if (lock.blockedUntil && lock.blockedUntil > now) {
			const minutes = Math.ceil((lock.blockedUntil.getTime() - now.getTime()) / 60_000);
			return { error: `Too many tries. Wait ${minutes} min.` };
		}
		const right = await bcrypt.compare(pin, lock.pinHash);
		const failures = right ? 0 : lock.failures + 1;
		// Every fifth wrong PIN in a row closes it, each time for twice as long.
		const blocks = !right && failures % TRIES === 0;
		const wait = BLOCK_MS * 2 ** Math.min(failures / TRIES - 1, 7);
		await tx
			.update(kurojiLocks)
			.set({ failures, blockedUntil: blocks ? new Date(now.getTime() + wait) : null })
			.where(eq(kurojiLocks.workspaceId, workspaceId));
		if (right) return { pass: passFor(workspaceId, lock.pinHash, now) };
		return { error: blocks ? `Too many tries. Wait ${wait / 60_000} min.` : "Wrong PIN" };
	});
}

/** "credit" = a card or a loan, "debt" = owed to a person. */
export type LockedKind = "credit" | "debt";

export type LockedAccount = {
	id: string;
	kind: LockedKind;
	name: string;
	currency: string;
	balance: number;
	pushBank: string | null;
	dueDay: number | null;
	dueAmount: number | null;
	/** The category whose transactions pay it off by themselves. */
	linkedAccountId: string | null;
	/** `linked` ones are ordinary transactions: they change in Kuroji, not here. */
	entries: { id: string; date: string; amount: number; description: string; linked: boolean }[];
};

/**
 * Transactions in a debt's category added after it was linked, newest first. Read from the
 * ledger each time, so an edited or deleted one is right here too. The ledger never reads back.
 */
async function linkedPayments(
	workspaceId: string,
	accountId: string,
	linkedAt: Date,
	source: Pick<Tx, "select"> = db,
) {
	const rows = await source
		.select({
			id: transactionEntries.id,
			date: transactions.date,
			amount: transactionEntries.baseAmount,
			description: transactions.description,
		})
		.from(transactionEntries)
		.innerJoin(transactions, eq(transactions.id, transactionEntries.transactionId))
		.where(
			and(
				eq(transactions.workspaceId, workspaceId),
				eq(transactionEntries.accountId, accountId),
				gt(transactions.createdAt, linkedAt),
			),
		)
		.orderBy(desc(transactions.date), desc(transactions.createdAt));
	return rows.map((r) => ({
		id: r.id,
		date: r.date,
		amount: Number(r.amount),
		description: r.description ?? "",
		linked: true,
	}));
}

const sumOf = (rows: { amount: number }[]) => rows.reduce((s, r) => s + r.amount, 0);

export async function lockedAccounts(workspaceId: string): Promise<LockedAccount[]> {
	const rows = await db
		.select()
		.from(kurojiLockedAccounts)
		.where(eq(kurojiLockedAccounts.workspaceId, workspaceId))
		.orderBy(asc(kurojiLockedAccounts.createdAt));
	return Promise.all(
		rows.map(async (a) => {
			const linked =
				a.linkedAccountId && a.linkedAt
					? await linkedPayments(workspaceId, a.linkedAccountId, a.linkedAt)
					: [];
			const own = await db
				.select()
				.from(kurojiLockedEntries)
				.where(eq(kurojiLockedEntries.accountId, a.id))
				.orderBy(desc(kurojiLockedEntries.date), desc(kurojiLockedEntries.createdAt))
				.limit(ENTRIES_SHOWN);
			return {
				id: a.id,
				kind: a.kind,
				name: a.name,
				currency: a.currency,
				balance: Number(a.balance) + sumOf(linked),
				linkedAccountId: a.linkedAccountId,
				pushBank: a.pushBank,
				dueDay: a.dueDay,
				dueAmount: a.dueAmount === null ? null : Number(a.dueAmount),
				entries: [
					...linked,
					...own.map((e) => ({
						id: e.id,
						date: e.date,
						amount: Number(e.amount),
						description: e.description,
						linked: false,
					})),
				]
					.sort((x, y) => y.date.localeCompare(x.date))
					.slice(0, ENTRIES_SHOWN),
			};
		}),
	);
}

/** Categories a debt can follow: they are counted in the base currency. */
export async function linkChoices(workspaceId: string): Promise<{ id: string; name: string }[]> {
	return db
		.select({ id: accounts.id, name: accounts.name })
		.from(accounts)
		.where(
			and(
				eq(accounts.workspaceId, workspaceId),
				eq(accounts.type, "EXPENSE"),
				isNull(accounts.archivedAt),
			),
		)
		.orderBy(asc(accounts.name));
}

export type LockedAccountInput = {
	kind: LockedKind;
	name: string;
	currency: string;
	balance: number;
	pushBank: string | null;
	dueDay: number | null;
	dueAmount: number | null;
	linkedAccountId: string | null;
};

/** `id` null = a new one. False when the account or its category isn't this workspace's. */
export async function saveLockedAccount(
	workspaceId: string,
	id: string | null,
	input: LockedAccountInput,
): Promise<boolean> {
	return db.transaction(async (tx) => {
		const link = input.linkedAccountId;
		if (link) {
			const [category] = await tx
				.select({ id: accounts.id })
				.from(accounts)
				.innerJoin(workspaces, eq(workspaces.id, accounts.workspaceId))
				.where(
					and(
						eq(accounts.id, link),
						eq(accounts.workspaceId, workspaceId),
						eq(accounts.type, "EXPENSE"),
						eq(workspaces.baseCurrency, input.currency),
					),
				);
			if (!category) return false;
		}
		const [before] = id
			? await tx
					.select()
					.from(kurojiLockedAccounts)
					.where(
						and(eq(kurojiLockedAccounts.id, id), eq(kurojiLockedAccounts.workspaceId, workspaceId)),
					)
					.for("update")
			: [];
		// The balance typed in already has the payments made so far, so counting starts anew. With
		// neither the balance nor the category changed, the old start stays.
		const paid =
			before?.linkedAccountId && before.linkedAt
				? sumOf(await linkedPayments(workspaceId, before.linkedAccountId, before.linkedAt, tx))
				: 0;
		const same =
			before &&
			before.linkedAccountId === link &&
			Math.abs(Number(before.balance) + paid - input.balance) < 0.005;
		const values = {
			kind: input.kind,
			linkedAccountId: link,
			linkedAt: same ? before.linkedAt : link ? new Date() : null,
			name: input.name,
			currency: input.currency,
			balance: same ? before.balance : input.balance.toFixed(4),
			pushBank: input.pushBank,
			dueDay: input.dueDay,
			dueAmount: input.dueAmount?.toFixed(4) ?? null,
		};
		const [saved] = id
			? await tx
					.update(kurojiLockedAccounts)
					.set(values)
					.where(
						and(eq(kurojiLockedAccounts.id, id), eq(kurojiLockedAccounts.workspaceId, workspaceId)),
					)
					.returning({ id: kurojiLockedAccounts.id })
			: await tx
					.insert(kurojiLockedAccounts)
					.values({ workspaceId, ...values })
					.returning({ id: kurojiLockedAccounts.id });
		if (!saved || !input.pushBank) return !!saved;
		// One account follows a bank's pushes, and the bank's own figure wins from the first one on.
		await tx
			.update(kurojiLockedAccounts)
			.set({ pushBank: null })
			.where(
				and(
					eq(kurojiLockedAccounts.workspaceId, workspaceId),
					eq(kurojiLockedAccounts.pushBank, input.pushBank),
					sql`${kurojiLockedAccounts.id} <> ${saved.id}`,
				),
			);
		return true;
	});
}

export async function deleteLockedAccount(workspaceId: string, id: string): Promise<void> {
	await db
		.delete(kurojiLockedAccounts)
		.where(and(eq(kurojiLockedAccounts.id, id), eq(kurojiLockedAccounts.workspaceId, workspaceId)));
}

/** Moves the balance by `amount` (money in is positive) and keeps the line. */
export async function addLockedEntry(
	workspaceId: string,
	entry: { accountId: string; date: string; amount: number; description: string },
): Promise<boolean> {
	return db.transaction(async (tx) => {
		const [moved] = await tx
			.update(kurojiLockedAccounts)
			.set({ balance: sql`${kurojiLockedAccounts.balance} + ${entry.amount.toFixed(4)}::numeric` })
			.where(
				and(
					eq(kurojiLockedAccounts.id, entry.accountId),
					eq(kurojiLockedAccounts.workspaceId, workspaceId),
				),
			)
			.returning({ id: kurojiLockedAccounts.id });
		if (!moved) return false;
		await tx.insert(kurojiLockedEntries).values({ ...entry, amount: entry.amount.toFixed(4) });
		return true;
	});
}

/** Takes a line back, and its amount out of the balance. */
export async function removeLockedEntry(workspaceId: string, id: string): Promise<boolean> {
	return db.transaction(async (tx) => {
		const [entry] = await tx
			.select({ accountId: kurojiLockedEntries.accountId })
			.from(kurojiLockedEntries)
			.innerJoin(kurojiLockedAccounts, eq(kurojiLockedAccounts.id, kurojiLockedEntries.accountId))
			.where(
				and(eq(kurojiLockedEntries.id, id), eq(kurojiLockedAccounts.workspaceId, workspaceId)),
			);
		if (!entry) return false;
		const [gone] = await tx
			.delete(kurojiLockedEntries)
			.where(eq(kurojiLockedEntries.id, id))
			.returning({ amount: kurojiLockedEntries.amount });
		if (!gone) return false;
		await tx
			.update(kurojiLockedAccounts)
			.set({ balance: sql`${kurojiLockedAccounts.balance} - ${gone.amount}::numeric` })
			.where(eq(kurojiLockedAccounts.id, entry.accountId));
		return true;
	});
}

/**
 * A push about a card with no account: the locked account that follows that bank takes it.
 * Its balance moves by the change since `lastBalance`, the one in the push before: the bank may
 * count from another zero than the balance typed in.
 */
export async function followLockedPush(
	tx: Tx,
	workspaceId: string,
	bank: string,
	push: BankPush,
	lastBalance: number | null,
	day: string,
): Promise<void> {
	const moved = push.cardAmount === null ? 0 : push.isInflow ? push.cardAmount : -push.cardAmount;
	const change = lastBalance === null ? moved : push.balance - lastBalance;
	const [account] = await tx
		.update(kurojiLockedAccounts)
		.set({ balance: sql`${kurojiLockedAccounts.balance} + ${change.toFixed(4)}::numeric` })
		.where(
			and(
				eq(kurojiLockedAccounts.workspaceId, workspaceId),
				eq(kurojiLockedAccounts.pushBank, bank),
			),
		)
		.returning({ id: kurojiLockedAccounts.id });
	if (!account || push.cardAmount === null) return;
	await tx.insert(kurojiLockedEntries).values({
		accountId: account.id,
		date: day,
		amount: moved.toFixed(4),
		description: push.description,
	});
}

const asDay = (d: Date) => d.toISOString().slice(0, 10);
const plusDays = (day: string, n: number) =>
	asDay(new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000));

/** `dueDay` in the month of `day`; a month too short ends on its last day. */
export function dueDate(day: string, dueDay: number): string {
	const [y, m] = day.split("-").map(Number);
	const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
	return `${day.slice(0, 7)}-${String(Math.min(dueDay, last)).padStart(2, "0")}`;
}

/** Payments due today or in three days, unless money already came in for this month's one. */
export async function lockedDue(
	workspaceId: string,
	today: string,
): Promise<{ key: string; daysLeft: 0 | 3 }[]> {
	const withDueDay = await db
		.select({
			id: kurojiLockedAccounts.id,
			dueDay: kurojiLockedAccounts.dueDay,
			linkedAccountId: kurojiLockedAccounts.linkedAccountId,
			linkedAt: kurojiLockedAccounts.linkedAt,
		})
		.from(kurojiLockedAccounts)
		.where(
			and(
				eq(kurojiLockedAccounts.workspaceId, workspaceId),
				isNotNull(kurojiLockedAccounts.dueDay),
			),
		);
	const due = withDueDay.flatMap((a) =>
		([0, 3] as const).flatMap((daysLeft) => {
			const day = plusDays(today, daysLeft);
			return a.dueDay && dueDate(day, a.dueDay) === day ? [{ id: a.id, day, daysLeft }] : [];
		}),
	);
	if (due.length === 0) return [];
	const paid = await db
		.select({ accountId: kurojiLockedEntries.accountId, date: kurojiLockedEntries.date })
		.from(kurojiLockedEntries)
		.where(
			and(
				inArray(
					kurojiLockedEntries.accountId,
					due.map((d) => d.id),
				),
				gt(kurojiLockedEntries.amount, "0"),
				gte(kurojiLockedEntries.date, plusDays(today, -31)),
			),
		);
	for (const a of withDueDay) {
		if (!a.linkedAccountId || !a.linkedAt || !due.some((d) => d.id === a.id)) continue;
		const linked = await linkedPayments(workspaceId, a.linkedAccountId, a.linkedAt);
		for (const p of linked) if (p.amount > 0) paid.push({ accountId: a.id, date: p.date });
	}
	return due
		.filter((d) => !paid.some((p) => p.accountId === d.id && p.date > plusDays(d.day, -25)))
		.map((d) => ({ key: `kuroji:reminder:${d.id}:${d.day}:${d.daysLeft}`, daysLeft: d.daysLeft }));
}
