import * as schema from "@seikatsu/db/schema";
import { createTestDb } from "@seikatsu/db/test-utils";
import * as ops from "drizzle-orm";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { banksReport, joinPushCapture, pickCard, recordPush } from "./push-intake";

let testDb: Awaited<ReturnType<typeof createTestDb>>;

vi.mock("@/lib/actor", () => ({ currentActor: () => null }));
vi.mock("./exchange-rates", () => ({ getExchangeRate: vi.fn(async () => 0.09) }));
vi.mock("@seikatsu/db", async () => ({
	...schema,
	...ops,
	get db() {
		return testDb;
	},
}));

const NOW = new Date("2026-12-25T12:21:00Z");
const PLAY =
	"🏠 -30.00 PLN\nТелеком послуги sklep.example.pl\nБаланс: 4 670.37 ₴\nКурс 10.9876  ₴/PLN";
const TO_OWN = " -5.00 ₴\nНа свою картку\nБаланс: 5 000.00 ₴";
const FROM_OWN = " +5.00 ₴\nЗi своєї картки\nБаланс: -1 000.00 ₴";

async function seed() {
	const [ws] = await testDb
		.insert(schema.workspaces)
		.values({ userId: "user-1", name: "Test", baseCurrency: "PLN" })
		.returning();
	const [abank, phone, fees] = await testDb
		.insert(schema.accounts)
		.values([
			{ workspaceId: ws.id, name: "Abank UAH", type: "ASSET", currency: "UAH" },
			{ workspaceId: ws.id, name: "Subscriptions", type: "EXPENSE", currency: "PLN" },
			{ workspaceId: ws.id, name: "Bank Fees", type: "EXPENSE", currency: "PLN" },
		])
		.returning();
	await testDb
		.insert(schema.kurojiPushCards)
		.values({ workspaceId: ws.id, bank: "abank", accountId: abank.id });
	const rule = (matchText: string, accountId: string) =>
		testDb.insert(schema.bankRules).values({ workspaceId: ws.id, matchText, accountId });
	return { ws, abank, phone, fees, rule };
}

const captures = () => testDb.select().from(schema.kurojiCaptures);
const entries = () => testDb.select().from(schema.transactionEntries);

describe("pickCard", () => {
	const cards = [
		{ accountId: "main", balance: 5000 },
		{ accountId: null, balance: 500 },
	];
	it("follows the balance, whatever its sign", () => {
		const spend = { cardAmount: 100, isInflow: false };
		expect(pickCard(cards, { ...spend, balance: 4900 })).toEqual({ index: 0, duplicate: false });
		expect(pickCard(cards, { ...spend, balance: 400 })).toEqual({ index: 1, duplicate: false });
	});
	it("after a missed push, a balance below zero is the card with no account", () => {
		const spend = { cardAmount: 100, isInflow: false };
		expect(pickCard(cards, { ...spend, balance: -50 })).toEqual({ index: 1, duplicate: false });
		expect(pickCard(cards, { ...spend, balance: 1000 })).toEqual({ index: 0, duplicate: false });
	});
});

