import { type NextRequest, NextResponse } from "next/server";
import { finalizeConnection } from "@/features/kuroji/actions/bank";

// Enable Banking redirects the end user here after bank authentication with
// `code` (authorization code) + `state` (the per-connection token we set).
export async function GET(req: NextRequest) {
	const code = req.nextUrl.searchParams.get("code");
	const state = req.nextUrl.searchParams.get("state");
	const error = req.nextUrl.searchParams.get("error");
	// Behind nginx the request's own origin is localhost.
	const origin = process.env.AUTH_URL?.replace(/\/$/, "") ?? req.nextUrl.origin;
	const settings = new URL("/settings/kuroji?section=banks", origin);

	if (error || !code || !state) {
		settings.searchParams.set("bank", "error");
		return NextResponse.redirect(settings);
	}

	const result = await finalizeConnection(state, code);
	settings.searchParams.set("bank", "error" in result ? "error" : "connected");
	return NextResponse.redirect(settings);
}
