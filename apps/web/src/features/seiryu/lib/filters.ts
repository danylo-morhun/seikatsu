import { type Assignee, isAssignee } from "@/features/seiryu/lib/assignee";
import type { CardData } from "@/features/seiryu/lib/types";

export type DueFilter = "overdue" | "today" | "week" | "none";

export const DUE_FILTERS: { value: DueFilter; label: string }[] = [
	{ value: "overdue", label: "Overdue" },
	{ value: "today", label: "Due today" },
	{ value: "week", label: "Due this week" },
	{ value: "none", label: "No due date" },
];

/**
 * `group`: a group's id, "none" for cards in no group, "" for any. `later`: also show the
 * cards hidden until a later day (they're off the board otherwise).
 */
export type Filters = {
	priorities: string[];
	labelIds: string[];
	due: DueFilter | "";
	group: string;
	/** Whose cards: the user's, Claude's, "" = everyone's. */
	assignee?: Assignee | "";
	later?: boolean;
};

export const NO_FILTERS: Filters = { priorities: [], labelIds: [], due: "", group: "" };

export const ASSIGNEE_FILTERS: { value: Assignee; label: string }[] = [
	{ value: "me", label: "Mine" },
	{ value: "claude", label: "Claude's" },
];

/** Hidden until a day after `today`. */
export const isLater = (card: { startOn: string | null }, today: string) =>
	card.startOn !== null && card.startOn > today;

const list = (value: string | null) => (value ?? "").split(",").filter(Boolean);

export function readFilters(params: URLSearchParams): Filters {
	const due = params.get("due") ?? "";
	const assignee = params.get("assignee");
	return {
		priorities: list(params.get("priority")),
		labelIds: list(params.get("label")),
		due: DUE_FILTERS.some((d) => d.value === due) ? (due as DueFilter) : "",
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
	set("label", filters.labelIds.join(","));
	set("due", filters.due);
	set("group", filters.group);
	set("assignee", filters.assignee ?? "");
	set("later", filters.later ? "1" : "");
	return next;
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

export function applyFilters(cards: CardData[], f: Filters, today: string): CardData[] {
	if (!f.later) cards = cards.filter((card) => !isLater(card, today));
	if (filterCount(f) === 0) return cards;
	const weekEnd = addDays(today, 7);
	return cards.filter((card) => {
		if (f.priorities.length > 0 && !f.priorities.includes(card.priority ?? "")) return false;
		if (f.labelIds.length > 0 && !card.labels.some((l) => f.labelIds.includes(l.id))) return false;
		if (f.group && (card.groupId ?? "none") !== f.group) return false;
		if (f.assignee && card.assignee !== f.assignee) return false;
		if (!f.due) return true;
		if (f.due === "none") return card.dueDate === null;
		if (!card.dueDate) return false;
		if (f.due === "overdue") return card.dueDate < today;
		if (f.due === "today") return card.dueDate === today;
		return card.dueDate >= today && card.dueDate <= weekEnd;
	});
}
