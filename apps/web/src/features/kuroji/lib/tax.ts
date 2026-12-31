import type { AccountType } from "./balance";

// Taxes in Kuroji: income is shown after tax, and what isn't paid yet is money to set aside.
// Income counts in the month it arrives, and so does the payment for it.

/** The accountant's figure is a little under the estimate, so this share of it settles a month. */
const SETTLED_SHARE = 0.75;

export type TaxAccount = {
	id: string;
	parentId: string | null;
	type: AccountType;
	hidden: boolean;
	taxRate: number | null;
	paysTax: boolean;
};

/** One month's taxed income, the tax on it at each source's rate, and the tax paid. */
export type TaxMonth = { month: string; taxedIncome: number; incomeTax: number; paid: number };

/** Each visible account's part: percent on its income, or a category that pays tax. */
export function taxRoles(accounts: TaxAccount[]) {
	const byId = new Map(accounts.map((a) => [a.id, a]));
	const rates = new Map<string, number>();
	const payments = new Set<string>();
	for (const a of accounts) {
		if (a.hidden) continue;
		// Its own setting, else the nearest parent's of the same type.
		const seen = new Set<string>();
		let at: TaxAccount | undefined = a;
		while (at && at.type === a.type && !seen.has(at.id)) {
			seen.add(at.id);
			if (a.type === "INCOME" && at.taxRate !== null) {
				if (at.taxRate > 0) rates.set(a.id, at.taxRate);
				break;
			}
			if (a.type === "EXPENSE" && at.paysTax) {
				payments.add(a.id);
				break;
			}
			at = at.parentId ? byId.get(at.parentId) : undefined;
		}
	}
	return { rates, payments };
}

/** Accounts that are one of `ids` or sit under one. */
export function within(accounts: Pick<TaxAccount, "id" | "parentId">[], ids: Set<string>) {
	const parentOf = new Map(accounts.map((a) => [a.id, a.parentId]));
	return new Set(
		accounts
			.filter((a) => {
				const seen = new Set<string>();
				let at: string | null | undefined = a.id;
				while (at && !seen.has(at)) {
					if (ids.has(at)) return true;
					seen.add(at);
					at = parentOf.get(at);
				}
				return false;
			})
			.map((a) => a.id),
	);
}

/** Tax a month's income brings: contributions are due only when there is taxed income. */
export const monthTax = (m: TaxMonth, contributions: number) =>
	m.taxedIncome > 0 ? m.incomeTax + contributions : 0;

export function sumTaxes(months: TaxMonth[], contributions: number) {
	return {
		tax: months.reduce((s, m) => s + monthTax(m, contributions), 0),
		paid: months.reduce((s, m) => s + m.paid, 0),
	};
}

/** What is still to be paid: this month's tax, and last month's when it wasn't settled. */
export function taxToSetAside(
	previous: TaxMonth | undefined,
	current: TaxMonth | undefined,
	contributions: number,
): number {
	const left = (due: number, paid: number) =>
		paid >= due * SETTLED_SHARE ? 0 : due - Math.max(paid, 0);
	const before = previous ? left(monthTax(previous, contributions), previous.paid) : 0;
	return left(before + (current ? monthTax(current, contributions) : 0), current?.paid ?? 0);
}

/** Monthly flow after tax: tax leaves the income, and paying it isn't spending. */
export function flowAfterTax<T extends { month: string; income: number; expenses: number }>(
	flow: T[],
	taxes: TaxMonth[],
	contributions: number,
): T[] {
	const byMonth = new Map(taxes.map((m) => [m.month, m]));
	return flow.map((f) => {
		const m = byMonth.get(f.month);
		if (!m) return f;
		return { ...f, income: f.income - monthTax(m, contributions), expenses: f.expenses - m.paid };
	});
}

type PlannedRow = { accountId: string; plan: number };

/**
 * The plan's own tax: on planned income, and the part of planned spending that pays tax. A row
 * inside another row with the same role is already in it.
 */
export function plannedTax(
	rows: { income: PlannedRow[]; expense: PlannedRow[] },
	accounts: TaxAccount[],
	contributions: number,
) {
	const { rates, payments } = taxRoles(accounts);
	const parentOf = new Map(accounts.map((a) => [a.id, a.parentId]));
	const outermost = (list: PlannedRow[], has: (id: string) => boolean) => {
		const own = list.filter((r) => has(r.accountId));
		const ids = new Set(own.map((r) => r.accountId));
		return own.filter((r) => {
			const seen = new Set<string>();
			let p = parentOf.get(r.accountId);
			while (p && !seen.has(p)) {
				if (ids.has(p)) return false;
				seen.add(p);
				p = parentOf.get(p);
			}
			return true;
		});
	};
	const taxed = outermost(rows.income, (id) => rates.has(id));
	const incomeTax = taxed.reduce((s, r) => s + (r.plan * (rates.get(r.accountId) ?? 0)) / 100, 0);
	return {
		tax: taxed.length > 0 ? incomeTax + contributions : 0,
		paid: outermost(rows.expense, (id) => payments.has(id)).reduce((s, r) => s + r.plan, 0),
	};
}
