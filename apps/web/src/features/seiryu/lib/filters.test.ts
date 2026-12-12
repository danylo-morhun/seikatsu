import { describe, expect, it } from "vitest";
import type { Filters } from "./filters";
import {
	applyFilters,
	dueRange,
	hasFilterParams,
	NONE,
	parseSavedFilters,
	presetDays,
	readFilters,
	savedQueryFor,
	toDueRange,
	withSavedFilters,
	writeFilters,
} from "./filters";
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
		// A Sunday: this week is the one ending today; the 18th is next week.
		expect(ids("week")).toEqual(["late", "today"]);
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
			priorityOp: "is",
			labelIds: ["a", "b"],
			labelOp: "any",
			due: "week",
			group: "",
		});
		expect(params.get("x")).toBe("1");
		expect(readFilters(params)).toEqual({
			priorities: ["low"],
			priorityOp: "is",
			labelIds: ["a", "b"],
			labelOp: "any",
			due: "week",
			group: "",
			assignee: "",
			later: false,
		});
		expect(readFilters(new URLSearchParams("due=soon")).due).toBe("");
	});
});

describe("saved filters", () => {
	const none = { priorities: [], labelIds: [], due: "" as const, group: "" };

	it("carries priority, due and who to every board; labels and group stay on theirs", () => {
		let saved = withSavedFilters({}, "a", {
			...none,
			due: "today",
			priorities: ["high"],
			labelIds: ["bug"],
			labelOp: "none",
			group: "g1",
		});
		expect(saved).toEqual({
			"*": "priority=high&due=today",
			a: "label=bug&label_op=none&group=g1",
		});
		expect(savedQueryFor(saved, "b")).toBe("priority=high&due=today");
		expect(savedQueryFor(saved, "a")).toBe(
			"priority=high&due=today&label=bug&label_op=none&group=g1",
		);
		// Cleared on board b: shared ones go everywhere, a keeps its labels and group.
		saved = withSavedFilters(saved, "b", none);
		expect(saved).toEqual({ a: "label=bug&label_op=none&group=g1" });
		expect(savedQueryFor(saved, "c")).toBe("");
	});

	it("survives a broken cookie and spots filter params", () => {
		expect(parseSavedFilters("%7Bbad")).toEqual({});
		expect(parseSavedFilters(encodeURIComponent('{"a":"due=today","b":1}'))).toEqual({
			a: "due=today",
		});
		expect(hasFilterParams(new URLSearchParams("view=list&new=1"))).toBe(false);
		expect(hasFilterParams(new URLSearchParams("later=1"))).toBe(true);
	});
});

describe("due range", () => {
	const none = { priorities: [], labelIds: [], due: "" as const, group: "" };
	const today = "2026-12-12";

	it("keeps cards due inside the range, both ends included", () => {
		const cards = [
			card({ id: "before", dueDate: "2026-12-14" }),
			card({ id: "first", dueDate: "2026-12-15" }),
			card({ id: "last", dueDate: "2026-12-20" }),
			card({ id: "after", dueDate: "2026-12-21" }),
			card({ id: "none" }),
		];
		const due = toDueRange("2026-12-20", "2026-12-15");
		expect(due).toBe("2026-12-15..2026-12-20");
		expect(applyFilters(cards, { ...none, due }, today).map((c) => c.id)).toEqual([
			"first",
			"last",
		]);
	});

	it("keeps open ends", () => {
		const cards = [
			card({ id: "a", dueDate: "2026-12-10" }),
			card({ id: "b", dueDate: "2026-12-20" }),
		];
		const ids = (due: string) =>
			applyFilters(cards, { ...none, due: due as never }, today).map((c) => c.id);
		expect(ids("..2026-12-15")).toEqual(["a"]);
		expect(ids("2026-12-15..")).toEqual(["b"]);
		expect(dueRange("..")).toBeNull();
	});

	it("reads a range from the link and drops a broken one", () => {
		expect(readFilters(new URLSearchParams("due=2026-12-15..2026-12-15")).due).toBe(
			"2026-12-15..2026-12-15",
		);
		expect(readFilters(new URLSearchParams("due=2026-12..soon")).due).toBe("");
		expect(dueRange("2026-12-20..2026-12-15")).toEqual(["2026-12-15", "2026-12-20"]);
	});
});

describe("operators", () => {
	const none = { priorities: [], labelIds: [], due: "" as const, group: "" };
	const today = "2026-12-12";
	const bug = { id: "bug", name: "Bug", color: "#f00" };
	const ui = { id: "ui", name: "UI", color: "#00f" };
	const cards = [
		card({ id: "both", priority: "high", labels: [bug, ui] }),
		card({ id: "bug", priority: "low", labels: [bug] }),
		card({ id: "bare" }),
	];
	const ids = (f: Partial<Filters>) =>
		applyFilters(cards, { ...none, ...f }, today).map((c) => c.id);

	it("priority is / is not, no priority included", () => {
		expect(ids({ priorities: ["low", NONE] })).toEqual(["bug", "bare"]);
		expect(ids({ priorities: ["low"], priorityOp: "not" })).toEqual(["both", "bare"]);
	});

	it("labels any / all / none, no labels included", () => {
		expect(ids({ labelIds: ["bug", "ui"] })).toEqual(["both", "bug"]);
		expect(ids({ labelIds: ["bug", "ui"], labelOp: "all" })).toEqual(["both"]);
		expect(ids({ labelIds: ["ui"], labelOp: "none" })).toEqual(["bug", "bare"]);
		expect(ids({ labelIds: [NONE] })).toEqual(["bare"]);
	});

	it("writes an operator only beside values and reads it back", () => {
		const f = { ...none, labelIds: ["bug"], labelOp: "none" as const, priorityOp: "not" as const };
		const params = writeFilters(new URLSearchParams(), f);
		expect(params.toString()).toBe("label=bug&label_op=none");
		expect(readFilters(params)).toMatchObject({ labelOp: "none", priorityOp: "is" });
		expect(hasFilterParams(new URLSearchParams("label_op=all"))).toBe(true);
	});
});

describe("named spans are calendar spans", () => {
	// A Saturday: this week ends tomorrow; the 15th is next week.
	const today = "2026-12-12";
	it("weeks run Monday to Sunday, months whole", () => {
		expect(presetDays("week", today)).toEqual(["2026-12-07", "2026-12-13"]);
		expect(presetDays("next-week", today)).toEqual(["2026-12-14", "2026-12-20"]);
		expect(presetDays("last-week", today)).toEqual(["2026-11-30", "2026-12-06"]);
		expect(presetDays("month", today)).toEqual(["2026-12-01", "2026-12-31"]);
		expect(presetDays("next-month", today)).toEqual(["2027-01-01", "2027-01-31"]);
		expect(presetDays("last-month", "2026-03-31")).toEqual(["2026-02-01", "2026-02-28"]);
		expect(presetDays("week", "2026-12-14")).toEqual(["2026-12-14", "2026-12-20"]);
		expect(presetDays("week", "2026-12-20")).toEqual(["2026-12-14", "2026-12-20"]);
	});
	it("this week leaves out the 15th on a Saturday", () => {
		const none = { priorities: [], labelIds: [], due: "week" as const, group: "" };
		const cards = [
			card({ id: "sun", dueDate: "2026-12-13" }),
			card({ id: "mon", dueDate: "2026-12-15" }),
		];
		expect(applyFilters(cards, none, today).map((c) => c.id)).toEqual(["sun"]);
	});
});
