import { describe, expect, it } from "vitest";
import { applyFilters, readFilters, writeFilters } from "./filters";
import type { CardData } from "./types";

const card = (over: Partial<CardData>): CardData => ({
	id: "c",
	columnId: "col",
	projectId: "p",
	groupId: null,
	startOn: null,
	blockedById: null,
	assignee: "me",
	title: "t",
	description: null,
	hasDescription: false,
	priority: null,
	dueDate: null,
	dueTime: null,
	remindMinutes: null,
	repeatEvery: null,
	repeatUnit: null,
	repeatFromDone: false,
	movedAt: "2026-11-01T00:00:00.000Z",
	position: "a0",
	checklistItems: [],
	labels: [],
	...over,
});

const none = { priorities: [], labelIds: [], due: "" as const, group: "" };

describe("seiryu filters", () => {
	const today = "2026-10-11";

	it("due windows use the user's calendar day", () => {
		const cards = [
			card({ id: "late", dueDate: "2026-10-10" }),
			card({ id: "today", dueDate: today }),
			card({ id: "week", dueDate: "2026-10-18" }),
			card({ id: "later", dueDate: "2026-10-19" }),
			card({ id: "none" }),
		];
		const ids = (due: "overdue" | "today" | "week" | "none") =>
			applyFilters(cards, { ...none, due }, today).map((c) => c.id);
		expect(ids("overdue")).toEqual(["late"]);
		expect(ids("today")).toEqual(["today"]);
		expect(ids("week")).toEqual(["today", "week"]);
		expect(ids("none")).toEqual(["none"]);
	});

	it("priority and label filters combine with AND, values within one with OR", () => {
		const bug = { id: "l1", name: "bug", color: "#000000" };
		const cards = [
			card({ id: "a", priority: "high", labels: [bug] }),
			card({ id: "b", priority: "high" }),
			card({ id: "c", priority: "low", labels: [bug] }),
		];
		const out = applyFilters(
			cards,
			{ ...none, priorities: ["high", "urgent"], labelIds: ["l1"] },
			today,
		);
		expect(out.map((c) => c.id)).toEqual(["a"]);
	});

	it("hides cards until their start day unless asked", () => {
		const cards = [card({ id: "now" }), card({ id: "later", startOn: "2026-11-09" })];
		const ids = (later: boolean) =>
			applyFilters(cards, { ...none, later }, "2026-11-06").map((c) => c.id);
		expect(ids(false)).toEqual(["now"]);
		expect(ids(true)).toEqual(["now", "later"]);
		expect(applyFilters(cards, none, "2026-11-09")).toHaveLength(2);
	});

	it("keeps the user's cards or Claude's", () => {
		const cards = [card({ id: "mine" }), card({ id: "theirs", assignee: "claude" })];
		const ids = (assignee: "" | "me" | "claude") =>
			applyFilters(cards, { ...none, assignee }, "2026-11-06").map((c) => c.id);
		expect(ids("")).toEqual(["mine", "theirs"]);
		expect(ids("me")).toEqual(["mine"]);
		expect(ids("claude")).toEqual(["theirs"]);
		const params = writeFilters(new URLSearchParams(), { ...none, assignee: "claude" });
		expect(params.get("assignee")).toBe("claude");
		expect(readFilters(new URLSearchParams("assignee=bob")).assignee).toBe("");
	});

	it("keeps one group, or the cards in none", () => {
		const cards = [card({ id: "a", groupId: "g" }), card({ id: "b" })];
		const ids = (group: string) =>
			applyFilters(cards, { ...none, group }, "2026-11-06").map((c) => c.id);
		expect(ids("g")).toEqual(["a"]);
		expect(ids("none")).toEqual(["b"]);
	});

	it("round-trips through the URL and drops unknown due values", () => {
		const params = writeFilters(new URLSearchParams("x=1"), {
			priorities: ["low"],
			labelIds: ["a", "b"],
			due: "week",
			group: "",
		});
		expect(params.get("x")).toBe("1");
		expect(readFilters(params)).toEqual({
			priorities: ["low"],
			labelIds: ["a", "b"],
			due: "week",
			group: "",
			assignee: "",
			later: false,
		});
		expect(readFilters(new URLSearchParams("due=soon")).due).toBe("");
	});
});
