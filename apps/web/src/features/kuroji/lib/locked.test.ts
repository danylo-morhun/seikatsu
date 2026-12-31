import * as schema from "@seikatsu/db/schema";
import { createTestDb } from "@seikatsu/db/test-utils";
import * as ops from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import * as locked from "./locked";
import { recordPush } from "./push-intake";

let testDb: Awaited<ReturnType<typeof createTestDb>>;

vi.mock("@/lib/actor", () => ({ currentActor: () => null }));
vi.mock("./exchange-rates", () => ({ getExchangeRate: vi.fn(async () => 1) }));
vi.mock("@seikatsu/db", async () => ({
	...schema,
	...ops,
	get db() {
		return testDb;
	},
}));

const PIN = "280461";
const NOW = new Date("2026-10-10T12:00:00Z");
const later = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);
const CARD = {
	kind: "credit" as const,
	linkedAccountId: null,
	name: "Card",
	currency: "UAH",
	balance: -1000,
	pushBank: null,
	dueDay: 31,
	dueAmount: 100,
};

const makeWorkspace = async (userId: string) => {
	const [ws] = await testDb
		.insert(schema.workspaces)
		.values({ userId, name: "Test", baseCurrency: "PLN" })
		.returning();
	return ws;
};
const passOf = (r: { error: string } | { pass: string }) => ("pass" in r ? r.pass : "");

