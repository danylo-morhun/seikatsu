import { accounts, db, eq, kurojiBinance, sum, transactionEntries } from "@seikatsu/db";
import { getOwnedWorkspace } from "@/lib/session";

export type BinanceStatus = {
	accountId: string;
	/** USDT as Binance last reported it, and as Kuroji has it. */
	balance: number | null;
	kurojiBalance: number;
	lastSyncedAt: Date | null;
	lastError: string | null;
};

/** The connection without its key, which never leaves the server. */
export async function getBinance(workspaceId: string): Promise<BinanceStatus | null> {
	const ws = await getOwnedWorkspace(workspaceId);
	if (!ws) return null;
	const [row] = await db
		.select({
			accountId: kurojiBinance.accountId,
			balance: kurojiBinance.balance,
			lastSyncedAt: kurojiBinance.lastSyncedAt,
			lastError: kurojiBinance.lastError,
		})
		.from(kurojiBinance)
		.innerJoin(accounts, eq(accounts.id, kurojiBinance.accountId))
		.where(eq(kurojiBinance.workspaceId, ws.id))
		.limit(1);
	if (!row) return null;
	const [held] = await db
		.select({ total: sum(transactionEntries.amount) })
		.from(transactionEntries)
		.where(eq(transactionEntries.accountId, row.accountId));
	return {
		...row,
		balance: row.balance === null ? null : Number(row.balance),
		kurojiBalance: Number(held?.total ?? 0),
	};
}
