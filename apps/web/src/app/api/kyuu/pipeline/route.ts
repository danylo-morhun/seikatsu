import { revalidatePath } from "next/cache";
import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
	existingStatus,
	knownJobs,
	postingSchema,
	sourcedSchema,
	syncApplication,
	syncSchema,
	upsertSourced,
} from "@/features/kyuu/lib/pipeline";
import { verifyAccessToken } from "@/features/mcp/lib/oauth";
import { revalidateShell } from "@/lib/revalidate";

// The job-search pipeline (../job-search, `scraper/lib/kyuu-sync.js`) reads and writes Kyuu here
// with a personal token from Settings → Claude (`Authorization: Bearer sp_…`, write scope).
// One POST per step: { op, ...input }.

const bodySchema = z.discriminatedUnion("op", [
	z.object({ op: z.literal("known") }),
	z.object({ op: z.literal("status"), posting: postingSchema }),
	sourcedSchema.extend({ op: z.literal("sourced") }),
	syncSchema.extend({ op: z.literal("sync") }),
]);

export async function POST(req: NextRequest) {
	const token = req.headers.get("authorization")?.match(/^Bearer (\S+)$/)?.[1];
	const caller = token ? await verifyAccessToken(token) : null;
	if (!caller) return NextResponse.json({ error: "Unknown token" }, { status: 401 });

	const parsed = bodySchema.safeParse(await req.json().catch(() => null));
	if (!parsed.success) {
		return NextResponse.json(
			{ error: "Invalid payload", issues: parsed.error.issues },
			{ status: 400 },
		);
	}
	const body = parsed.data;
	const workspaceId = caller.workspace.id;

	if (body.op === "known") return NextResponse.json(await knownJobs(workspaceId));
	if (body.op === "status") {
		return NextResponse.json({ status: await existingStatus(workspaceId, body.posting) });
	}

	if (!caller.scopes.includes("write")) {
		return NextResponse.json({ error: "Token needs the write scope" }, { status: 403 });
	}
	const result =
		body.op === "sourced"
			? await upsertSourced(workspaceId, body)
			: await syncApplication(workspaceId, body);
	revalidatePath("/kyuu", "layout");
	revalidateShell();
	return NextResponse.json(result);
}
