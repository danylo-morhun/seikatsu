// Binance's moves into the ledger. No auth here: the cron checks its secret, the action the session.

import {
	accounts,
	and,
	asc,
	bankBookings,
	bankRules,
	db,
	eq,
	gte,
	inArray,
	kurojiBinance,
	kurojiCaptures,
	lte,
	notificationPrefs,
	transactionEntries,
	transactions,
	workspaces,
} from "@seikatsu/db";
import { unseal } from "@/lib/seal";
import { isValidZone } from "@/lib/timezone";
import { fetchBalance, fetchMoves, type Move, moveDay } from "./binance";
import { getExchangeRate } from "./exchange-rates";
import { ensureUncategorized, insertImported, resolveCounterpart } from "./import-core";

type Connection = typeof kurojiBinance.$inferSelect;
type Trade = Move & { fiat: NonNullable<Move["fiat"]> };

const HOUR_MS = 3_600_000;
/** Read again each time: a trade can finish long after it was opened. */
const OVERLAP_MS = 72 * HOUR_MS;
/** How long a trade waits for the bank's side before it is saved without it. */
const WAIT_MS = 24 * HOUR_MS;
/** The account's currency: USDT is kept as dollars. */
const USD = "USD";
const UNCATEGORIZED = ["Uncategorized Expenses", "Uncategorized Income"];

const shift = (day: string, by: number) =>
	new Date(Date.parse(`${day}T00:00:00Z`) + by * 24 * HOUR_MS).toISOString().slice(0, 10);

/**
 * A P2P trade and the bank's side of it are one transfer. The bank's side is a payment waiting
 * in the inbox, or a transaction already saved. False = neither is here yet.
 */
export async function joinTrade(
	ws: { id: string; baseCurrency: string },
	accountId: string,
	trade: Trade,
	day: string,
): Promise<boolean> {
	const { fiat } = trade;
	const sold = trade.amount < 0;
	const bankSigned = sold ? fiat.amount : -fiat.amount;
	const base = fiat.amount * (await getExchangeRate(fiat.currency, ws.baseCurrency, day));
	const usdt = {
		accountId,
		amount: trade.amount.toFixed(4),
		currency: USD,
		baseAmount: (sold ? -base : base).toFixed(4),
	};

	return db.transaction(async (tx) => {
		const keep = (transactionId: string) =>
			tx
				.insert(bankBookings)
				.values({ workspaceId: ws.id, accountId, externalId: trade.id, transactionId });

		const saved = await tx
			.select({ transactionId: transactions.id, bankEntryId: transactionEntries.id })
			.from(transactions)
			.innerJoin(transactionEntries, eq(transactionEntries.transactionId, transactions.id))
			.innerJoin(accounts, eq(accounts.id, transactionEntries.accountId))
			.where(
				and(
					eq(transactions.workspaceId, ws.id),
					gte(transactions.date, shift(day, -1)),
					lte(transactions.date, shift(day, 2)),
					eq(accounts.type, "ASSET"),
					eq(transactionEntries.currency, fiat.currency),
					eq(transactionEntries.amount, bankSigned.toFixed(4)),
				),
			)
			.orderBy(asc(transactions.date), asc(transactions.createdAt));
		for (const { transactionId, bankEntryId } of saved) {
			const legs = await tx
				.select({
					id: transactionEntries.id,
					accountId: transactionEntries.accountId,
					name: accounts.name,
					baseAmount: transactionEntries.baseAmount,
				})
				.from(transactionEntries)
				.innerJoin(accounts, eq(accounts.id, transactionEntries.accountId))
				.where(eq(transactionEntries.transactionId, transactionId));
			const other = legs.find((l) => l.id !== bankEntryId);
			if (legs.length !== 2 || !other) continue;
			if (other.accountId !== accountId && !UNCATEGORIZED.includes(other.name)) continue;
			const [taken] = await tx
				.select({ id: bankBookings.externalId })
				.from(bankBookings)
				.where(
					and(eq(bankBookings.transactionId, transactionId), eq(bankBookings.accountId, accountId)),
				);
			if (taken) continue;
			// Both base amounts stay, so the entries still sum to zero.
			await tx
				.update(transactionEntries)
				.set({ ...usdt, baseAmount: other.baseAmount })
				.where(eq(transactionEntries.id, other.id));
			await keep(transactionId);
			return true;
		}

		const [waiting] = await tx
			.select({
				id: kurojiCaptures.id,
				accountId: kurojiCaptures.accountId,
				paidAt: kurojiCaptures.paidAt,
			})
			.from(kurojiCaptures)
			.innerJoin(accounts, eq(accounts.id, kurojiCaptures.accountId))
			.where(
				and(
					eq(kurojiCaptures.workspaceId, ws.id),
					eq(kurojiCaptures.state, "pending"),
					eq(kurojiCaptures.isInflow, sold),
					eq(kurojiCaptures.cardAmount, fiat.amount.toFixed(4)),
					eq(kurojiCaptures.cardCurrency, fiat.currency),
					eq(accounts.currency, fiat.currency),
					gte(kurojiCaptures.paidAt, new Date(trade.at.getTime() - HOUR_MS)),
					lte(kurojiCaptures.paidAt, new Date(trade.at.getTime() + WAIT_MS)),
				),
			)
			.orderBy(asc(kurojiCaptures.paidAt))
			.limit(1)
			.for("update", { of: kurojiCaptures });
		if (!waiting?.accountId) return false;
		const [txn] = await tx
			.insert(transactions)
			.values({
				workspaceId: ws.id,
				date: day,
				description: trade.description,
				externalId: trade.id,
			})
			.returning({ id: transactions.id });
		await tx.insert(transactionEntries).values([
			{ transactionId: txn.id, ...usdt },
			{
				transactionId: txn.id,
				accountId: waiting.accountId,
				amount: bankSigned.toFixed(4),
				currency: fiat.currency,
				baseAmount: (sold ? base : -base).toFixed(4),
			},
		]);
		await tx
			.update(kurojiCaptures)
			.set({ state: "matched", transactionId: txn.id })
			.where(eq(kurojiCaptures.id, waiting.id));
		await keep(txn.id);
		return true;
	});
}

