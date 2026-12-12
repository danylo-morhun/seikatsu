import {
	accounts,
	and,
	db,
	eq,
	hoshiiItems,
	isNull,
	lte,
	ne,
	notificationPrefs,
	recurringTransactions,
	workspaces,
} from "@seikatsu/db";
import * as Sentry from "@sentry/nextjs";
import { type NextRequest, NextResponse } from "next/server";
import { getExchangeRate } from "@/features/kuroji/lib/exchange-rates";
import { generateDueForWorkspace } from "@/features/kuroji/lib/recurring-runner";
import { archiveFinishedCards } from "@/features/seiryu/lib/auto-archive";
import { catchUpRepeats } from "@/features/seiryu/lib/catch-up";
import { pruneOldRows } from "@/lib/retention";
import { dayIn } from "@/lib/timezone";

// Daily at 00:15 UTC (deploy/vps/sk-cron-recurring.timer): materializes recurring transactions due today, stores
// today's exchange rates (so page renders never have to), clears week-old finished Seiryu
// cards into the archive and moves late repeating cards to their latest step. Guarded by CRON_SECRET.
export async function GET(req: NextRequest) {
	const secret = process.env.CRON_SECRET;
	if (!secret) {
		return NextResponse.json({ error: "CRON_SECRET not configured" }, { status: 500 });
	}
	if (req.headers.get("authorization") !== `Bearer ${secret}`) {
		return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
	}

	const today = new Date().toISOString().slice(0, 10);
	// Each workspace runs up to its own day (the zone saved with its notification settings).
	const due = await db
		.selectDistinct({
			id: workspaces.id,
			baseCurrency: workspaces.baseCurrency,
			timeZone: notificationPrefs.timeZone,
		})
		.from(recurringTransactions)
		.innerJoin(workspaces, eq(recurringTransactions.workspaceId, workspaces.id))
		.leftJoin(notificationPrefs, eq(notificationPrefs.workspaceId, workspaces.id))
		.where(
			and(eq(recurringTransactions.isActive, true), lte(recurringTransactions.nextDate, today)),
		);

	let generated = 0;
	const failures: { id: string; error: string }[] = [];
	for (const ws of due) {
		try {
			const day = safeDay(ws.timeZone);
			generated += (await generateDueForWorkspace(ws, day)).generated;
		} catch (e) {
			Sentry.captureException(e, { tags: { cron: "recurring" } });
			failures.push({ id: ws.id, error: e instanceof Error ? e.message : "unknown" });
		}
	}

	const rates = await warmRates(today);
	// Finished Seiryu cards older than a week leave the board for the archive.
	const archivedCards = await archiveFinishedCards(today).catch((e: unknown) => {
		Sentry.captureException(e, { tags: { cron: "seiryu-archive" } });
		return -1;
	});
	// Repeating cards left undone move to their latest step instead of piling up as late.
	const caughtUpCards = await catchUpRepeats().catch((e: unknown) => {
		Sentry.captureException(e, { tags: { cron: "seiryu-catch-up" } });
		return -1;
	});
	// Same daily slot: old outbox receipts, send-once keys and stale MCP rows go.
	const pruned = await pruneOldRows();
	return NextResponse.json({
		workspaces: due.length,
		generated,
		failures,
		rates,
		pruned,
		archivedCards,
		caughtUpCards,
	});
}

/** Stores today's rate for each foreign currency in use (open accounts, wants). */
async function warmRates(today: string) {
	const [inAccounts, inWants] = await Promise.all([
		db
			.selectDistinct({ from: accounts.currency, to: workspaces.baseCurrency })
			.from(accounts)
			.innerJoin(workspaces, eq(accounts.workspaceId, workspaces.id))
			.where(and(isNull(accounts.archivedAt), ne(accounts.currency, workspaces.baseCurrency))),
		db
			.selectDistinct({ from: hoshiiItems.currency, to: workspaces.baseCurrency })
			.from(hoshiiItems)
			.innerJoin(workspaces, eq(hoshiiItems.workspaceId, workspaces.id))
			.where(ne(hoshiiItems.currency, workspaces.baseCurrency)),
	]);
	const pairs = new Map([...inAccounts, ...inWants].map((p) => [`${p.from}>${p.to}`, p]));
	const results = await Promise.allSettled(
		[...pairs.values()].map((p) => getExchangeRate(p.from, p.to, today)),
	);
	return { pairs: pairs.size, failed: results.filter((r) => r.status === "rejected").length };
}

/** The workspace's day; a zone the runtime doesn't know falls back to UTC. */
function safeDay(timeZone: string | null) {
	try {
		return dayIn(timeZone ?? "UTC");
	} catch {
		return dayIn("UTC");
	}
}
