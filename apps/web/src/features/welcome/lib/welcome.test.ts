import { describe, expect, it } from "vitest";
import { modulesOn } from "@/lib/modules";
import { detailsFor, offFor, startingChoice } from "./welcome";

describe("offFor", () => {
	it("switches off whatever wasn't picked", () => {
		expect(modulesOn(offFor(["/kuroji", "/seiryu"]))).toEqual(["/kuroji", "/seiryu"]);
	});
});

describe("startingChoice", () => {
	it("starts a new user with no apps", () => {
		expect(startingChoice(null)).toEqual({ apps: [] });
	});

	it("starts again from what's on", () => {
		expect(startingChoice(["/kyuu", "/day"]).apps).not.toContain("/kyuu");
		expect(startingChoice(["/kyuu"]).apps).toContain("/kuroji");
	});
});

describe("detailsFor", () => {
	it("asks for a currency only while it can still change", () => {
		expect(detailsFor(["/kuroji"], true).currency).toBe(true);
		expect(detailsFor(["/kuroji"], false).currency).toBe(false);
		expect(detailsFor(["/tsundoku"], true)).toEqual({ currency: false, board: false });
		expect(detailsFor(["/seiryu"], false).board).toBe(true);
		expect(detailsFor(["/seiryu"], false, false).board).toBe(false);
	});
});
