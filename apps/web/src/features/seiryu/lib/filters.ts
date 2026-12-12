import { type Assignee, isAssignee } from "@/features/seiryu/lib/assignee";
import type { CardData } from "@/features/seiryu/lib/types";

/**
 * Spans named by words stay relative: a saved "week" is always the current week, Monday to
 * Sunday (a calendar week, so on a Saturday it ends tomorrow, not seven days on).
 */
export type DueFilter =
	| "overdue"
	| "today"
	| "tomorrow"
	| "week"
	| "next-week"
	| "last-week"
	| "month"
	| "next-month"
	| "last-month"
	| "none";
/**
 * Due between two days, both included: "2026-12-15..2026-12-20". An open end has no day:
 * "..2026-12-20" = due by then, "2026-12-15.." = due from then on.
 */
export type DueRange = `${string}..${string}`;

const DUE_RANGE = /^(\d{4}-\d{2}-\d{2})?\.\.(\d{4}-\d{2}-\d{2})?$/;

/** The range's first and last day (null = open), in order; null when `due` isn't a range. */
export function dueRange(due: string): [string | null, string | null] | null {
	const match = DUE_RANGE.exec(due);
	if (!match) return null;
	const a = match[1] ?? null;
	const b = match[2] ?? null;
	if (!a && !b) return null;
	return a && b && a > b ? [b, a] : [a, b];
}

/** A range from its ends (null = open), first day first. */
export function toDueRange(from: string | null, to: string | null): DueRange {
	const [a, b] = from && to && from > to ? [to, from] : [from, to];
	return `${a ?? ""}..${b ?? ""}`;
}

export const DUE_FILTERS: { value: DueFilter; label: string }[] = [
	{ value: "overdue", label: "Overdue" },
	{ value: "today", label: "Today" },
	{ value: "tomorrow", label: "Tomorrow" },
	{ value: "week", label: "This week" },
	{ value: "next-week", label: "Next week" },
	{ value: "last-week", label: "Last week" },
	{ value: "month", label: "This month" },
	{ value: "next-month", label: "Next month" },
	{ value: "last-month", label: "Last month" },
	{ value: "none", label: "No due date" },
];

/** Monday of the week `ymd` is in. */
function mondayOf(ymd: string) {
	const weekday = new Date(`${ymd}T00:00:00Z`).getUTCDay();
	return addDays(ymd, -((weekday + 6) % 7));
}

/** First and last day of the month `offset` months from the one `ymd` is in. */
function monthOf(ymd: string, offset: number): [string, string] {
	const [y, m] = ymd.split("-").map(Number) as [number, number];
	const first = new Date(Date.UTC(y, m - 1 + offset, 1));
	const last = new Date(Date.UTC(y, m + offset, 0));
	return [first.toISOString().slice(0, 10), last.toISOString().slice(0, 10)];
}

/** The days a named span covers, both included; null for "overdue" and "none". */
export function presetDays(due: DueFilter, today: string): [string, string] | null {
	const week = (offset: number): [string, string] => {
		const monday = addDays(mondayOf(today), offset * 7);
		return [monday, addDays(monday, 6)];
	};
	switch (due) {
		case "today":
			return [today, today];
		case "tomorrow":
			return [addDays(today, 1), addDays(today, 1)];
		case "week":
			return week(0);
		case "next-week":
			return week(1);
		case "last-week":
			return week(-1);
		case "month":
			return monthOf(today, 0);
		case "next-month":
			return monthOf(today, 1);
		case "last-month":
			return monthOf(today, -1);
		default:
			return null;
	}
}

/** "is" / "is not" for priorities. */
export type PriorityOp = "is" | "not";
/** Labels: the card has any of them, all of them, or none of them. */
export type LabelOp = "any" | "all" | "none";

/** The value that stands for "no priority" / "no labels" among the picked ones. */
export const NONE = "none";

/**
 * `group`: a group's id, "none" for cards in no group, "" for any. `later`: also show the
 * cards hidden until a later day (they're off the board otherwise).
 */
