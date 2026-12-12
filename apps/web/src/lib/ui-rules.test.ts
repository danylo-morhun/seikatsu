import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// The checkable rules of docs/root/claude/ui-rules.md (Gestalt): one role has one look, so the
// eye reads likeness as meaning. Each rule lists the only files allowed to break it, and why.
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

/** Screens outside the signed-in shell keep their own layout (as in page-grammar.test.ts). */
const OUTSIDE_SHELL = [
	"features/auth/components/Landing.tsx",
	"features/auth/components/SignInCard.tsx",
	"features/welcome/components/WelcomeFlow.tsx",
	"app/privacy/page.tsx",
	"app/terms/page.tsx",
];

/** Every match of `pattern` in files not allowed to have it, as "file: match". */
function breaks(pattern: RegExp, allowed: string[], keep: (m: string) => boolean = () => true) {
	return SOURCES.filter(
		(s) => !allowed.includes(s.file) && !OUTSIDE_SHELL.includes(s.file),
	).flatMap((s) =>
		[...s.text.matchAll(pattern)]
			.map((m) => m[0])
			.filter(keep)
			.map((m) => `${s.file}: ${m}`),
	);
}

describe("ui rules", () => {
	it("rule 5: text sizes are the type roles", () => {
		// 10px calendar grid and initials, 11px micro, 1.75rem figure, 2.5rem calendar title,
		// 8.5rem the watermark kanji. Everything else is a named size (text-xs, text-sm, …).
		const ROLES = ["10px", "11px", "1.75rem", "2.5rem", "8.5rem"];
		const found = breaks(
			/\btext-\[([0-9.]+(?:px|rem))\]/g,
			// The dock mirrors the Liquid Glass kit's Apple sizes, like packages/ui does.
			["components/AppDock.tsx"],
			(m) => !ROLES.some((r) => m === `text-[${r}]`),
		);
		expect(found, "use a type role (DESIGN.md Typography)").toEqual([]);
	});

	it("rule 6: no raw palette colours or hex in classes", () => {
		const palette =
			/\b(?:text|bg|border|ring|fill|stroke|outline|decoration|from|via|to|shadow)-(?:red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|slate|gray|zinc|neutral|stone)-\d{2,3}\b/g;
		const hex = /\b[a-z-]+-\[#[0-9a-fA-F]{3,8}\]/g;
		const found = [
			...breaks(palette, []),
			// The glass lens matches the vendored kit's own tint.
			...breaks(hex, ["components/LensTrack.tsx"]),
		];
		expect(found, "use a semantic token (--positive, --negative, --flow, --primary, …)").toEqual(
			[],
		);
	});

	it("rule 7: radii come from the shape tokens", () => {
		// 1–3px and percentages round data marks (heatmap cells, bar ends), not UI shapes.
		const found = breaks(/\brounded(?:-[a-z]{1,2})?-\[([0-9.]+)(px|rem)\]/g, [], (m) => {
			const [, n, unit] = m.match(/\[([0-9.]+)(px|rem)\]/) ?? [];
			return unit === "rem" || Number(n) > 3;
		});
		expect(found, "use rounded-button|field|group|menu|overlay|sheet, or rounded-md").toEqual([]);
	});

	it("rule 4: a section title has one look", () => {
		// A hand-written <h2> may exist, but only in the section title's own look (14px, 500).
		const found = breaks(
			/<h2\b[^>]*className="[^"]*\b(?:font-semibold|font-bold|text-base|text-lg|text-xs|text-muted-foreground|text-\[)[^"]*"/g,
			[
				// Not section titles: settings nav group labels, search result groups, the month switch.
				"components/SettingsNav.tsx",
				"features/calendar/components/SearchResults.tsx",
				"features/kuroji/components/PlanView.tsx",
			],
		);
		expect(found, "use SectionHead or SettingsSection").toEqual([]);
	});
});
