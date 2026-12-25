"use server";

import { z } from "zod";
import { PUSH_BANKS } from "@/features/kuroji/lib/bank-push";
import { CURRENCIES } from "@/features/kuroji/lib/constants";
import * as locked from "@/features/kuroji/lib/locked";
import { getCurrentWorkspace } from "@/lib/session";

// Everything past the PIN takes the pass it gave and returns the accounts anew: nothing here is
// part of a page, so there is no page to revalidate.

type Opened = { success: true; pass: string; accounts: locked.LockedAccount[] };
type Result = { error: string; locked?: boolean } | Opened;

const LOCKED = { error: "Locked again. Enter the PIN.", locked: true };

const accountSchema = z.object({
	name: z.string().trim().min(1, "Name required").max(60),
	currency: z.enum(CURRENCIES),
	balance: z.number().finite().min(-1e12).max(1e12),
	pushBank: z.enum(PUSH_BANKS.map((b) => b.id)).nullable(),
	dueDay: z.number().int().min(1).max(31).nullable(),
	dueAmount: z.number().positive().max(1e12).nullable(),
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

const opened = async (workspaceId: string, pass: string): Promise<Opened> => ({
	success: true,
	pass,
	accounts: await locked.lockedAccounts(workspaceId),
});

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
	return "error" in result ? result : opened(ws.id, result.pass);
}

export async function unlock(pin: string): Promise<Result> {
	const ws = await getCurrentWorkspace();
	if (!ws) return { error: "Unauthorized" };
	const result = await locked.enterPin(ws.id, String(pin));
	return "error" in result ? result : opened(ws.id, result.pass);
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
	const { pushBank } = parsed.data;
	// A new follower starts from what the bank last said.
	const known = !id && pushBank ? await locked.pushedBalance(ws.id, pushBank) : null;
	const saved = await locked.saveLockedAccount(ws.id, id, {
		...parsed.data,
		balance: known ?? parsed.data.balance,
	});
	return saved ? opened(ws.id, pass) : { error: "Account not found" };
}

export async function deleteLockedAccount(pass: string, id: string): Promise<Result> {
	const ws = await openWorkspace(pass);
	if (!ws) return LOCKED;
	if (!z.uuid().safeParse(id).success) return { error: "Account not found" };
	await locked.deleteLockedAccount(ws.id, id);
	return opened(ws.id, pass);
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
	return added ? opened(ws.id, pass) : { error: "Account not found" };
}

export async function removeLockedEntry(pass: string, id: string): Promise<Result> {
	const ws = await openWorkspace(pass);
	if (!ws) return LOCKED;
	if (!z.uuid().safeParse(id).success) return { error: "Entry not found" };
	const removed = await locked.removeLockedEntry(ws.id, id);
	return removed ? opened(ws.id, pass) : { error: "Entry not found" };
}