export type Filters = {
	priorities: string[];
	priorityOp?: PriorityOp;
	labelIds: string[];
	labelOp?: LabelOp;
	due: DueFilter | DueRange | "";
	group: string;
	/** Whose cards: the user's, Claude's, "" = everyone's. */
	assignee?: Assignee | "";
	later?: boolean;
};

export const NO_FILTERS: Filters = { priorities: [], labelIds: [], due: "", group: "" };

/** Hidden until a day after `today`. */
export const isLater = (card: { startOn: string | null }, today: string) =>
	card.startOn !== null && card.startOn > today;

const list = (value: string | null) => (value ?? "").split(",").filter(Boolean);

export function readDue(due: string): Filters["due"] {
	if (DUE_FILTERS.some((d) => d.value === due)) return due as DueFilter;
	return dueRange(due) ? (due as DueRange) : "";
}

export function readFilters(params: URLSearchParams): Filters {
	const assignee = params.get("assignee");
	const labelOp = params.get("label_op");
	return {
		priorities: list(params.get("priority")),
		priorityOp: params.get("priority_op") === "not" ? "not" : "is",
		labelIds: list(params.get("label")),
		labelOp: labelOp === "all" || labelOp === "none" ? labelOp : "any",
		due: readDue(params.get("due") ?? ""),
		group: params.get("group") ?? "",
		assignee: isAssignee(assignee) ? assignee : "",
		later: params.get("later") === "1",
	};
}

/** The filters as search params, keeping any other params as they are. */
export function writeFilters(params: URLSearchParams, filters: Filters) {
	const next = new URLSearchParams(params.toString());
	const set = (key: string, value: string) => (value ? next.set(key, value) : next.delete(key));
	set("priority", filters.priorities.join(","));
	// An operator means something only beside values, so it's written only with them.
	set("priority_op", filters.priorities.length > 0 && filters.priorityOp === "not" ? "not" : "");
	set("label", filters.labelIds.join(","));
	const labelOp = filters.labelOp ?? "any";
	set("label_op", filters.labelIds.length > 0 && labelOp !== "any" ? labelOp : "");
	set("due", filters.due);
	set("group", filters.group);
	set("assignee", filters.assignee ?? "");
	set("later", filters.later ? "1" : "");
	return next;
}

/** Search params that hold filters; a link carrying any of them wins over the saved ones. */
const FILTER_KEYS = [
	"priority",
	"priority_op",
	"label",
	"label_op",
	"due",
	"group",
	"assignee",
	"later",
];

export const hasFilterParams = (params: URLSearchParams) => FILTER_KEYS.some((k) => params.has(k));

/** Cookie with each board's last filters: `{ [projectId]: query }`, so they survive a return. */
export const SAVED_FILTERS_COOKIE = "seiryu-filters";
const MAX_SAVED = 30;

export function parseSavedFilters(raw: string | undefined): Record<string, string> {
	if (!raw) return {};
	try {
		const value: unknown = JSON.parse(decodeURIComponent(raw));
		if (!value || typeof value !== "object" || Array.isArray(value)) return {};
		return Object.fromEntries(
			Object.entries(value).filter((e): e is [string, string] => typeof e[1] === "string"),
		);
	} catch {
		return {};
	}
}

/** The key of the filters every board shares in the saved map. */
const EVERY_BOARD = "*";

/**
 * The saved map with these filters in it. Priority, due date, whose cards and "later" follow
 * the user from board to board; labels and the group are a board's own (another board has
 * other ones), so they're kept per board — newest last, capped, dropped when none.
 */
