import { createHmac } from "node:crypto";
import * as schema from "@seikatsu/db/schema";
import { createTestDb } from "@seikatsu/db/test-utils";
import * as ops from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { seal } from "@/lib/seal";
import { depositMove, keyProblem, p2pMove, payMove, withdrawalMove } from "./binance";
import { syncBinance } from "./binance-sync";

let testDb: Awaited<ReturnType<typeof createTestDb>>;

vi.mock("@/lib/actor", () => ({ currentActor: () => null }));
vi.mock("./exchange-rates", () => ({
	getExchangeRate: vi.fn(async (from: string) => (from === "UAH" ? 0.1 : 4)),
	getRate: vi.fn(async () => 4),
}));
vi.mock("@seikatsu/db", async () => ({
	...schema,
	...ops,
	get db() {
		return testDb;
	},
}));

const NOW = new Date("2026-10-10T12:00:00Z");
const hoursAgo = (h: number) => NOW.getTime() - h * 3_600_000;

const SALE = {
	orderNumber: "1",
	tradeType: "SELL" as const,
	asset: "USDT",
	fiat: "UAH",
	amount: "100.00",
	totalPrice: "4000.00",
	orderStatus: "COMPLETED",
	createTime: hoursAgo(2),
	commission: "0.1",
};
const DEPOSIT = { id: "d1", amount: "500", coin: "USDT", status: 1, insertTime: hoursAgo(3) };

describe("moves", () => {
	it("a sale takes its fee on top, a purchase out of what is bought", () => {
		expect(p2pMove(SALE)).toMatchObject({
			amount: -100.1,
			fiat: { amount: 4000, currency: "UAH" },
		});
		expect(p2pMove({ ...SALE, tradeType: "BUY" })?.amount).toBeCloseTo(99.9);
	});
	it("leaves out what isn't finished and other coins", () => {
		expect(p2pMove({ ...SALE, orderStatus: "CANCELLED" })).toBeNull();
		expect(p2pMove({ ...SALE, asset: "BTC" })).toBeNull();
		expect(depositMove({ ...DEPOSIT, status: 0 })).toBeNull();
		expect(depositMove(DEPOSIT)?.amount).toBe(500);
	});
	it("reads withdrawals in UTC and Pay by its sign", () => {
		const w = { id: "w", amount: "10", transactionFee: "1", coin: "USDT", status: 6 };
		const move = withdrawalMove({ ...w, applyTime: "2026-10-09 11:12:02" });
		expect(move?.amount).toBe(-11);
		expect(move?.at.toISOString()).toBe("2026-10-09T11:12:02.000Z");
		const pay = { orderType: "PAY", transactionId: "p", transactionTime: 1, currency: "USDT" };
		expect(payMove({ ...pay, amount: "-5", receiverInfo: { name: "Shop" } })).toMatchObject({
			amount: -5,
			description: "Binance Pay Shop",
		});
	});
});

