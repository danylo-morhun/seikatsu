import { NextRequest } from "next/server";
import { afterEach, expect, it, vi } from "vitest";
import { GET } from "./route";

vi.mock("@/features/kuroji/actions/bank", () => ({
	finalizeConnection: vi.fn(async () => ({ success: true })),
}));

afterEach(() => vi.unstubAllEnvs());

it("returns from the bank to the site's address, not the one behind the proxy", async () => {
	vi.stubEnv("AUTH_URL", "https://app.test/");
	const back = async (query: string) =>
		(
			await GET(new NextRequest(`https://localhost:3100/api/kuroji/bank/callback?${query}`))
		).headers.get("location");
	const settings = "https://app.test/settings/kuroji?section=banks";
	expect(await back("state=s&code=c")).toBe(`${settings}&bank=connected`);
	expect(await back("error=access_denied")).toBe(`${settings}&bank=error`);
});
