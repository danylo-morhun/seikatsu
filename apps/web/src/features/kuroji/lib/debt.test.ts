import { describe, expect, it } from "vitest";
import { payoffMonth } from "./debt";

describe("payoffMonth", () => {
	it("counts from the next due day", () => {
		expect(payoffMonth(500, 100, 20, "2026-10-10")).toBe("2027-02");
		expect(payoffMonth(500, 100, 5, "2026-10-10")).toBe("2027-03");
		expect(payoffMonth(450, 100, null, "2026-10-10")).toBe("2027-03");
	});

	it("says nothing with no debt, no payment or no end in sight", () => {
		expect(payoffMonth(0, 100, 5, "2026-10-10")).toBeNull();
		expect(payoffMonth(500, null, 5, "2026-10-10")).toBeNull();
		expect(payoffMonth(1e6, 1, 5, "2026-10-10")).toBeNull();
	});
});
