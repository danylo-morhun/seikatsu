"use server";

import { randomBytes } from "node:crypto";
import {
	accounts,
	and,
	db,
	eq,
	isNotNull,
	kurojiCaptureKeys,
	kurojiCaptures,
	kurojiPushCards,
} from "@seikatsu/db";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { auth } from "@/auth";
import { PUSH_BANKS } from "@/features/kuroji/lib/bank-push";
import { hashCaptureKey } from "@/features/kuroji/lib/capture-intake";
import { getOwnedWorkspace, isUuid } from "@/lib/session";

type Result<T = unknown> = { error: string } | ({ success: true } & T);

async function owned(workspaceId: string) {
	const session = await auth();
	if (!session?.user?.id) return null;
	return getOwnedWorkspace(workspaceId);
}

// ── The inbox ──

export async function dismissCapture(captureId: string): Promise<Result> {
	const session = await auth();
	if (!session?.user?.id) return { error: "Unauthorized" };
	if (!isUuid(captureId)) return { error: "Payment not found" };
	const [row] = await db
		.select({ workspaceId: kurojiCaptures.workspaceId })
		.from(kurojiCaptures)
		.where(eq(kurojiCaptures.id, captureId))
		.limit(1);
	if (!row || !(await getOwnedWorkspace(row.workspaceId))) return { error: "Payment not found" };
	await db
		.update(kurojiCaptures)
		.set({ state: "dismissed" })
		.where(and(eq(kurojiCaptures.id, captureId), eq(kurojiCaptures.state, "pending")));
	revalidatePath("/kuroji", "layout");
	return { success: true };
}

// ── The Shortcut's key ──

/** A new key for the Shortcut; the old one stops working. Shown once, stored hashed. */
export async function createCaptureKey(workspaceId: string): Promise<Result<{ key: string }>> {
	if (!(await owned(workspaceId))) return { error: "Forbidden" };
	const key = `kuroji_${randomBytes(32).toString("base64url")}`;
	await db
		.insert(kurojiCaptureKeys)
		.values({ workspaceId, keyHash: hashCaptureKey(key) })
		.onConflictDoUpdate({
			target: kurojiCaptureKeys.workspaceId,
			set: { keyHash: hashCaptureKey(key), createdAt: new Date(), lastUsedAt: null },
		});
	revalidatePath("/settings/kuroji");
	return { success: true, key };
}

export async function deleteCaptureKey(workspaceId: string): Promise<Result> {
	if (!(await owned(workspaceId))) return { error: "Forbidden" };
	await db.delete(kurojiCaptureKeys).where(eq(kurojiCaptureKeys.workspaceId, workspaceId));
	revalidatePath("/settings/kuroji");
	return { success: true };
}

// ── Bank notifications ──

const pushAccountSchema = z.object({
	bank: z.enum(PUSH_BANKS.map((b) => b.id)),
	accountId: z.uuid().nullable(),
});

/** Where a bank's notifications post to; null turns them off. */
export async function setPushAccount(
	workspaceId: string,
	input: z.infer<typeof pushAccountSchema>,
): Promise<Result> {
	if (!(await owned(workspaceId))) return { error: "Forbidden" };
	const parsed = pushAccountSchema.safeParse(input);
	if (!parsed.success) return { error: "Invalid account" };
	const { bank, accountId } = parsed.data;
	if (accountId) {
		const [account] = await db
			.select({ type: accounts.type })
			.from(accounts)
			.where(and(eq(accounts.id, accountId), eq(accounts.workspaceId, workspaceId)))
			.limit(1);
		if (account?.type !== "ASSET") return { error: "Account not found" };
	}
	await db.transaction(async (tx) => {
		await tx
			.delete(kurojiPushCards)
			.where(
				and(
					eq(kurojiPushCards.workspaceId, workspaceId),
					eq(kurojiPushCards.bank, bank),
					isNotNull(kurojiPushCards.accountId),
				),
			);
		if (accountId) await tx.insert(kurojiPushCards).values({ workspaceId, bank, accountId });
	});
	revalidatePath("/settings/kuroji");
	revalidatePath("/kuroji", "layout");
	return { success: true };
}