describe("locked accounts", () => {
	let ws: Awaited<ReturnType<typeof makeWorkspace>>;

	beforeAll(async () => {
		vi.stubEnv("AUTH_SECRET", "test-secret");
		testDb = await createTestDb();
	}, 30_000);
	beforeEach(async () => {
		await testDb.delete(schema.transactions);
		await testDb.delete(schema.workspaces);
		ws = await makeWorkspace("user-1");
	});

	it("refuses PINs that are guessed first", () => {
		for (const pin of ["12345", "abcdef", "000000", "123456", "654321"])
			expect(locked.pinError(pin)).not.toBeNull();
		expect(locked.pinError(PIN)).toBeNull();
	});

	it("a pass opens only its own workspace, and only for ten minutes", async () => {
		const pass = passOf(await locked.createPin(ws.id, PIN, NOW));
		const other = await makeWorkspace("user-2");
		await locked.createPin(other.id, PIN, NOW);
		expect(await locked.passOpens(ws.id, pass, later(9))).toBe(true);
		expect(await locked.passOpens(ws.id, pass, later(11))).toBe(false);
		expect(await locked.passOpens(other.id, pass, NOW)).toBe(false);
		// The end moved by hand.
		const mac = pass.split(".")[1];
		expect(await locked.passOpens(ws.id, `${later(60).getTime()}.${mac}`, NOW)).toBe(false);
		expect(await locked.passOpens(ws.id, "", NOW)).toBe(false);
	});

	it("the first PIN can't be replaced by choosing another", async () => {
		await locked.createPin(ws.id, PIN, NOW);
		expect(await locked.createPin(ws.id, "950318", NOW)).toEqual({ error: "Wrong PIN" });
		expect(passOf(await locked.enterPin(ws.id, PIN, NOW))).not.toBe("");
	});

	it("five wrong PINs close it, even for the right one, each time for longer", async () => {
		await locked.createPin(ws.id, PIN, NOW);
		const wrong = (at: Date) => locked.enterPin(ws.id, "111222", at);
		for (let i = 0; i < 4; i++) expect(await wrong(NOW)).toEqual({ error: "Wrong PIN" });
		expect(await wrong(NOW)).toEqual({ error: "Too many tries. Wait 15 min." });
		expect(await locked.enterPin(ws.id, PIN, later(14))).toHaveProperty("error");
		for (let i = 0; i < 4; i++) await wrong(later(16));
		expect(await wrong(later(16))).toEqual({ error: "Too many tries. Wait 30 min." });
		expect(await locked.enterPin(ws.id, PIN, later(47))).toHaveProperty("pass");
		// Each try hashes the PIN, slowly on purpose.
	}, 30_000);

	it("a payment moves the balance, and taking it back returns it", async () => {
		await locked.saveLockedAccount(ws.id, null, CARD);
		const [account] = await locked.lockedAccounts(ws.id);
		const payment = {
			accountId: account.id,
			date: "2026-10-10",
			amount: 250.5,
			description: "",
		};
		const other = await makeWorkspace("user-2");
		expect(await locked.addLockedEntry(other.id, payment)).toBe(false);
		await locked.addLockedEntry(ws.id, payment);
		const [paid] = await locked.lockedAccounts(ws.id);
		expect(paid.balance).toBe(-749.5);
		expect(await locked.removeLockedEntry(other.id, paid.entries[0].id)).toBe(false);
		await locked.removeLockedEntry(ws.id, paid.entries[0].id);
		expect((await locked.lockedAccounts(ws.id))[0]).toMatchObject({ balance: -1000, entries: [] });
	});

	it("follows the pushes of a card with no account", async () => {
		const [main] = await testDb
			.insert(schema.accounts)
			.values({ workspaceId: ws.id, name: "Main", type: "ASSET", currency: "UAH" })
			.returning();
		await testDb
			.insert(schema.kurojiPushCards)
			.values({ workspaceId: ws.id, bank: "abank", accountId: main.id });
		await locked.saveLockedAccount(ws.id, null, { ...CARD, pushBank: "abank" });
		const push = " +5.00 ₴\nЗi своєї картки\nБаланс: -900.00 ₴";
		await recordPush(ws, "abank", push, NOW);
		await recordPush(ws, "abank", push, NOW); // sent twice
		const read = async () => (await locked.lockedAccounts(ws.id))[0];
		expect((await read()).balance).toBe(-995); // the change, not the bank's own figure
		await recordPush(ws, "abank", " +20.00 ₴\nЗi своєї картки\nБаланс: -880.00 ₴", NOW);
		expect((await read()).balance).toBe(-975);
		expect((await read()).entries.map((e) => e.amount).sort((a, b) => a - b)).toEqual([5, 20]);
	});

	it("transactions in the linked category pay a debt off, and only later ones", async () => {
		const [category, wallet] = await testDb
			.insert(schema.accounts)
			.values([
				{ workspaceId: ws.id, name: "Friend", type: "EXPENSE", currency: "PLN" },
				{ workspaceId: ws.id, name: "Wallet", type: "ASSET", currency: "PLN" },
			])
			.returning();
		const pay = async (amount: number, createdAt: Date) => {
			const [t] = await testDb
				.insert(schema.transactions)
				.values({ workspaceId: ws.id, date: "2026-11-28", createdAt })
				.returning();
			const entry = { transactionId: t.id, currency: "PLN" };
			await testDb.insert(schema.transactionEntries).values([
				{ ...entry, accountId: category.id, amount: `${amount}`, baseAmount: `${amount}` },
				{ ...entry, accountId: wallet.id, amount: `${-amount}`, baseAmount: `${-amount}` },
			]);
			return t.id;
		};
		const debt = {
			...CARD,
			kind: "debt" as const,
			currency: "PLN",
			linkedAccountId: category.id,
		};
		const read = async () => (await locked.lockedAccounts(ws.id))[0];
		const soon = () => new Date(Date.now() + 60_000);

		await pay(70, new Date(Date.now() - 60_000));
		expect(await locked.saveLockedAccount(ws.id, null, debt)).toBe(true);
		expect((await read()).balance).toBe(-1000);
		const paid = await pay(300, soon());
		expect(await read()).toMatchObject({ balance: -700, entries: [{ amount: 300, linked: true }] });
		expect(await locked.lockedDue(ws.id, "2026-11-30")).toEqual([]);

		// A new name keeps the count; deleting the transaction takes its payment back.
		await locked.saveLockedAccount(ws.id, (await read()).id, {
			...debt,
			name: "New",
			balance: -700,
		});
		expect((await read()).balance).toBe(-700);
		await testDb.delete(schema.transactions).where(ops.eq(schema.transactions.id, paid));
		expect((await read()).balance).toBe(-1000);

		// Another user's category, or one counted in another currency, can't be linked.
		const other = await makeWorkspace("user-2");
		expect(await locked.saveLockedAccount(other.id, null, debt)).toBe(false);
		expect(await locked.saveLockedAccount(ws.id, null, { ...debt, currency: "UAH" })).toBe(false);
	});

	it("reminds three days ahead and on the day, unless paid", async () => {
		await locked.saveLockedAccount(ws.id, null, CARD);
		const days = async (day: string) => (await locked.lockedDue(ws.id, day)).map((d) => d.daysLeft);
		expect(await days("2026-11-27")).toEqual([3]); // the 31st, in a month of 30 days
		expect(await days("2026-11-30")).toEqual([0]);
		expect(await days("2026-11-29")).toEqual([]);
		const [account] = await locked.lockedAccounts(ws.id);
		await locked.addLockedEntry(ws.id, {
			accountId: account.id,
			date: "2026-11-28",
			amount: 100,
			description: "",
		});
		expect(await days("2026-11-30")).toEqual([]);
		expect(await days("2026-12-31")).toEqual([0]);
	});
});
