// The days "Later" offers. Pure.

import { addDays } from "@/features/seiryu/lib/filters";

/** The days "Later" offers: tomorrow, the coming Saturday, next Monday. */
export function laterDays(today: string): { tomorrow: string; weekend: string; nextWeek: string } {
	// 0 = Sunday … 6 = Saturday, read at noon UTC so no zone moves the day.
	const weekday = new Date(`${today}T12:00:00Z`).getUTCDay();
	return {
		tomorrow: addDays(today, 1),
		weekend: addDays(today, (6 - weekday + 7) % 7 || 7),
		nextWeek: addDays(today, (8 - weekday) % 7 || 7),
	};
}
