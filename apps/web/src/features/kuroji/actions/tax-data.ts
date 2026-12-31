// Read-side tax queries. Not a "use server" module, so nothing here is callable from the
// client: import only from RSC pages, tools or server actions.

import {
	accounts,
	and,
	db,
	eq,
	gte,
	inArray,
	isNull,
	lte,
	sql,
	transactionEntries,
	transactions,
	workspaces,
} from "@seikatsu/db";
import { monthBounds, shiftMonth } from "@/features/kuroji/lib/plan";
import {
	sumTaxes,
	type TaxAccount,
	type TaxMonth,
	taxRoles,
	taxToSetAside,
} from "@/features/kuroji/lib/tax";
import { getOwnedWorkspace } from "@/lib/session";

/** The tax settings; `on` once some income has a rate. */
export async function getTaxSettings(workspaceId: string) {
	const ws = await getOwnedWorkspace(workspaceId);
	if (!ws) throw new Error("Forbidden");
	const [[row], list] = await Promise.all([
		db
			.select({ contributions: workspaces.monthlyContributions })
			.from(workspaces)
			.where(eq(workspaces.id, ws.id)),
		db
			.select({
				id: accounts.id,
				name: accounts.name,
				parentId: accounts.parentId,
				type: accounts.type,
				hidden: accounts.hiddenFromDashboard,
				taxRate: accounts.taxRate,
				paysTax: accounts.paysTax,
			})
			.from(accounts)
			.where(and(eq(accounts.workspaceId, ws.id), isNull(accounts.archivedAt))),
	]);
	const taxAccounts: (TaxAccount & { name: string })[] = list.map((a) => ({
		...a,
		taxRate: a.taxRate === null ? null : Number(a.taxRate),
	}));
	return {
		contributions: Number(row?.contributions ?? 0),
		accounts: taxAccounts,
		on: taxRoles(taxAccounts).rates.size > 0,
	};
}

export type TaxSettings = Awaited<ReturnType<typeof getTaxSettings>>;

/** Months with taxed income or tax paid within [from, to], oldest first. */
export async function getTaxMonths(
	settings: TaxSettings,
	from: string | undefined,
	to: string | undefined,
	/** Only tax on these income accounts; all of them when left out. */
	onlyIncome?: Set<string>,
): Promise<TaxMonth[]> {
	if (!settings.on) return [];
	const { rates, payments } = taxRoles(settings.accounts);
	if (onlyIncome) for (const id of [...rates.keys()]) if (!onlyIncome.has(id)) rates.delete(id);
	const month = sql<string>`to_char(${transactions.date}, 'YYYY-MM')`;
	const rows = await db
		.select({
			month,
			accountId: transactionEntries.accountId,
			total: sql<string>`sum(${transactionEntries.baseAmount})`,
		})
		.from(transactionEntries)
		.innerJoin(transactions, eq(transactions.id, transactionEntries.transactionId))
		.where(
			and(
				inArray(transactionEntries.accountId, [...rates.keys(), ...payments]),
				from ? gte(transactions.date, from) : undefined,
				to ? lte(transactions.date, to) : undefined,
			),
		)
		.groupBy(month, transactionEntries.accountId);

	const months = new Map<string, TaxMonth>();
	for (const row of rows) {
		const m = months.get(row.month) ?? {
			month: row.month,
			taxedIncome: 0,
			incomeTax: 0,
			paid: 0,
		};
		months.set(row.month, m);
		const rate = rates.get(row.accountId);
		if (rate === undefined) m.paid += Number(row.total);
		else {
			// Income is stored negative.
			m.taxedIncome -= Number(row.total);
			m.incomeTax -= (Number(row.total) * rate) / 100;
		}
	}
	return [...months.values()].sort((a, b) => a.month.localeCompare(b.month));
}

export type TaxView = {
	/** Tax on the period's income, contributions included. */
	tax: number;
	/** Tax paid in the period: part of its expenses. */
	paid: number;
	/** Still to be paid as of today; null for a period that ends before today. */
	toSetAside: number | null;
};

/** Taxes of a period, or null when no income has a rate. */
export async function getTaxView(
	settings: TaxSettings,
	from: string | undefined,
	to: string | undefined,
	today: string,
): Promise<TaxView | null> {
	if (!settings.on) return null;
	const thisMonth = today.slice(0, 7);
	const lastMonth = shiftMonth(thisMonth, -1);
	const reachesToday = !to || to >= today;
	const [period, recent] = await Promise.all([
		getTaxMonths(settings, from, to),
		reachesToday ? getTaxMonths(settings, monthBounds(lastMonth).from, today) : [],
	]);
	return {
		...sumTaxes(period, settings.contributions),
		toSetAside: reachesToday
			? taxToSetAside(
					recent.find((m) => m.month === lastMonth),
					recent.find((m) => m.month === thisMonth),
					settings.contributions,
				)
			: null,
	};
}
