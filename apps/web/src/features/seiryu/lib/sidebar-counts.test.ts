import { describe, expect, it } from "vitest";
import { type SidebarCard, sidebarCounts } from "@/features/seiryu/lib/sidebar-counts";

const today = "2026-12-13";
const card = (over: Partial<SidebarCard>): SidebarCard => ({
	projectId: "p1",
	priority: null,
	groupId: null,
	assignee: "me",
	dueDate: null,
	startOn: null,
	labels: [],
	...over,
});
const raw = (map: Record<string, string>) => encodeURIComponent(JSON.stringify(map));

const cards = [
	card({ dueDate: "2026-12-20" }),
	card({ dueDate: "2027-01-05" }),
	card({ startOn: "2027-01-04" }),
	card({ projectId: "p2", dueDate: "2026-12-14", labels: [{ id: "l1" }] }),
	card({ projectId: "p2" }),
];

describe("sidebarCounts", () => {
	it("counts what each board shows, leaving out cards hidden till later", () => {
		expect(sidebarCounts({ today, cards }, "")).toEqual({
			p1: { total: 2, shown: null },
			p2: { total: 2, shown: null },
		});
	});

	it("counts the shared filters on every board and a board's own only on it", () => {
		const saved = raw({ "*": "due=month", p2: "label=l1" });
		expect(sidebarCounts({ today, cards }, saved)).toEqual({
			p1: { total: 2, shown: 1 },
			p2: { total: 2, shown: 1 },
		});
	});

	it("counts hidden cards in the total when later is on", () => {
		expect(sidebarCounts({ today, cards }, raw({ "*": "later=1" })).p1).toEqual({
			total: 3,
			shown: null,
		});
	});
});
