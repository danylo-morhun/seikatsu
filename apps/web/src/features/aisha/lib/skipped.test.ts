import { describe, expect, it } from "vitest";
import { dayAtKm, type SkipItem, skippedIn } from "./skipped";

const item = (over: Partial<SkipItem>): SkipItem => ({
	id: "oil",
	name: "Engine oil",
	intervalKm: null,
	intervalMonths: null,
	baselineDate: null,
	baselineKm: null,
	...over,
});

const readings = [
	{ date: "2025-01-01", km: 100_000 },
	{ date: "2026-01-01", km: 112_000 },
	{ date: "2026-12-01", km: 123_000 },
];

describe("dayAtKm", () => {
	it("finds the day between readings", () => {
		expect(dayAtKm(readings, 106_000)).toBe("2025-07-03");
		expect(dayAtKm(readings, 200_000)).toBeNull();
	});
});

describe("skippedIn", () => {
	it("is empty when done in time", () => {
		const done = [
			{ date: "2025-06-01", km: 105_000 },
			{ date: "2026-05-01", km: 116_000 },
		];
		expect(skippedIn(item({ intervalMonths: 12 }), done, readings, 2026, "2026-12-12")).toEqual([]);
	});

	it("counts a late visit from its due day", () => {
		const done = [
			{ date: "2025-01-15", km: 100_400 },
			{ date: "2026-03-01", km: 114_000 },
		];
		expect(skippedIn(item({ intervalMonths: 12 }), done, readings, 2026, "2026-12-12")).toEqual([
			{ itemId: "oil", name: "Engine oil", due: "2026-01-15", doneOn: "2026-03-01", daysLate: 45 },
		]);
	});

	it("repeats a skip each interval while it's not done, up to today", () => {
		const skips = skippedIn(
			item({ intervalMonths: 4, baselineDate: "2025-11-01", baselineKm: 111_000 }),
			[],
			readings,
			2026,
			"2026-07-10",
		);
		expect(skips.map((s) => [s.due, s.doneOn])).toEqual([
			["2026-03-01", null],
			["2026-07-01", null],
		]);
		expect(skips[0].daysLate).toBe(131);
	});

	it("comes due by km when that's sooner", () => {
		const done = [
			{ date: "2026-01-01", km: 112_000 },
			{ date: "2026-12-01", km: 123_000 },
		];
		const [skip] = skippedIn(
			item({ intervalKm: 10_000, intervalMonths: 12 }),
			done,
			readings,
			2026,
			"2026-12-12",
		);
		expect(skip.due).toBe(dayAtKm(readings, 122_000));
		expect(skip.doneOn).toBe("2026-12-01");
	});
});
