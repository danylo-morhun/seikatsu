"use server";

import { accounts, and, db, eq, kurojiBinance } from "@seikatsu/db";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { keyProblem, keyRestrictions } from "@/features/kuroji/lib/binance";
import { syncBinance } from "@/features/kuroji/lib/binance-sync";
import { revalidateShell } from "@/lib/revalidate";
import { seal } from "@/lib/seal";
import { getOwnedWorkspace } from "@/lib/session";

type Result<T = unknown> = { error: string } | ({ success: true } & T);

const key = z.string().trim().min(10, "Paste the whole key").max(200);
const connectSchema = z.object({ accountId: z.uuid(), apiKey: key, apiSecret: key });

const refresh = () => {
	revalidatePath("/kuroji", "layout");
	revalidatePath("/settings/kuroji");
	revalidateShell();
};

/** Keeps the key only if all it can do is read. What came before now isn't imported. */
export async function connectBinance(
	workspaceId: string,
	input: z.input<typeof connectSchema>,
): Promise<Result> {
	const ws = await getOwnedWorkspace(workspaceId);
	if (!ws) return { error: "Forbidden" };
	const parsed = connectSchema.safeParse(input);
	if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid key" };
	const { accountId, apiKey, apiSecret } = parsed.data;
	const [account] = await db
		.select({ type: accounts.type, currency: accounts.currency })
		.from(accounts)
		.where(and(eq(accounts.id, accountId), eq(accounts.workspaceId, ws.id)))
		.limit(1);
	if (account?.type !== "ASSET" || account.currency !== "USD")
		return { error: "Pick an asset account in USD" };
	try {
		const problem = keyProblem(await keyRestrictions({ apiKey, apiSecret }));
		if (problem) return { error: problem };
	} catch (e) {
		return { error: e instanceof Error ? e.message : "Binance didn't answer" };
	}
	const values = {
		accountId,
		apiKey: seal(apiKey),
		apiSecret: seal(apiSecret),
		since: new Date(),
		balance: null,
		lastSyncedAt: null,
		lastError: null,
	};
	const [connection] = await db
		.insert(kurojiBinance)
		.values({ workspaceId: ws.id, ...values })
		.onConflictDoUpdate({ target: kurojiBinance.workspaceId, set: values })
		.returning();
	// The first sync shows whether every part of the key works; its error is kept on the row.
	await syncBinance(connection).catch(() => null);
	refresh();
	return { success: true };
}

export async function syncBinanceNow(workspaceId: string): Promise<Result<{ imported: number }>> {
	const ws = await getOwnedWorkspace(workspaceId);
	if (!ws) return { error: "Forbidden" };
	const [connection] = await db
		.select()
		.from(kurojiBinance)
		.where(eq(kurojiBinance.workspaceId, ws.id));
	if (!connection) return { error: "Binance isn't connected" };
	try {
		return { success: true, ...(await syncBinance(connection)) };
	} catch (e) {
		return { error: e instanceof Error ? e.message : "Sync failed" };
	} finally {
		refresh();
	}
}

/** Forgets the key. What was imported stays. */
export async function disconnectBinance(workspaceId: string): Promise<Result> {
	const ws = await getOwnedWorkspace(workspaceId);
	if (!ws) return { error: "Forbidden" };
	await db.delete(kurojiBinance).where(eq(kurojiBinance.workspaceId, ws.id));
	refresh();
	return { success: true };
}
