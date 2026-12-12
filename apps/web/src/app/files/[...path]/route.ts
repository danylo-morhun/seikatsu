import type { NextRequest } from "next/server";
import { fileType } from "@/lib/file-keys";
import { readStoredFile } from "@/lib/files";

// Stored files (lib/files.ts). Public: upload names carry a random part, so a link
// can't be guessed.
// A key never changes its bytes, so browsers keep it for a year.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
	const { path } = await params;
	const key = path.join("/");
	const bytes = await readStoredFile(key);
	if (!bytes) return new Response("Not found", { status: 404 });
	const type = fileType(key);
	return new Response(new Uint8Array(bytes), {
		headers: {
			"Content-Type": type,
			"Content-Length": String(bytes.byteLength),
			"Cache-Control": "public, max-age=31536000, immutable",
			"X-Content-Type-Options": "nosniff",
			"Content-Disposition": type === "application/octet-stream" ? "attachment" : "inline",
		},
	});
}