export function withSavedFilters(
	saved: Record<string, string>,
	projectId: string,
	filters: Filters,
) {
	const { [projectId]: _, [EVERY_BOARD]: __, ...rest } = saved;
	const shared = writeFilters(new URLSearchParams(), {
		...filters,
		labelIds: [],
		group: "",
	}).toString();
	const own = writeFilters(new URLSearchParams(), {
		...NO_FILTERS,
		labelIds: filters.labelIds,
		labelOp: filters.labelOp,
		group: filters.group,
	}).toString();
	const entries = Object.entries(rest);
	if (own) entries.push([projectId, own]);
	const kept = entries.slice(-MAX_SAVED);
	if (shared) kept.unshift([EVERY_BOARD, shared]);
	return Object.fromEntries(kept);
}

/** What a board opens with: the shared filters plus its own, as a query ("" = none). */
export function savedQueryFor(saved: Record<string, string>, projectId: string) {
	const query = new URLSearchParams(saved[EVERY_BOARD] ?? "");
	for (const [key, value] of new URLSearchParams(saved[projectId] ?? "")) query.set(key, value);
	return query.toString();
}

export const filterCount = (f: Filters) =>
	f.priorities.length +
	f.labelIds.length +
	(f.due ? 1 : 0) +
	(f.group ? 1 : 0) +
	(f.assignee ? 1 : 0);

/** The Monday after `ymd` (a week on when it's a Monday): where "later" sends a card. */
export function nextMonday(ymd: string) {
	const [y, m, d] = ymd.split("-").map(Number) as [number, number, number];
	const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
	return addDays(ymd, (8 - weekday) % 7 || 7);
}

/** Whole days from `from` to `to` (both YYYY-MM-DD). */
export function daysBetween(from: string, to: string) {
	return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** YYYY-MM-DD strings compare in calendar order, so dates never need parsing here. */
export function addDays(ymd: string, days: number) {
	const [y, m, d] = ymd.split("-").map(Number) as [number, number, number];
	const date = new Date(Date.UTC(y, m - 1, d + days));
	return date.toISOString().slice(0, 10);
}

/** Whether a card's due day passes the due filter (set). */
export function matchesDue(dueDate: string | null, due: Filters["due"], today: string) {
	if (!due) return true;
	if (due === "none") return dueDate === null;
	if (!dueDate) return false;
	if (due === "overdue") return dueDate < today;
	const preset = DUE_FILTERS.some((d) => d.value === due)
		? presetDays(due as DueFilter, today)
		: null;
	if (preset) return dueDate >= preset[0] && dueDate <= preset[1];
	const range = dueRange(due);
	if (!range) return true;
	const [from, to] = range;
	return (!from || dueDate >= from) && (!to || dueDate <= to);
}

export function matchesLabels(cardLabelIds: string[], ids: string[], op: LabelOp = "any") {
	if (ids.length === 0) return true;
	const has = (id: string) => (id === NONE ? cardLabelIds.length === 0 : cardLabelIds.includes(id));
	if (op === "all") return ids.every(has);
	if (op === "none") return !ids.some(has);
	return ids.some(has);
}

export function matchesPriority(priority: string | null, picked: string[], op: PriorityOp = "is") {
	if (picked.length === 0) return true;
	const hit = picked.includes(priority ?? NONE);
	return op === "not" ? !hit : hit;
}

/** What the filters read off a card: the board's cards and the sidebar's slim ones both have it. */
export type FilterableCard = Pick<
	CardData,
	"priority" | "groupId" | "assignee" | "dueDate" | "startOn"
> & { labels: { id: string }[] };

export function applyFilters<T extends FilterableCard>(cards: T[], f: Filters, today: string): T[] {
	if (!f.later) cards = cards.filter((card) => !isLater(card, today));
	if (filterCount(f) === 0) return cards;
	return cards.filter(
		(card) =>
			matchesPriority(card.priority, f.priorities, f.priorityOp) &&
			matchesLabels(
				card.labels.map((l) => l.id),
				f.labelIds,
				f.labelOp,
			) &&
			(!f.group || (card.groupId ?? "none") === f.group) &&
			(!f.assignee || card.assignee === f.assignee) &&
			matchesDue(card.dueDate, f.due, today),
	);
}
