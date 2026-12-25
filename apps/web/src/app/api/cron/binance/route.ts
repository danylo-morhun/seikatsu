import { db, kurojiBinance } from "@seikatsu/db";
import * as Sentry from "@sentry/nextjs";
import { revalidatePath } from "next/cache";
import { type NextRequest, NextResponse } from "next/server";
import { syncBinance } from "@/features/kuroji/lib/binance-sync";
import { revalidateShell } from "@/lib/revalidate";

// Hourly (deploy/vps/sk-cron-binance.timer). Guarded by CRON_SECRET.
export async function GET(req: NextRequest) {
	const secret = process.env.CRON_SECRET;
	if (!secret) {
		return NextResponse.json({ error: "CRON_SECRET not configured" }, { status: 500 });
	}
	if (req.headers.get("authorization") !== `Bearer ${secret}`) {
		return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
	}

	let imported = 0;
	let failed = 0;
	for (const connection of await db.select().from(kurojiBinance)) {
		try {
			imported += (await syncBinance(connection)).imported;
		} catch (e) {
			Sentry.captureException(e, { tags: { cron: "binance" } });
			failed++;
		}
	}
	if (imported > 0) {
		revalidatePath("/kuroji", "layout");
		revalidateShell();
	}
	return NextResponse.json({ imported, failed });
}