describe("keyProblem", () => {
	const good = { enableReading: true, ipRestrict: true, enableWithdrawals: false, createTime: 1 };
	it("takes only a key that reads, from one address", () => {
		expect(keyProblem(good)).toBeNull();
		expect(keyProblem({ ...good, enableWithdrawals: true })).toMatch(/more than read/);
		expect(keyProblem({ ...good, enableSomethingNew: true })).toMatch(/more than read/);
		expect(keyProblem({ ...good, ipRestrict: false })).toMatch(/IP/);
		expect(keyProblem({ ...good, enableReading: false })).toMatch(/can't read/);
	});
});

describe("syncBinance", () => {
	let api: { p2p: unknown[]; deposits: unknown[] };
	let ids: { ws: string; binance: string; bank: string };

	beforeAll(async () => {
		vi.stubEnv("AUTH_SECRET", "test-secret");
		testDb = await createTestDb();
	}, 30_000);

	beforeEach(async () => {
		await testDb.delete(schema.transactions);
		await testDb.delete(schema.workspaces);
		api = { p2p: [], deposits: [] };
		vi.stubGlobal(
			"fetch",
			vi.fn(async (input: string) => {
				const url = new URL(input);
				const [query, signature] = url.search.slice(1).split("&signature=");
				expect(signature).toBe(createHmac("sha256", "the-secret").update(query).digest("hex"));
				if (url.pathname.includes("c2c")) return Response.json({ data: api.p2p });
				if (url.pathname.includes("deposit")) return Response.json(api.deposits);
				if (url.pathname.includes("withdraw")) return Response.json([]);
				if (url.pathname.includes("pay")) return Response.json({ data: [] });
				if (url.pathname.includes("funding"))
					return Response.json([{ asset: "USDT", free: "5", locked: "1", freeze: "0" }]);
				return Response.json([]);
			}),
		);
		const [ws] = await testDb
			.insert(schema.workspaces)
			.values({ userId: "user-1", name: "Test", baseCurrency: "PLN" })
			.returning();
		const [binance, bank] = await testDb
			.insert(schema.accounts)
			.values([
				{ workspaceId: ws.id, name: "Binance", type: "ASSET", currency: "USD" },
				{ workspaceId: ws.id, name: "Bank", type: "ASSET", currency: "UAH" },
			])
			.returning();
		ids = { ws: ws.id, binance: binance.id, bank: bank.id };
		await testDb.insert(schema.kurojiBinance).values({
			workspaceId: ws.id,
			accountId: binance.id,
			apiKey: seal("the-key"),
			apiSecret: seal("the-secret"),
			since: new Date(hoursAgo(48)),
		});
	});

	const sync = async (at = NOW) => {
		const [connection] = await testDb.select().from(schema.kurojiBinance);
		return syncBinance(connection, at);
	};
	const legs = async () =>
		(await testDb.select().from(schema.transactionEntries))
			.map((e) => ({ account: e.accountId, amount: Number(e.amount), base: Number(e.baseAmount) }))
			.sort((a, b) => a.amount - b.amount);
	const TRANSFER = () => [
		{ account: ids.binance, amount: -100.1, base: -400 },
		{ account: ids.bank, amount: 4000, base: 400 },
	];

	it("a sale takes the bank's payment out of the inbox as one transfer, once", async () => {
		api.p2p = [SALE];
		await testDb.insert(schema.kurojiCaptures).values({
			workspaceId: ids.ws,
			amount: "4000",
			currency: "UAH",
			merchant: "Someone",
			isInflow: true,
			accountId: ids.bank,
			cardAmount: "4000",
			cardCurrency: "UAH",
			paidAt: new Date(hoursAgo(1.8)),
		});
		expect(await sync()).toEqual({ imported: 1 });
		expect(await sync()).toEqual({ imported: 0 });
		expect(await legs()).toEqual(TRANSFER());
		const [capture] = await testDb.select().from(schema.kurojiCaptures);
		expect(capture.state).toBe("matched");
		const [connection] = await testDb.select().from(schema.kurojiBinance);
		expect(Number(connection.balance)).toBe(6);
	});

	it("a sale the user already saved gets Binance's exact figure", async () => {
		api.p2p = [SALE];
		const [txn] = await testDb
			.insert(schema.transactions)
			.values({ workspaceId: ids.ws, date: "2026-10-10" })
			.returning();
		await testDb.insert(schema.transactionEntries).values([
			{
				transactionId: txn.id,
				accountId: ids.binance,
				amount: "-100",
				currency: "USD",
				baseAmount: "-400",
			},
			{
				transactionId: txn.id,
				accountId: ids.bank,
				amount: "4000",
				currency: "UAH",
				baseAmount: "400",
			},
		]);
		await sync();
		expect(await legs()).toEqual(TRANSFER());
	});

	it("a sale waits a day for the bank's side, then is saved without it", async () => {
		api.p2p = [SALE];
		expect(await sync()).toEqual({ imported: 0 });
		expect(await sync(new Date(NOW.getTime() + 23 * 3_600_000))).toEqual({ imported: 1 });
		expect((await legs())[0]).toMatchObject({ account: ids.binance, amount: -100.1 });
	});

	it("a deposit follows the import rules; what came before connecting is left alone", async () => {
		const [salary] = await testDb
			.insert(schema.accounts)
			.values({ workspaceId: ids.ws, name: "Salary", type: "INCOME", currency: "USD" })
			.returning();
		await testDb
			.insert(schema.bankRules)
			.values({ workspaceId: ids.ws, matchText: "binance deposit", accountId: salary.id });
		api.deposits = [DEPOSIT, { ...DEPOSIT, id: "old", insertTime: hoursAgo(60) }];
		expect(await sync()).toEqual({ imported: 1 });
		expect(await legs()).toEqual([
			{ account: salary.id, amount: -500, base: -2000 },
			{ account: ids.binance, amount: 500, base: 2000 },
		]);
	});

	it("keeps Binance's own words when it refuses", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => Response.json({ code: -2015, msg: "Invalid API-key" }, { status: 401 })),
		);
		await expect(sync()).rejects.toThrow("Invalid API-key");
		const [connection] = await testDb.select().from(schema.kurojiBinance);
		expect(connection.lastError).toBe("Invalid API-key");
	});
});
