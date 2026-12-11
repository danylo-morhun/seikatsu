import { describe, expect, it } from "vitest";
import { laterDays } from "./later";

describe("laterDays", () => {
	it("goes to the coming Saturday and next Monday", () => {
		// Wednesday
		expect(laterDays("2026-11-18")).toEqual({
			tomorrow: "2026-11-19",
			weekend: "2026-11-21",
			nextWeek: "2026-11-23",
		});
		// Saturday: the next one, a week on
		expect(laterDays("2026-11-21").weekend).toBe("2026-11-28");
		// Sunday: Monday is next week
		expect(laterDays("2026-11-22").nextWeek).toBe("2026-11-23");
	});
});
