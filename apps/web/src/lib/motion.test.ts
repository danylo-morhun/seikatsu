import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SPRING, SPRING_SNAP } from "./motion";

const css = readFileSync(join(__dirname, "../app/globals.css"), "utf8");

/** The token's `linear(...)` from globals.css, spaces normalised. */
function token(name: string) {
	const match = css.match(new RegExp(`--${name}:\\s*(linear\\([^)]*\\))`));
	if (!match) throw new Error(`--${name} not in globals.css`);
	return match[1].replace(/\s+/g, " ").replace("( ", "(").replace(" )", ")");
}

describe("springs", () => {
	it("match the CSS tokens", () => {
		expect(SPRING).toBe(token("ease-spring"));
		expect(SPRING_SNAP).toBe(token("ease-spring-snap"));
	});
});
