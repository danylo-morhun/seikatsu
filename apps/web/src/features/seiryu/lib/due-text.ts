// A due filter typed as words: "friday", "next week", "before jan 5", "15–20 dec",
// "до пятницы", "с 15 декабря". Pure. Days are read by `parseDay` (the same words a card's
// title understands); this adds the edges ("before", "after") and whole spans (weeks, months).

import { addDays, type DueFilter, type DueRange, toDueRange } from "./filters";
import { parseDay } from "./parse-due";

export type DueText = DueFilter | DueRange;

const W = (re: string) => new RegExp(`^(?:${re})$`, "iu");

/** Spans said in words stay words (relative), so a saved filter moves with the calendar. */
const PRESETS: [RegExp, DueFilter][] = [
	[W("overdue|late|просроч\\p{L}*|прострочен\\p{L}*"), "overdue"],
	[W("today|сегодня|сьогодні"), "today"],
	[W("tomorrow|tmrw?|завтра"), "tomorrow"],
	[W("(?:this )?week|эта неделя|на этой неделе|цей тиждень|цього тижня"), "week"],
	[
		W("next week|на следующей неделе|следующая неделя|наступний тиждень|наступного тижня"),
		"next-week",
	],
	[
		W("last week|past week|прошлая неделя|на прошлой неделе|минулий тиждень|минулого тижня"),
		"last-week",
	],
	[W("(?:this )?month|этот месяц|в этом месяце|цей місяць|цього місяця"), "month"],
	[
		W("next month|следующий месяц|в следующем месяце|наступний місяць|наступного місяця"),
		"next-month",
	],
	[
		W("last month|past month|прошлый месяц|в прошлом месяце|минулий місяць|минулого місяця"),
		"last-month",
	],
	[W("no(?: due)?(?: date)?|none|без срока|без дат\\p{L}*|без терміну"), "none"],
];

const BEFORE = "before|by|until|till|due by|до|по|перед";
const AFTER = "after|from|since|starting|с|со|з|від|после|після|начиная с";
/** Between two days: a dash or "..", or a whole word ("october" holds "to", it isn't one). */
const TO = "(?:\\s*(?:-|–|—|\\.\\.)\\s*|\\s+(?:to|по|до)\\s+)";

/**
 * A day for a filter: a typed day with no year that lands more than half a year ahead means
 * the one just past ("dec 1" on Dec 12 is eleven days ago, not next December).
 */
function day(text: string, today: string): string | null {
	const t = text.trim();
	const bare = /^(\d{1,2})$/.exec(t);
	if (bare) {
		const [y, m] = today.split("-") as [string, string];
		const d = Number(bare[1]);
		const iso = `${y}-${m}-${String(d).padStart(2, "0")}`;
		return d >= 1 && new Date(`${iso}T00:00:00Z`).getUTCDate() === d ? iso : null;
	}
	const found = parseDay(t, today);
	if (!found || /\d{4}/.test(t) || found <= addDays(today, 183)) return found;
	return `${Number(found.slice(0, 4)) - 1}${found.slice(4)}`;
}

/** "15–20 dec" / "dec 15–20": the month written once, after or before both days. */
function shortSpan(text: string, today: string): [string, string] | null {
	const after = new RegExp(`^(\\d{1,2})${TO}(\\d{1,2})\\s+(\\p{L}+\\.?)$`, "iu").exec(text);
	if (after) {
		const a = day(`${after[1]} ${after[3]}`, today);
		const b = day(`${after[2]} ${after[3]}`, today);
		return a && b ? [a, b] : null;
	}
	const before = new RegExp(`^(\\p{L}+\\.?)\\s+(\\d{1,2})${TO}(\\d{1,2})$`, "iu").exec(text);
	if (before) {
		const a = day(`${before[1]} ${before[2]}`, today);
		const b = day(`${before[1]} ${before[3]}`, today);
		return a && b ? [a, b] : null;
	}
	return null;
}

/** The due filter a text names, or null. */
export function parseDueText(text: string, today: string): DueText | null {
	const t = text.trim().replace(/\s+/g, " ");
	if (!t) return null;
	for (const [re, value] of PRESETS) if (re.test(t)) return value;

	const before = new RegExp(`^(?:${BEFORE})\\s+(.+)$`, "iu").exec(t);
	if (before) {
		const to = day(before[1] ?? "", today);
		if (to) return toDueRange(null, to);
	}
	const after = new RegExp(`^(?:${AFTER})\\s+(.+?)(?:${TO}(.+))?$`, "iu").exec(t);
	if (after) {
		const short = after[2] ? shortSpan(`${after[1]}-${after[2]}`, today) : null;
		if (short) return toDueRange(...short);
		const from = day(after[1] ?? "", today);
		const to = after[2] ? day(after[2], today) : null;
		if (from && (to || !after[2])) return toDueRange(from, to);
	}

	const short = shortSpan(t, today);
	if (short) return toDueRange(...short);
	const span = new RegExp(`^(.+?)${TO}(.+)$`, "iu").exec(t);
	if (span) {
		const a = day(span[1] ?? "", today);
		const b = day(span[2] ?? "", today);
		if (a && b) return toDueRange(a, b);
	}

	const one = day(t, today);
	return one ? toDueRange(one, one) : null;
}
