import { describe, expect, it } from "vitest";
import { costsIn } from "./money";

describe("costsIn", () => {
	it("converts foreign costs and keeps the rest", () => {
		const rates = new Map<string, number | null>([
			["EUR", 4.25],
			["UAH", null],
		]);
		expect(
			costsIn(
				[
					{ date: "2026-01-02", cost: "100.00", currency: "PLN" },
					{ date: "2026-02-03", cost: "10.00", currency: "EUR" },
					{ date: "2026-03-04", cost: "500.00", currency: "UAH" },
					{ date: "2026-04-05", cost: null, currency: "EUR" },
				],
				"PLN",
				rates,
			),
		).toEqual([
			{ date: "2026-01-02", cost: "100.00" },
			{ date: "2026-02-03", cost: "42.50" },
			{ date: "2026-03-04", cost: null },
			{ date: "2026-04-05", cost: null },
		]);
	});
});
