"use server";

// "Later" on a row with no date of its own (a card moves its own due date instead). Set-style,
// so the offline replay can run it twice.

import { and, daySnoozes, db, eq } from "@seikatsu/db";
import type { z } from "zod";
import { snoozeSchema, unsnoozeSchema } from "@/features/later/lib/schemas";
import { revalidateShell } from "@/lib/revalidate";
import { requireWorkspace } from "@/lib/session";

type Result = { error: string } | { success: true };

/** Off the list until `until`. */
export async function snoozeRow(input: z.input<typeof snoozeSchema>): Promise<Result> {
	const ws = await requireWorkspace();
	const parsed = snoozeSchema.safeParse(input);
	if (!parsed.success) return { error: "Can't put that off" };
	const { key, until } = parsed.data;
	await db
		.insert(daySnoozes)
		.values({ workspaceId: ws.id, key, until })
		.onConflictDoUpdate({ target: [daySnoozes.workspaceId, daySnoozes.key], set: { until } });
	revalidateShell();
	return { success: true };
}

/** Undo of a snooze: the row is back on today's list. */
export async function unsnoozeRow(input: z.input<typeof unsnoozeSchema>): Promise<Result> {
	const ws = await requireWorkspace();
	const parsed = unsnoozeSchema.safeParse(input);
	if (!parsed.success) return { error: "Can't bring that back" };
	await db
		.delete(daySnoozes)
		.where(and(eq(daySnoozes.workspaceId, ws.id), eq(daySnoozes.key, parsed.data.key)));
	revalidateShell();
	return { success: true };
}
