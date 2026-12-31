"use server";

import { z } from "zod";
import { PUSH_BANKS } from "@/features/kuroji/lib/bank-push";
import { CURRENCIES } from "@/features/kuroji/lib/constants";
import { getRates } from "@/features/kuroji/lib/exchange-rates";
import * as locked from "@/features/kuroji/lib/locked";
import { getCurrentWorkspace } from "@/lib/session";
import { getUserToday } from "@/lib/timezone";

// Everything past the PIN takes the pass it gave and returns the accounts anew: nothing here is
// part of a page, so there is no page to revalidate.

type Opened = {
	success: true;
	pass: string;
	accounts: locked.LockedAccount[];
	baseCurrency: string;
	/** All that is owed, in the base currency; null when a rate is missing. */
	owed: number | null;
	/** Categories whose transactions can pay a debt off. */
	categories: { id: string; name: string }[];
};
type Result = { error: string; locked?: boolean } | Opened;

const LOCKED = { error: "Locked again. Enter the PIN.", locked: true };

const accountSchema = z.object({
	kind: z.enum(["credit", "debt"]),
	name: z.string().trim().min(1, "Name required").max(60),
	currency: z.enum(CURRENCIES),
	balance: z.number().finite().min(-1e12).max(1e12),
	pushBank: z.enum(PUSH_BANKS.map((b) => b.id)).nullable(),
	dueDay: z.number().int().min(1).max(31).nullable(),
	dueAmount: z.number().positive().max(1e12).nullable(),
	linkedAccountId: z.uuid().nullable(),
});
const entrySchema = z.object({
	accountId: z.uuid(),
	date: z.iso.date(),
	amount: z
		.number()
		.finite()
		.min(-1e12)
		.max(1e12)
		.refine((n) => n !== 0, "Enter an amount"),
	description: z.string().trim().max(200),
});

async function opened(ws: { id: string; baseCurrency: string }, pass: string): Promise<Opened> {
	const [accounts, categories] = await Promise.all([
		locked.lockedAccounts(ws.id),
		locked.linkChoices(ws.id),
	]);
	const owing = accounts.filter((a) => a.balance < 0);
	const rates = await getRates(
		owing.map((a) => a.currency).filter((c) => c !== ws.baseCurrency),
		ws.baseCurrency,
		await getUserToday(),
	);
	const rateOf = (c: string) => (c === ws.baseCurrency ? 1 : rates.get(c));
	const owed = owing.some((a) => rateOf(a.currency) == null)
		? null
		: owing.reduce((s, a) => s - a.balance * (rateOf(a.currency) ?? 0), 0);
	return { success: true, pass, accounts, baseCurrency: ws.baseCurrency, owed, categories };
}

/** The workspace, when the caller is signed in and the pass is good. */
async function openWorkspace(pass: string) {
	const ws = await getCurrentWorkspace();
	return ws && (await locked.passOpens(ws.id, String(pass))) ? ws : null;
}

export async function getLockState(): Promise<{ error: string } | { success: true; set: boolean }> {
	const ws = await getCurrentWorkspace();
	if (!ws) return { error: "Unauthorized" };
	return { success: true, set: await locked.hasPin(ws.id) };
}

export async function choosePin(pin: string): Promise<Result> {
	const ws = await getCurrentWorkspace();
	if (!ws) return { error: "Unauthorized" };
	const result = await locked.createPin(ws.id, String(pin));
	return "error" in result ? result : opened(ws, result.pass);
}

export async function unlock(pin: string): Promise<Result> {
	const ws = await getCurrentWorkspace();
	if (!ws) return { error: "Unauthorized" };
	const result = await locked.enterPin(ws.id, String(pin));
	return "error" in result ? result : opened(ws, result.pass);
}

export async function saveLockedAccount(
	pass: string,
	id: string | null,
	input: locked.LockedAccountInput,
): Promise<Result> {
	const ws = await openWorkspace(pass);
	if (!ws) return LOCKED;
	const parsed = accountSchema.safeParse(input);
	if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid account" };
	if (id !== null && !z.uuid().safeParse(id).success) return { error: "Account not found" };
	const saved = await locked.saveLockedAccount(ws.id, id, parsed.data);
	return saved ? opened(ws, pass) : { error: "Account not found" };
}

export async function deleteLockedAccount(pass: string, id: string): Promise<Result> {
	const ws = await openWorkspace(pass);
	if (!ws) return LOCKED;
	if (!z.uuid().safeParse(id).success) return { error: "Account not found" };
	await locked.deleteLockedAccount(ws.id, id);
	return opened(ws, pass);
}

export async function addLockedEntry(
	pass: string,
	entry: z.input<typeof entrySchema>,
): Promise<Result> {
	const ws = await openWorkspace(pass);
	if (!ws) return LOCKED;
	const parsed = entrySchema.safeParse(entry);
	if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid entry" };
	const added = await locked.addLockedEntry(ws.id, parsed.data);
	return added ? opened(ws, pass) : { error: "Account not found" };
}

export async function removeLockedEntry(pass: string, id: string): Promise<Result> {
	const ws = await openWorkspace(pass);
	if (!ws) return LOCKED;
	if (!z.uuid().safeParse(id).success) return { error: "Entry not found" };
	const removed = await locked.removeLockedEntry(ws.id, id);
	return removed ? opened(ws, pass) : { error: "Entry not found" };
}
