import { describe, expect, it } from "vitest";
import { boardHref } from "@/features/seiryu/lib/saved-filters";

const raw = (map: Record<string, string>) => encodeURIComponent(JSON.stringify(map));

describe("boardHref", () => {
	it("is the bare board with nothing saved", () => {
		expect(boardHref("p1", "")).toBe("/seiryu/p1");
	});

	it("carries the shared filters to every board and a board's own only to it", () => {
		const saved = raw({ "*": "due=week", p1: "label=l1" });
		expect(boardHref("p1", saved)).toBe("/seiryu/p1?due=week&label=l1");
		expect(boardHref("p2", saved)).toBe("/seiryu/p2?due=week");
	});
});
