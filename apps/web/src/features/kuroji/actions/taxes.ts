"use server";

import { accounts, and, db, eq, inArray, workspaces } from "@seikatsu/db";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { revalidateShell } from "@/lib/revalidate";
import { getOwnedWorkspace } from "@/lib/session";

const schema = z.object({
	contributions: z.number().min(0).max(1e9).nullable(),
	rates: z
		.array(z.object({ accountId: z.uuid(), rate: z.number().min(0).max(100).nullable() }))
		.max(200),
	paymentIds: z.array(z.uuid()).max(200),
});

/** Saves all tax settings: `rates` are the ones to change, `paymentIds` every paying category. */
export async function saveTaxes(
	workspaceId: string,
	input: z.input<typeof schema>,
): Promise<{ error: string } | { success: true }> {
	const ws = await getOwnedWorkspace(workspaceId);
	if (!ws) return { error: "Forbidden" };
	const parsed = schema.safeParse(input);
	if (!parsed.success) return { error: "A rate is 0 to 100, and an amount can't be negative" };
	const { contributions, rates } = parsed.data;
	const paymentIds = [...new Set(parsed.data.paymentIds)];
	const rateIds = [...new Set(rates.map((r) => r.accountId))];

	// Every id must be this workspace's, and of the type its setting is for.
	const owned = await db
		.select({ id: accounts.id, type: accounts.type })
		.from(accounts)
		.where(eq(accounts.workspaceId, ws.id));
	const typeOf = new Map(owned.map((a) => [a.id, a.type]));
	if (
		rateIds.some((id) => typeOf.get(id) !== "INCOME") ||
		paymentIds.some((id) => typeOf.get(id) !== "EXPENSE")
	)
		return { error: "Account not found" };

	await db.transaction(async (tx) => {
		await tx
			.update(workspaces)
			.set({ monthlyContributions: contributions?.toFixed(4) ?? null, updatedAt: new Date() })
			.where(eq(workspaces.id, ws.id));
		for (const { accountId, rate } of rates) {
			await tx
				.update(accounts)
				.set({ taxRate: rate?.toFixed(2) ?? null })
				.where(and(eq(accounts.id, accountId), eq(accounts.workspaceId, ws.id)));
		}
		await tx.update(accounts).set({ paysTax: false }).where(eq(accounts.workspaceId, ws.id));
		if (paymentIds.length > 0)
			await tx
				.update(accounts)
				.set({ paysTax: true })
				.where(and(inArray(accounts.id, paymentIds), eq(accounts.workspaceId, ws.id)));
	});
	revalidatePath("/kuroji");
	revalidatePath("/settings/kuroji");
	revalidateShell();
	return { success: true };
}
