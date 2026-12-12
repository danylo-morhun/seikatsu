import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// One page grammar for every app (DESIGN.md, "Page anatomy"): each part has one home, and a
// copy of it elsewhere drifts (a 4px-off label, a wider page, a smaller tap target).
const SRC = path.resolve(__dirname, "..");

function files(dir: string): string[] {
	return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
		const full = path.join(dir, e.name);
		if (e.isDirectory()) return files(full);
		return /\.tsx$/.test(e.name) ? [full] : [];
	});
}

const SOURCES = files(SRC).map((file) => ({
	file: path.relative(SRC, file),
	text: readFileSync(file, "utf8"),
}));

/** Where a part may be written out, and the pattern that gives away a copy of it. */
const PARTS: { part: string; home: string[]; copy: RegExp }[] = [
	{
		part: "the page body (Page)",
		home: ["components/Page.tsx"],
		// A screen's own edge and phone-bar room: px-4 … pb-28, or a centred max-width column.
		copy: /px-4 pt-\d+(\.\d+)? pb-28|mx-auto (w-full )?max-w-(5xl|6xl|7xl)/,
	},
	{
		part: "the figures row (Figures)",
		home: ["components/Figures.tsx"],
		copy: /figure-row|function Figure\(/,
	},
	{
		part: "a section head (SectionHead)",
		home: ["components/Section.tsx"],
		copy: /justify-between gap-3 border-b border-\(--head-rule\) px-\(--head-inset\) pb-2/,
	},
	{
		part: "an app's kanji seal (Seal)",
		home: ["components/Seal.tsx"],
		// A pigment-tinted square holding a kanji.
		copy: /items-center justify-center rounded-(md|\[7px\]) bg-primary\/1\d text-\[1[23]px\]/,
	},
	{
		part: "a row's done circle (CheckCircle)",
		home: ["components/CheckCircle.tsx"],
		copy: /size-\[22px\][^"]*before:-inset-\[9px\]/,
	},
];

/** Screens outside the signed-in shell keep their own layout. */
const OUTSIDE_SHELL = [
	"features/auth/components/Landing.tsx",
	"features/welcome/components/WelcomeFlow.tsx",
	"app/privacy/page.tsx",
	"app/terms/page.tsx",
];

describe("page grammar", () => {
	for (const { part, home, copy } of PARTS) {
		it(`writes ${part} in one place`, () => {
			const copies = SOURCES.filter(
				(s) => !home.includes(s.file) && !OUTSIDE_SHELL.includes(s.file) && copy.test(s.text),
			).map((s) => s.file);
			expect(copies, `use ${part} instead`).toEqual([]);
		});
	}
});