export async function syncBinance(
	connection: Connection,
	now = new Date(),
): Promise<{ imported: number }> {
	const { workspaceId, accountId } = connection;
	const [ws] = await db
		.select({
			id: workspaces.id,
			baseCurrency: workspaces.baseCurrency,
			timeZone: notificationPrefs.timeZone,
		})
		.from(workspaces)
		.leftJoin(notificationPrefs, eq(notificationPrefs.workspaceId, workspaces.id))
		.where(eq(workspaces.id, workspaceId));
	if (!ws) throw new Error("Workspace not found");
	const timeZone = ws.timeZone && isValidZone(ws.timeZone) ? ws.timeZone : "UTC";

	try {
		const keys = { apiKey: unseal(connection.apiKey), apiSecret: unseal(connection.apiSecret) };
		const from = new Date(
			Math.max(connection.since.getTime(), (connection.lastSyncedAt?.getTime() ?? 0) - OVERLAP_MS),
		);
		const [moves, balance] = await Promise.all([fetchMoves(keys, from, now), fetchBalance(keys)]);
		const seen = new Set(
			moves.length === 0
				? []
				: (
						await db
							.select({ id: bankBookings.externalId })
							.from(bankBookings)
							.where(
								and(
									eq(bankBookings.workspaceId, workspaceId),
									eq(bankBookings.accountId, accountId),
									inArray(
										bankBookings.externalId,
										moves.map((m) => m.id),
									),
								),
							)
					).map((b) => b.id),
		);
		const rules = await db
			.select({ matchText: bankRules.matchText, accountId: bankRules.accountId })
			.from(bankRules)
			.where(eq(bankRules.workspaceId, workspaceId))
			.orderBy(asc(bankRules.priority), asc(bankRules.createdAt));

		let imported = 0;
		for (const move of moves) {
			if (seen.has(move.id)) continue;
			const day = moveDay(move, timeZone);
			if (move.fiat) {
				if (await joinTrade(ws, accountId, { ...move, fiat: move.fiat }, day)) {
					imported++;
					continue;
				}
				if (now.getTime() - move.at.getTime() < WAIT_MS) continue;
			}
			const isInflow = move.amount > 0;
			const created = await insertImported({
				workspaceId,
				externalId: move.id,
				date: day,
				description: move.description,
				bankAccountId: accountId,
				counterpartId: resolveCounterpart(
					move.description,
					isInflow,
					rules,
					await ensureUncategorized(workspaceId, ws.baseCurrency),
				),
				isInflow,
				amount: Math.abs(move.amount),
				currency: USD,
				baseCurrency: ws.baseCurrency,
				counterparty: { kind: "other" },
			});
			if (created) imported++;
		}
		await db
			.update(kurojiBinance)
			.set({ lastSyncedAt: now, lastError: null, balance: balance.toFixed(8) })
			.where(eq(kurojiBinance.workspaceId, workspaceId));
		return { imported };
	} catch (e) {
		const message = e instanceof Error ? e.message : "Sync failed";
		await db
			.update(kurojiBinance)
			.set({ lastError: message.slice(0, 300) })
			.where(eq(kurojiBinance.workspaceId, workspaceId));
		throw e;
	}
}
