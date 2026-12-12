import {
	applyFilters,
	type FilterableCard,
	filterCount,
	NO_FILTERS,
	parseSavedFilters,
	readFilters,
	savedQueryFor,
} from "@/features/seiryu/lib/filters";

export type SidebarCard = FilterableCard & { projectId: string };

/** The open cards the sidebar counts, and the user's day they're counted on. */
export type SidebarCards = { today: string; cards: SidebarCard[] };

/**
 * A board's count in the sidebar. `total`: the cards the board shows with no filters (none
 * hidden till later, unless "later" is on). `shown`: the cards its saved filters leave; null
 * when no filter is on, so the sidebar shows the total alone.
 */
export type SidebarCount = { total: number; shown: number | null };

/** Each board's count under the filters it reopens with (the saved-filters cookie, raw). */
export function sidebarCounts(
	{ today, cards }: SidebarCards,
	savedRaw: string,
): Record<string, SidebarCount> {
	const byProject = new Map<string, SidebarCard[]>();
	for (const card of cards) {
		byProject.set(card.projectId, [...(byProject.get(card.projectId) ?? []), card]);
	}
	const saved = parseSavedFilters(savedRaw);
	const counts: Record<string, SidebarCount> = {};
	for (const [projectId, own] of byProject) {
		const filters = readFilters(new URLSearchParams(savedQueryFor(saved, projectId)));
		const total = applyFilters(own, { ...NO_FILTERS, later: filters.later }, today).length;
		counts[projectId] = {
			total,
			shown: filterCount(filters) > 0 ? applyFilters(own, filters, today).length : null,
		};
	}
	return counts;
}
