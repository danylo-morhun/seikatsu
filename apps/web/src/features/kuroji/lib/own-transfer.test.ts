import * as schema from "@seikatsu/db/schema";
import { createTestDb } from "@seikatsu/db/test-utils";
import * as ops from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { insertImported } from "./import-core";
import type { Counterparty } from "./own-transfer";

let testDb: Awaited<ReturnType<typeof createTestDb>>;

vi.mock("./exchange-rates", () => ({
	getExchangeRate: vi.fn(async () => 4.3),
	getRate: vi.fn(async () => 4.3),
}));
vi.mock("@seikatsu/db", async () => ({
	...schema,
	...ops,
	get db() {
		return testDb;
	},
}));

let ids: Record<"ws" | "personal" | "business" | "euro" | "out" | "in", string>;

async function seed() {
	const [ws] = await testDb
		.insert(schema.workspaces)
		.values({ userId: "user-1", name: "Test", baseCurrency: "PLN" })
		.returning();
	const make = async (name: string, type: "ASSET" | "EXPENSE" | "INCOME", currency = "PLN") => {
		const [a] = await testDb
			.insert(schema.accounts)
			.values({ workspaceId: ws.id, name, type, currency })
			.returning();
		return a.id;
	};
	ids = {
		ws: ws.id,
		personal: await make("Personal", "ASSET"),
		business: await make("Business", "ASSET"),
		euro: await make("Business EUR", "ASSET", "EUR"),
		out: await make("Uncategorized Expenses", "EXPENSE"),
		in: await make("Uncategorized Income", "INCOME"),
	};
}

const book = (
	account: "personal" | "business" | "euro",
	amount: number,
	externalId: string,
	extra: { date?: string; description?: string; counterparty?: Counterparty } = {},
) =>
	insertImported({
		workspaceId: ids.ws,
		externalId,
		date: extra.date ?? "2026-10-10",
		description: extra.description ?? "Transfer",
		bankAccountId: ids[account],
		counterpartId: amount > 0 ? ids.in : ids.out,
		isInflow: amount > 0,
		amount: Math.abs(amount),
		currency: account === "euro" ? "EUR" : "PLN",
		baseCurrency: "PLN",
		counterparty: extra.counterparty,
	});

const txns = () => testDb.select().from(schema.transactions);
const legs = async () =>
	(await testDb.select().from(schema.transactionEntries))
		.map((e) => ({
			account: e.accountId,
			amount: Number(e.amount),
			currency: e.currency,
			base: Number(e.baseAmount),
		}))
		.sort((a, b) => a.amount - b.amount);

describe("moves between own accounts", () => {
	beforeAll(async () => {
		testDb = await createTestDb();
	}, 30_000);
	beforeEach(async () => {
		await testDb.delete(schema.transactions);
		await testDb.delete(schema.workspaces);
		await seed();
	});

	it("both bookings become one transfer, and a second sync adds nothing", async () => {
		for (let run = 0; run < 2; run++) {
			await book("business", -500, "a");
			await book("personal", 500, "b");
		}
		expect(await txns()).toHaveLength(1);
		expect(await legs()).toEqual([
			{ account: ids.business, amount: -500, currency: "PLN", base: -500 },
			{ account: ids.personal, amount: 500, currency: "PLN", base: 500 },
		]);
	});

	it("works when the bank gives both sides one id", async () => {
		await book("business", -500, "same");
		await book("personal", 500, "same");
		expect(await txns()).toHaveLength(1);
		expect((await legs()).map((l) => l.account)).toEqual([ids.business, ids.personal]);
	});

	it("an exchange takes its value from the base currency side", async () => {
		await book("euro", -100, "a", { description: "Wymiana walut - sprzedaż EUR za PLN" });
		await book("business", 425, "b", { description: "Wymiana walut - sprzedaż EUR za PLN" });
		expect(await txns()).toHaveLength(1);
		expect(await legs()).toEqual([
			{ account: ids.euro, amount: -100, currency: "EUR", base: -425 },
			{ account: ids.business, amount: 425, currency: "PLN", base: 425 },
		]);
	});

	it("leaves a stranger's payment of the same amount alone", async () => {
		await book("business", -50, "a", { counterparty: { kind: "other" } });
		await book("personal", 50, "b", { counterparty: { kind: "other" } });
		expect(await txns()).toHaveLength(2);
	});

	it("two equal transfers stay two", async () => {
		const to = { counterparty: { kind: "own", accountId: ids.personal } } as const;
		const from = { counterparty: { kind: "own", accountId: ids.business } } as const;
		await book("business", -500, "a1", to);
		await book("business", -500, "a2", { ...to, date: "2026-10-11" });
		await book("personal", 500, "b1", from);
		await book("personal", 500, "b2", { ...from, date: "2026-10-11" });
		expect(await txns()).toHaveLength(2);
		expect((await legs()).map((l) => l.amount)).toEqual([-500, -500, 500, 500]);
		expect((await legs()).some((l) => l.account === ids.in || l.account === ids.out)).toBe(false);
	});

	it("a transfer typed by hand is confirmed by both banks", async () => {
		const [txn] = await testDb
			.insert(schema.transactions)
			.values({ workspaceId: ids.ws, date: "2026-10-10", description: "To personal" })
			.returning();
		await testDb.insert(schema.transactionEntries).values([
			{
				transactionId: txn.id,
				accountId: ids.business,
				amount: "-500",
				currency: "PLN",
				baseAmount: "-500",
			},
			{
				transactionId: txn.id,
				accountId: ids.personal,
				amount: "500",
				currency: "PLN",
				baseAmount: "500",
			},
		]);
		await book("business", -500, "a");
		await book("personal", 500, "b");
		expect(await txns()).toHaveLength(1);
		expect(await legs()).toHaveLength(2);
	});
});
