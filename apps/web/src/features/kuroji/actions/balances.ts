// Read-side query. Not a "use server" module, so nothing here is callable from the
// client — import only from RSC pages or server actions.

import { accounts, and, db, eq, isNull, sql, transactionEntries, transactions } from "@seikatsu/db";
import { auth } from "@/auth";
import { getRates } from "@/features/kuroji/lib/exchange-rates";
import { getOwnedWorkspace } from "@/lib/session";
import { getUserToday } from "@/lib/timezone";

export type AccountBalance = {
	accountId: string;
	parentId: string | null;
	name: string;
	type: "ASSET" | "LIABILITY" | "INCOME" | "EXPENSE";
	currency: string;
	balance: string;
	nativeBalance: string;
	hidden: boolean;
};

export async function getBalances(
	workspaceId: string,
	from: string | undefined,
	to: string | undefined,
): Promise<AccountBalance[]> {
	const session = await auth();
	if (!session?.user?.id) throw new Error("Unauthorized");

	const ws = await getOwnedWorkspace(workspaceId);

	if (!ws) throw new Error("Forbidden");
	return readBalances(ws, from, to, await getUserToday());
}

/**
 * The same balances without a session: for the cron and other session-less readers, which
 * pass a workspace they already trust. Never call it with a workspace id from the client.
 */
export async function readBalances(
	ws: { id: string; baseCurrency: string },
	from: string | undefined,
	to: string | undefined,
	/** The user's day: foreign balances are valued at the rate of `to`, never after it. */
	today: string,
): Promise<AccountBalance[]> {
	const workspaceId = ws.id;
	const assetLiabDateClause = to
		? sql`and (${transactions.date} is null or ${transactions.date} <= ${to})`
		: sql``;
	const incomeFromClause = from ? sql`and ${transactions.date} >= ${from}` : sql``;
	const incomeToClause = to ? sql`and ${transactions.date} <= ${to}` : sql``;

	const rows = await db
		.select({
			accountId: accounts.id,
			parentId: accounts.parentId,
			name: accounts.name,
			type: accounts.type,
			currency: accounts.currency,
			hidden: accounts.hiddenFromDashboard,
			balance: sql<string>`coalesce(sum(
        case
          when ${accounts.type} in ('ASSET', 'LIABILITY') ${assetLiabDateClause}
            then ${transactionEntries.baseAmount}
          when ${accounts.type} in ('INCOME', 'EXPENSE') ${incomeFromClause} ${incomeToClause}
            then ${transactionEntries.baseAmount}
          else null
        end
      ), 0)`,
			nativeBalance: sql<string>`coalesce(sum(
        case
          when ${accounts.type} in ('ASSET', 'LIABILITY') ${assetLiabDateClause}
            then case when ${transactionEntries.currency} = ${accounts.currency} then ${transactionEntries.amount} else null end
          when ${accounts.type} in ('INCOME', 'EXPENSE') ${incomeFromClause} ${incomeToClause}
            then case when ${transactionEntries.currency} = ${accounts.currency} then ${transactionEntries.amount} else null end
          else null
        end
      ), 0)`,
		})
		.from(accounts)
		.leftJoin(transactionEntries, eq(transactionEntries.accountId, accounts.id))
		.leftJoin(transactions, and(eq(transactions.id, transactionEntries.transactionId)))
		.where(and(eq(accounts.workspaceId, workspaceId), isNull(accounts.archivedAt)))
		.groupBy(
			accounts.id,
			accounts.parentId,
			accounts.name,
			accounts.type,
			accounts.currency,
			accounts.hiddenFromDashboard,
		);

	// Foreign-currency assets/liabilities are worth their native balance at the period-end
	// rate, not the sum of historical base amounts (that would leave FX residue on an
	// emptied account). Income/expense keep transaction-date values.
	// Clamp to today: a future date would cache today's rate under that date for good.
	const rateDate = to && to < today ? to : today;
	const foreign = [
		...new Set(
			rows
				.filter(
					(r) => (r.type === "ASSET" || r.type === "LIABILITY") && r.currency !== ws.baseCurrency,
				)
				.map((r) => r.currency),
		),
	];
	const rates = await getRates(foreign, ws.baseCurrency, rateDate);

	// Roll up children's baseAmount into parent balance
	const mutable = rows.map((r) => {
		const rate = rates.get(r.currency);
		const nativeBalance = Number(r.nativeBalance);
		return {
			...r,
			balance: rate != null ? nativeBalance * rate : Number(r.balance),
			nativeBalance,
		};
	});
	const byId = new Map(mutable.map((r) => [r.accountId, r]));
	for (const row of mutable) {
		if (!row.parentId || row.hidden) continue;
		const parent = byId.get(row.parentId);
		if (!parent || parent.type !== row.type) continue;
		parent.balance += row.balance;
		if (row.currency === parent.currency) {
			parent.nativeBalance += row.nativeBalance;
		}
	}

	// By name, so a bank's accounts stand together and nothing moves between visits.
	mutable.sort((a, b) => a.name.localeCompare(b.name, "en"));

	return mutable.map((r) => ({
		...r,
		balance: String(r.balance),
		nativeBalance: String(r.nativeBalance),
	}));
}
