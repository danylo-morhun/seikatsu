import { describe, expect, it } from "vitest";
import {
	flowAfterTax,
	plannedTax,
	sumTaxes,
	type TaxAccount,
	taxRoles,
	taxToSetAside,
	within,
} from "./tax";

const acc = (a: Partial<TaxAccount> & Pick<TaxAccount, "id" | "type">): TaxAccount => ({
	parentId: null,
	hidden: false,
	taxRate: null,
	paysTax: false,
	...a,
});
const month = (taxedIncome: number, paid = 0) => ({
	month: "2026-10",
	taxedIncome,
	incomeTax: taxedIncome / 10,
	paid,
});

describe("taxRoles", () => {
	it("sub-accounts take the parent's role unless they have their own", () => {
		const { rates, payments } = taxRoles([
			acc({ id: "salary", type: "INCOME", taxRate: 10 }),
			acc({ id: "job", type: "INCOME", parentId: "salary" }),
			acc({ id: "untaxed", type: "INCOME", parentId: "salary", taxRate: 0 }),
			acc({ id: "secret", type: "INCOME", parentId: "salary", hidden: true }),
			acc({ id: "taxes", type: "EXPENSE", paysTax: true }),
			acc({ id: "social", type: "EXPENSE", parentId: "taxes" }),
			acc({ id: "food", type: "EXPENSE" }),
		]);
		expect([...rates.keys()]).toEqual(["salary", "job"]);
		expect([...payments]).toEqual(["taxes", "social"]);
	});
});

describe("taxes of a period", () => {
	it("contributions are due once per month with taxed income", () => {
		expect(sumTaxes([month(1000), month(0), month(2000, 50)], 100)).toEqual({
			tax: 500,
			paid: 50,
		});
	});

	it("sets aside what isn't paid, and nothing once the month is settled", () => {
		expect(taxToSetAside(undefined, month(1000), 100)).toBe(200);
		expect(taxToSetAside(undefined, month(1000, 50), 100)).toBe(150);
		expect(taxToSetAside(undefined, month(1000, 180), 100)).toBe(0);
		expect(taxToSetAside(undefined, undefined, 100)).toBe(0);
	});

	it("carries an unpaid month into the next one", () => {
		expect(taxToSetAside(month(1000), undefined, 100)).toBe(200);
		expect(taxToSetAside(month(1000), month(0, 200), 100)).toBe(0);
		expect(taxToSetAside(month(1000), month(1000, 200), 100)).toBe(200);
		expect(taxToSetAside(month(1000, 200), month(1000), 100)).toBe(200);
	});
});

describe("plannedTax", () => {
	it("counts a row inside another with the same role once", () => {
		const accounts = [
			acc({ id: "salary", type: "INCOME", taxRate: 10 }),
			acc({ id: "job", type: "INCOME", parentId: "salary" }),
			acc({ id: "taxes", type: "EXPENSE", paysTax: true }),
			acc({ id: "social", type: "EXPENSE", parentId: "taxes" }),
			acc({ id: "food", type: "EXPENSE" }),
		];
		const rows = {
			income: [
				{ accountId: "salary", plan: 1000 },
				{ accountId: "job", plan: 600 },
			],
			expense: [
				{ accountId: "taxes", plan: 200 },
				{ accountId: "social", plan: 100 },
				{ accountId: "food", plan: 300 },
			],
		};
		expect(plannedTax(rows, accounts, 100)).toEqual({ tax: 200, paid: 200 });
		expect(plannedTax({ income: [], expense: rows.expense }, accounts, 100).tax).toBe(0);
	});
});

describe("within", () => {
	it("takes the accounts themselves and everything under them", () => {
		const accounts = [
			{ id: "salary", parentId: null },
			{ id: "job", parentId: "salary" },
			{ id: "gifts", parentId: null },
		];
		expect([...within(accounts, new Set(["salary"]))]).toEqual(["salary", "job"]);
	});
});

describe("flowAfterTax", () => {
	it("takes the tax out of income and its payment out of spending", () => {
		const flow = [
			{ month: "2026-09", income: 500, expenses: 400 },
			{ month: "2026-10", income: 1000, expenses: 700 },
		];
		expect(flowAfterTax(flow, [month(1000, 150)], 100)).toEqual([
			flow[0],
			{ month: "2026-10", income: 800, expenses: 550 },
		]);
	});
});
