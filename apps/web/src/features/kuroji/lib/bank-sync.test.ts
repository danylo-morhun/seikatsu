import * as schema from "@seikatsu/db/schema";
import { createTestDb } from "@seikatsu/db/test-utils";
import * as ops from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { syncConnection } from "./bank-sync";
import { accessEnd } from "./enablebanking";

let testDb: Awaited<ReturnType<typeof createTestDb>>;

vi.mock("@seikatsu/db", async () => ({
	...schema,
	...ops,
	get db() {
		return testDb;
	},
}));

vi.mock("./enablebanking", async (original) => ({
	...(await original<typeof import("./enablebanking")>()),
	getAccountBalance: vi.fn(async () => ({ amount: 90, currency: "PLN" })),
	getAccountTransactions: vi.fn(async () => [
		{
			entry_reference: "ref-1",
			transaction_amount: { amount: "10.00", currency: "PLN" },
			credit_debit_indicator: "DBIT",
			booking_date: "2026-10-20",
			creditor: { name: "Shop" },
		},
	]),
}));

async function seed(history: boolean) {
	const [ws] = await testDb
		.insert(schema.workspaces)
		.values({ userId: "user-1", name: "Test", baseCurrency: "PLN" })
		.returning();
	const [bank, salary] = await testDb
		.insert(schema.accounts)
		.values([
			{ workspaceId: ws.id, name: "Bank", type: "ASSET", currency: "PLN" },
			{ workspaceId: ws.id, name: "Salary", type: "INCOME", currency: "PLN" },
		])
		.returning();
	if (history) {
		const [txn] = await testDb
			.insert(schema.transactions)
			.values({ workspaceId: ws.id, date: "2026-10-01" })
			.returning();
		await testDb.insert(schema.transactionEntries).values([
			{
				transactionId: txn.id,
				accountId: salary.id,
				amount: "-100",
				currency: "PLN",
				baseAmount: "-100",
			},
			{
				transactionId: txn.id,
				accountId: bank.id,
				amount: "100",
				currency: "PLN",
				baseAmount: "100",
			},
		]);
	}
	const [connection] = await testDb
		.insert(schema.bankConnections)
		.values({
			workspaceId: ws.id,
			aspspName: "Bank",
			aspspCountry: "PL",
			displayName: "Bank",
			authState: "state",
			status: "LINKED",
			importFromDate: "2026-10-15",
		})
		.returning();
	await testDb
		.insert(schema.bankAccounts)
		.values({ connectionId: connection.id, accountUid: "uid", name: "Bank", accountId: bank.id });
	return { connection, bank };
}

async function balance(accountId: string) {
	const rows = await testDb
		.select()
		.from(schema.transactionEntries)
		.where(ops.eq(schema.transactionEntries.accountId, accountId));
	return rows.reduce((n, r) => n + Number(r.amount), 0);
}

describe("first sync", () => {
	beforeEach(async () => {
		testDb = await createTestDb();
	}, 30_000);

	it("an empty account starts from the bank's balance", async () => {
		const { connection, bank } = await seed(false);
		await syncConnection(connection);
		expect(await balance(bank.id)).toBe(90);
	});

	it("an account with a history isn't given its balance twice", async () => {
		const { connection, bank } = await seed(true);
		await syncConnection(connection);
		expect(await balance(bank.id)).toBe(90);
	});
});

describe("accessEnd", () => {
	const now = new Date("2026-10-01T00:00:00Z");
	it("asks for as long as the bank allows, 90 days when it doesn't say", () => {
		expect(accessEnd(180 * 86_400, now).toISOString()).toBe("2027-03-29T23:59:00.000Z");
		expect(accessEnd(undefined, now).toISOString()).toBe("2026-12-29T23:59:00.000Z");
	});
});
