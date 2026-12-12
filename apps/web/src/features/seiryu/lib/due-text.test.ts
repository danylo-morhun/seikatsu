import { describe, expect, it } from "vitest";
import { parseDueText } from "./due-text";

// A Saturday.
const today = "2026-12-12";
const read = (text: string) => parseDueText(text, today);

describe("due filter from words", () => {
	it("knows the presets", () => {
		expect(read("overdue")).toBe("overdue");
		expect(read("Today")).toBe("today");
		expect(read("this week")).toBe("week");
		expect(read("без срока")).toBe("none");
		expect(read("tomorrow")).toBe("tomorrow");
		expect(read("next week")).toBe("next-week");
		expect(read("прошлый месяц")).toBe("last-month");
	});

	it("reads one day as a one-day range", () => {
		expect(read("friday")).toBe("2026-12-18..2026-12-18");
		expect(read("dec 20")).toBe("2026-12-20..2026-12-20");
		expect(read("20")).toBe("2026-12-20..2026-12-20");
	});

	it("takes a day without a year as the near one, past included", () => {
		expect(read("dec 1")).toBe("2026-12-01..2026-12-01");
		expect(read("jan 5")).toBe("2027-01-05..2027-01-05");
	});

	it("reads open ends", () => {
		expect(read("before jan 5")).toBe("..2027-01-05");
		expect(read("до пятницы")).toBe("..2026-12-18");
		expect(read("after october 5")).toBe("2026-10-05..");
		expect(read("с 15 декабря")).toBe("2026-12-15..");
	});

	it("reads spans", () => {
		expect(read("15-20 dec")).toBe("2026-12-15..2026-12-20");
		expect(read("dec 15 – 20")).toBe("2026-12-15..2026-12-20");
		expect(read("с 15 по 20 декабря")).toBe("2026-12-15..2026-12-20");
		expect(read("dec 20 to jan 3")).toBe("2026-12-20..2027-01-03");
	});

	it("says nothing for other words", () => {
		expect(read("urgent")).toBeNull();
		expect(read("")).toBeNull();
		expect(read("32")).toBeNull();
	});
});
