import { describe, expect, it } from "vitest";
import { MODULE_HREFS, moduleOfPath, moduleOfTool, modulesOn, pathIsOn } from "./modules";

describe("modulesOn", () => {
	it("is everything when nothing is off", () => {
		expect(modulesOn([])).toEqual(MODULE_HREFS);
	});

	it("drops what's off", () => {
		const on = modulesOn(["/kyuu"]);
		expect(on).not.toContain("/kyuu");
		expect(on).toContain("/kuroji");
	});

	it("ignores what it doesn't know, the old shell features too", () => {
		expect(modulesOn(["/trips", "/day", "/week", "/goals"])).toEqual(MODULE_HREFS);
	});
});

describe("moduleOfPath", () => {
	it("names the app a page belongs to", () => {
		expect(moduleOfPath("/kuroji/accounts/1")).toBe("/kuroji");
		expect(moduleOfPath("/kyuu?x=1")).toBe("/kyuu");
		expect(moduleOfPath("/")).toBeNull();
		expect(moduleOfPath("/apps")).toBeNull();
		expect(moduleOfPath("/settings")).toBeNull();
		expect(moduleOfPath("/kurojix")).toBeNull();
	});

	it("keeps a page of an app that's off out of reach", () => {
		const on = modulesOn(["/kyuu"]);
		expect(pathIsOn("/kyuu/stats", on)).toBe(false);
		expect(pathIsOn("/apps", on)).toBe(true);
	});
});

describe("moduleOfTool", () => {
	it("maps MCP tools by name", () => {
		expect(moduleOfTool("today")).toBeNull();
		expect(moduleOfTool("week")).toBeNull();
		expect(moduleOfTool("calendar_add_event")).toBeNull();
		expect(moduleOfTool("kuroji_add_transaction")).toBe("/kuroji");
	});
});
