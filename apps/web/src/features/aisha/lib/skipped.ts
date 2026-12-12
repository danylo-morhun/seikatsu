// What came due in a year and wasn't done in time, per maintenance item. Pure; callers pass
// the item, its services and the odometer readings.

import { addDays, addMonths, daysBetween, type Reading } from "./due";
import { kmAt } from "./year";

export interface SkipItem {
	id: string;
	name: string;
	intervalKm: number | null;
	intervalMonths: number | null;
	baselineDate: string | null;
	baselineKm: number | null;
}

export interface Skip {
	itemId: string;
	name: string;
	/** The day it came due: its months ran out or the odometer passed its km. */
	due: string;
	/** When it was done after all; null = not yet. */
	doneOn: string | null;
	/** Days past due: to `doneOn`, else to today. */
	daysLate: number;
}

/** The first day the odometer showed `km`, drawn as a straight line between readings. */
export function dayAtKm(readings: Reading[], km: number): string | null {
	const sorted = [...readings].sort((a, b) => daysBetween(b.date, a.date) || a.km - b.km);
	for (let i = 0; i < sorted.length; i++) {
		const b = sorted[i];
		if (b.km < km) continue;
		const a = sorted[i - 1];
		if (!a || b.km === a.km) return b.date;
		const span = daysBetween(a.date, b.date);
		const days = Math.ceil(((km - a.km) * span) / (b.km - a.km));
		return addDays(a.date, days);
	}
	return null;
}

/** The day `from` comes due again: the earlier of its months and its km, when either is known. */
function nextDue(item: SkipItem, from: Reading, readings: Reading[]): string | null {
	const byTime = item.intervalMonths != null ? addMonths(from.date, item.intervalMonths) : null;
	const byKm = item.intervalKm != null ? dayAtKm(readings, from.km + item.intervalKm) : null;
	if (byTime && byKm) return daysBetween(byTime, byKm) < 0 ? byKm : byTime;
	return byTime ?? byKm;
}

/**
 * Every time `item` came due in `year` (up to `today`) and wasn't done by then. Each skip
 * counts from the day it fell due; doing it late ends the run, not doing it at all repeats it
 * once per interval.
 */
export function skippedIn(
	item: SkipItem,
	done: Reading[],
	readings: Reading[],
	year: number,
	today: string,
): Skip[] {
	const start = `${year}-01-01`;
	const end = `${year}-12-31` < today ? `${year}-12-31` : today;
	const visits = [...done];
	if (item.baselineDate && item.baselineKm != null) {
		visits.push({ date: item.baselineDate, km: item.baselineKm });
	}
	visits.sort((a, b) => daysBetween(b.date, a.date) || b.km - a.km);
	// Two on one day count once (the higher km, sorted first).
	const days = visits.filter((v, i) => i === 0 || v.date !== visits[i - 1].date);

	const skips: Skip[] = [];
	days.forEach((visit, i) => {
		const next = days[i + 1] ?? null;
		let from = visit;
		for (let guard = 0; guard < 100; guard++) {
			const due = nextDue(item, from, readings);
			if (!due || due > end || due <= from.date) return;
			if (next && next.date <= due) return;
			if (due >= start) {
				const doneOn = next?.date ?? null;
				skips.push({
					itemId: item.id,
					name: item.name,
					due,
					doneOn,
					daysLate: daysBetween(due, doneOn ?? today),
				});
			}
			const km = kmAt(readings, due) ?? from.km;
			from = { date: due, km: Math.max(km, from.km) };
		}
	});
	return skips;
}