describe("recordPush", () => {
	beforeAll(async () => {
		testDb = await createTestDb();
	}, 30_000);

	afterEach(async () => {
		await testDb.delete(schema.kurojiCaptures);
		await testDb.delete(schema.transactions);
		await testDb.delete(schema.workspaces);
	});

	it("books a known payee with the bank's own figures", async () => {
		const { ws, abank, phone, rule } = await seed();
		await rule("sklep.example", phone.id);
		expect(await recordPush(ws, "abank", PLAY, NOW)).toMatchObject({ status: "booked" });
		const rows = await entries();
		expect(rows).toEqual(
			expect.arrayContaining([
				expect.objectContaining({
					accountId: abank.id,
					amount: "-329.6300",
					currency: "UAH",
					baseAmount: "-30.0000",
				}),
				expect.objectContaining({
					accountId: phone.id,
					amount: "30.0000",
					currency: "PLN",
					baseAmount: "30.0000",
				}),
			]),
		);
		expect(rows).toHaveLength(2);
		expect((await captures())[0].state).toBe("added");
	});

	it("a new payee goes to Uncategorized, and the same push twice is one payment", async () => {
		const { ws, abank } = await seed();
		expect(await recordPush(ws, "abank", PLAY, NOW)).toMatchObject({ status: "booked" });
		expect(await recordPush(ws, "abank", PLAY, NOW)).toEqual({ status: "duplicate" });
		expect(await captures()).toHaveLength(1);
		const [category] = await testDb
			.select()
			.from(schema.accounts)
			.where(ops.eq(schema.accounts.name, "Uncategorized Expenses"));
		const rows = await entries();
		expect(rows).toHaveLength(2);
		expect(rows.find((e) => e.accountId === abank.id)?.amount).toBe("-329.6300");
		expect(rows.find((e) => e.accountId === category.id)?.amount).toBe("30.0000");
	});

	it("money in books as income, from the same place as last time", async () => {
		const { ws, abank } = await seed();
		const income = async (name: string) => {
			const [a] = await testDb
				.select()
				.from(schema.accounts)
				.where(ops.eq(schema.accounts.name, name));
			return a;
		};
		const paidIn = (balance: string) => `+540.00 ₴\nФренд\nБаланс: ${balance} ₴`;
		expect(await recordPush(ws, "abank", paidIn("540.00"), NOW)).toMatchObject({
			status: "booked",
		});
		const rows = await entries();
		expect(rows.find((e) => e.accountId === abank.id)).toMatchObject({
			amount: "540.0000",
			baseAmount: "48.6000",
		});
		const fallback = await income("Uncategorized Income");
		expect(rows.find((e) => e.accountId === fallback.id)).toMatchObject({
			amount: "-48.6000",
			baseAmount: "-48.6000",
		});

		// Filed by hand since then: the next one follows it.
		const [side] = await testDb
			.insert(schema.accounts)
			.values({ workspaceId: ws.id, name: "Side jobs", type: "INCOME", currency: "PLN" })
			.returning();
		await testDb
			.update(schema.transactionEntries)
			.set({ accountId: side.id })
			.where(ops.eq(schema.transactionEntries.accountId, fallback.id));
		await recordPush(ws, "abank", paidIn("1 080.00"), NOW);
		expect((await entries()).filter((e) => e.accountId === side.id)).toHaveLength(2);
	});

	it("the Wallet's report of a card with no account leaves the inbox", async () => {
		const { ws } = await seed();
		await recordPush(ws, "abank", FROM_OWN, NOW);
		await testDb.insert(schema.kurojiCaptures).values({
			workspaceId: ws.id,
			amount: "200.0000",
			currency: "UAH",
			merchant: "Shop",
			paidAt: NOW,
		});
		const spent = "-200.00 ₴\nСільпо\nБаланс: -1 200.00 ₴";
		expect(await recordPush(ws, "abank", spent, NOW)).toEqual({ status: "ignored" });
		expect((await captures())[0].state).toBe("dismissed");
		expect(await entries()).toHaveLength(0);
	});

	it("says whether a bank reports payments here", async () => {
		const { ws } = await seed();
		expect(await banksReport(ws.id)).toBe(true);
		await testDb.delete(schema.kurojiPushCards);
		expect(await banksReport(ws.id)).toBe(false);
	});

	it("a card with no account records no payment", async () => {
		const { ws, fees, rule } = await seed();
		await rule("CC", fees.id);
		expect(await recordPush(ws, "abank", TO_OWN, NOW)).toMatchObject({ status: "booked" });
		expect(await recordPush(ws, "abank", FROM_OWN, NOW)).toEqual({ status: "ignored" });
		const spent = "-200.00 ₴\nСільпо\nБаланс: -1 200.00 ₴";
		expect(await recordPush(ws, "abank", spent, NOW)).toEqual({ status: "ignored" });
		const all = await captures();
		expect(all).toHaveLength(1);
		expect(all[0]).toMatchObject({ merchant: "CC", cardAmount: "5.0000" });
	});

	it("puts the bank's figures on the Wallet's report of the same payment", async () => {
		const { ws, abank, phone } = await seed();
		await testDb.insert(schema.kurojiCaptures).values({
			workspaceId: ws.id,
			amount: "30.0000",
			currency: "PLN",
			merchant: "Shop",
			card: "Abank",
			paidAt: NOW,
		});
		// Added by hand at an estimated rate before the bank's push came.
		const [txn] = await testDb
			.insert(schema.transactions)
			.values({ workspaceId: ws.id, date: "2026-12-25", description: "Shop" })
			.returning();
		await testDb.insert(schema.transactionEntries).values([
			{
				transactionId: txn.id,
				accountId: abank.id,
				amount: "-320",
				currency: "UAH",
				baseAmount: "-30",
			},
			{
				transactionId: txn.id,
				accountId: phone.id,
				amount: "30",
				currency: "PLN",
				baseAmount: "30",
			},
		]);
		await testDb.update(schema.kurojiCaptures).set({ state: "added", transactionId: txn.id });

		expect(await recordPush(ws, "abank", PLAY, NOW)).toMatchObject({ status: "booked" });
		expect(await captures()).toHaveLength(1);
		expect((await entries()).find((e) => e.accountId === abank.id)?.amount).toBe("-329.6300");
	});

	it("the Wallet's report after the bank's push is the same payment, once", async () => {
		const { ws } = await seed();
		await recordPush(ws, "abank", PLAY, NOW);
		const paid = { amount: 30, currency: "PLN", card: "Abank" };
		expect(await joinPushCapture(ws.id, paid, NOW)).toBe((await captures())[0].id);
		expect(await joinPushCapture(ws.id, paid, NOW)).toBeNull();
	});

	it("does nothing until an account is picked, or when the text isn't a payment", async () => {
		const { ws } = await seed();
		expect(await recordPush(ws, "abank", "Код: 1234", NOW)).toEqual({ status: "unread" });
		await testDb.delete(schema.kurojiPushCards);
		expect(await recordPush(ws, "abank", PLAY, NOW)).toEqual({ status: "off" });
	});
});
