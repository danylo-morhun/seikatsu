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
import { putFile } from "@/lib/files";
import { revalidateShell } from "@/lib/revalidate";

// The job-search pipeline (../job-search, `scraper/lib/kyuu-sync.js`) reads and writes Kyuu here
// with a personal token from Settings → Claude (`Authorization: Bearer sp_…`, write scope).
// One POST per step: { op, ...input }. `resume` keeps a generated PDF (base64) and returns
// its link.

const bodySchema = z.discriminatedUnion("op", [
	z.object({ op: z.literal("known") }),
	z.object({ op: z.literal("status"), posting: postingSchema }),
	sourcedSchema.extend({ op: z.literal("sourced") }),
	syncSchema.extend({ op: z.literal("sync") }),
	z.object({
		op: z.literal("resume"),
		fileName: z
			.string()
			.min(1)
			.max(200)
			.regex(/^[^/\\]+\.pdf$/i),
		// 5 MB of PDF.
		data: z.string().max(7_000_000),
	}),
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
	if (body.op === "resume") {
		const bytes = Buffer.from(body.data, "base64");
		if (bytes.byteLength === 0 || bytes.subarray(0, 5).toString() !== "%PDF-") {
			return NextResponse.json({ error: "Not a PDF" }, { status: 400 });
		}
		const fileUrl = await putFile(`kyuu-resumes/pipeline/${Date.now()}-${body.fileName}`, bytes, {
			randomSuffix: true,
		});
		return NextResponse.json({ fileUrl, fileName: body.fileName });
	}
	const result =
		body.op === "sourced"
			? await upsertSourced(workspaceId, body)
			: await syncApplication(workspaceId, body);
	revalidatePath("/kyuu", "layout");
	revalidateShell();
	return NextResponse.json(result);
}
