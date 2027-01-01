import * as schema from "@seikatsu/db/schema";
import { createTestDb } from "@seikatsu/db/test-utils";
import * as ops from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

let testDb: Awaited<ReturnType<typeof createTestDb>>;
let userId = "user-1";

vi.mock("@/auth", () => ({ auth: vi.fn(async () => ({ user: { id: userId } })) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));
vi.mock("next/headers", () => ({
	cookies: async () => ({ get: () => undefined }),
	headers: async () => new Headers(),
}));
vi.mock("@/features/kuroji/actions/exchange-rates", () => ({ getRate: vi.fn(async () => 1) }));
vi.mock("@seikatsu/db", async () => ({
	...schema,
	...ops,
	get db() {
		return testDb;
	},
}));

const { kurojiTools } = await import("./kuroji");

async function seed() {
	const [ws] = await testDb
		.insert(schema.workspaces)
		.values({ userId: "user-1", name: "Test", baseCurrency: "PLN" })
		.returning();
	const [wallet, food] = await testDb
		.insert(schema.accounts)
		.values([
			{ workspaceId: ws.id, name: "Wallet", type: "ASSET", currency: "PLN" },
			{ workspaceId: ws.id, name: "Food", type: "EXPENSE", currency: "PLN" },
		])
		.returning();
	const [txn] = await testDb
		.insert(schema.transactions)
		.values({ workspaceId: ws.id, date: "2026-12-26", description: "Shop" })
		.returning();
	const entry = { transactionId: txn.id, currency: "PLN" };
	await testDb.insert(schema.transactionEntries).values([
		{ ...entry, accountId: wallet.id, amount: "-10", baseAmount: "-10" },
		{ ...entry, accountId: food.id, amount: "10", baseAmount: "10" },
	]);
	const [payment] = await testDb
		.insert(schema.kurojiCaptures)
		.values({ workspaceId: ws.id, amount: "10", currency: "PLN", merchant: "Shop" })
		.returning();
	const run = (name: string, args: object = {}) => {
		const def = kurojiTools.find((t) => t.name === name);
		if (!def) throw new Error(`No tool ${name}`);
		return def.run(args as never, { ws: ws as never, today: "2026-12-30" });
	};
	return { txn, payment, run };
}

describe("clearing up over MCP", () => {
	beforeAll(async () => {
		testDb = await createTestDb();
	}, 30_000);
	beforeEach(async () => {
		userId = "user-1";
		await testDb.delete(schema.transactions);
		await testDb.delete(schema.workspaces);
	});

	it("deletes a transaction with both its entries", async () => {
		const { txn, run } = await seed();
		expect(await run("kuroji_delete_transaction", { transactionId: txn.id })).toEqual({
			success: true,
		});
		expect(await testDb.select().from(schema.transactions)).toEqual([]);
		expect(await testDb.select().from(schema.transactionEntries)).toEqual([]);
	});

	it("renames a transaction and leaves its entries", async () => {
		const { txn, run } = await seed();
		const before = await testDb.select().from(schema.transactionEntries);
		expect(
			await run("kuroji_rename_transaction", { transactionId: txn.id, description: "Żabka" }),
		).toEqual({ success: true });
		const [row] = await testDb.select().from(schema.transactions);
		expect(row.description).toBe("Żabka");
		expect(await testDb.select().from(schema.transactionEntries)).toEqual(before);
	});

	it("lists a waiting payment and dismisses it, transactions untouched", async () => {
		const { payment, run } = await seed();
		expect(await run("kuroji_inbox")).toMatchObject([
			{ id: payment.id, merchant: "Shop", amount: 10, currency: "PLN" },
		]);
		expect(await run("kuroji_dismiss_payment", { paymentId: payment.id })).toEqual({
			success: true,
		});
		expect(await run("kuroji_inbox")).toEqual([]);
		expect(await testDb.select().from(schema.transactions)).toHaveLength(1);
	});

	it("refuses another user's transaction and payment", async () => {
		const { txn, payment, run } = await seed();
		userId = "user-2";
		expect(await run("kuroji_delete_transaction", { transactionId: txn.id })).toHaveProperty(
			"error",
		);
		expect(
			await run("kuroji_rename_transaction", { transactionId: txn.id, description: "Mine" }),
		).toHaveProperty("error");
		expect(await run("kuroji_dismiss_payment", { paymentId: payment.id })).toHaveProperty("error");
		expect(await testDb.select().from(schema.transactions)).toHaveLength(1);
		const [row] = await testDb.select().from(schema.kurojiCaptures);
		expect(row.state).toBe("pending");
	});
});
