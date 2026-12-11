// Every app's keyboard shortcuts, as the "?" sheet lists them. The handlers live with their
// features; keep this in step when one is added.

import { MODULE_HREFS, type ModuleHref } from "@/lib/modules";

/** `module`: listed only while that module is on (lib/modules.ts). */
export type Shortcut = { keys: string[]; label: string; module?: ModuleHref };
export type ShortcutGroup = { title: string; items: Shortcut[] };

/** Opens the shortcuts sheet (the "?" key, or the account menu). */
export const SHORTCUTS_EVENT = "seikatsu:shortcuts";

export const GENERAL_SHORTCUTS: ShortcutGroup = {
	title: "Anywhere",
	items: [
		{ keys: ["?"], label: "Show shortcuts" },
		{ keys: ["⌘K"], label: "Capture: one line into any app (Ctrl+K on Windows)" },
		{ keys: ["Esc"], label: "Close a dialog, sheet or menu" },
	],
};

/** By route prefix. */
export const APP_SHORTCUTS: Record<string, ShortcutGroup[]> = {
	"/": [
		{
			title: "Calendar",
			items: [
				{ keys: ["N"], label: "Capture: one line into any app" },
				{ keys: ["E"], label: "New event (on the day in view)" },
				{ keys: ["/"], label: "Search events (Esc to clear)" },
				{ keys: ["M", "W", "D", "L"], label: "Month, week, day or list" },
				{ keys: ["C"], label: "Calendar or apps" },
				{ keys: ["[", "]"], label: "Back / ahead a month, week or day" },
				{ keys: ["T"], label: "Today" },
				{
					keys: ["O"],
					label: "Open the morning's plan, or the evening's close, when it's due",
					module: "/day",
				},
				{
					keys: ["1", "2", "3", "4", "5", "6", "7"],
					label: "Open the apps, in the dashboard's order (hidden ones skipped)",
				},
			],
		},
	],
	"/apps": [
		{
			title: "Apps",
			items: [
				{ keys: ["N"], label: "Capture: one line into any app" },
				{ keys: ["E"], label: "Edit the widgets: order, size, hide (Esc to finish)" },
				{ keys: ["M", "W", "D", "L"], label: "The calendar's month, week, day or list" },
				{ keys: ["C"], label: "Calendar or apps" },
				{
					keys: ["1", "2", "3", "4", "5", "6", "7"],
					label: "Open the apps, in the dashboard's order (hidden ones skipped)",
				},
			],
		},
	],
	"/welcome": [
		{
			title: "Setup",
			items: [
				{
					keys: ["1", "2", "3", "4", "5", "6", "7"],
					label: "Pick or unpick that app (or feature)",
				},
				{ keys: ["]", "["], label: "Next / previous step" },
			],
		},
	],
	"/morning": [
		{
			title: "Morning",
			items: [
				{ keys: ["]"], label: "Next: pick today's three" },
				{ keys: ["["], label: "Back to what's waiting" },
				{ keys: ["1", "2", "3", "4", "5", "6", "7", "8", "9"], label: "Pick or unpick that one" },
			],
		},
	],
	"/evening": [
		{
			title: "Evening",
			items: [
				{ keys: ["]", "["], label: "Next / previous step" },
				{ keys: ["P"], label: "Log pages of the book you're reading" },
				{ keys: ["M"], label: "Update the car's mileage" },
			],
		},
	],
	"/week": [
		{
			title: "Planning the week",
			items: [
				{ keys: ["]", "["], label: "Next / previous step" },
				{ keys: ["1", "2", "3", "4", "5", "6", "7", "8", "9"], label: "Pick or unpick that one" },
			],
		},
	],
	"/goals": [{ title: "Goals", items: [{ keys: ["N"], label: "New goal" }] }],
	"/kuroji": [
		{
			title: "Kuroji",
			items: [
				{ keys: ["N"], label: "New transaction" },
				{ keys: ["1"], label: "Expenses" },
				{ keys: ["2"], label: "Accounts" },
				{ keys: ["3"], label: "Transactions" },
				{ keys: ["4"], label: "Plan" },
				{ keys: ["/"], label: "Search transactions" },
				{ keys: [","], label: "Settings" },
			],
		},
		{
			title: "Kuroji · Plan",
			items: [
				{ keys: ["[", "]"], label: "Previous / next month" },
				{ keys: ["P"], label: "Plan a category" },
				{ keys: ["E"], label: "Edit the focused category's plan" },
				{ keys: ["F"], label: "New fund" },
			],
		},
	],
	"/tsundoku": [
		{
			title: "Tsundoku",
			items: [
				{ keys: ["N"], label: "Add book" },
				{ keys: ["1"], label: "Library" },
				{ keys: ["2"], label: "Year" },
				{ keys: ["/"], label: "Search the library" },
				{ keys: ["F"], label: "Filter the library" },
				{ keys: [","], label: "Settings" },
			],
		},
		{
			title: "Book in focus, under the pointer, or open",
			items: [
				{ keys: ["←", "↑", "↓", "→"], label: "Move focus between books" },
				{ keys: ["Enter"], label: "Open" },
				{ keys: ["L"], label: "Update progress" },
				{
					keys: ["1", "2", "3", "4", "5"],
					label: "Rate in stars (over a book; else 1 and 2 are tabs)",
				},
				{ keys: ["0"], label: "Clear the rating" },
				{ keys: ["P", "R", "D"], label: "Pile, Reading, Done" },
				{ keys: ["E"], label: "Edit details (book page)" },
				{ keys: ["Q"], label: "Add a quote (book page)" },
				{ keys: ["."], label: "Open its menu" },
				{ keys: ["⌫"], label: "Delete" },
			],
		},
	],
	"/keizoku": [
		{
			title: "Keizoku",
			items: [
				{ keys: ["N"], label: "New habit" },
				{ keys: ["1"], label: "Today" },
				{ keys: ["2"], label: "Year" },
				{ keys: ["3"], label: "Archive" },
				{ keys: [","], label: "Settings" },
			],
		},
		{
			title: "Habit in focus, under the pointer, or open",
			items: [
				{ keys: ["↑", "↓"], label: "Move focus between habits" },
				{ keys: ["Enter"], label: "Open" },
				{ keys: ["X"], label: "Done today, or not" },
				{ keys: ["M"], label: "Today's note & photo" },
				{ keys: ["E"], label: "Edit" },
				{ keys: ["A"], label: "Archive (restore on an archived habit's page)" },
				{ keys: ["."], label: "Open its menu" },
				{ keys: ["⌫"], label: "Delete (habit page)" },
			],
		},
	],
	"/kyuu": [
		{
			title: "Kyuu",
			items: [
				{ keys: ["N"], label: "New application" },
				{ keys: ["1"], label: "Applications" },
				{ keys: ["2"], label: "Stats" },
				{ keys: ["/"], label: "Search" },
				{ keys: [","], label: "Settings" },
			],
		},
		{
			title: "Application in focus or under the pointer",
			items: [
				{ keys: ["↑", "↓"], label: "Move focus between applications" },
				{ keys: ["Enter"], label: "Open" },
				{ keys: ["O"], label: "Open the posting" },
				{ keys: ["X"], label: "Mark sent (to send)" },
				{ keys: ["S"], label: "Book a screening (on its page)" },
				{ keys: ["I"], label: "Book an interview (on its page)" },
				{ keys: ["G"], label: "No answer, close as ghosted (waiting)" },
				{ keys: ["R"], label: "Rejected" },
				{ keys: ["A"], label: "Archive or restore" },
				{ keys: ["."], label: "Open its menu" },
				{ keys: ["⌫"], label: "Delete" },
			],
		},
	],
	"/aisha": [
		{
			title: "Aisha",
			items: [
				{ keys: ["N"], label: "Log a service" },
				{ keys: ["M"], label: "Update mileage" },
				{ keys: ["1"], label: "Next" },
				{ keys: ["2"], label: "History" },
				{ keys: ["3"], label: "Year" },
				{ keys: [","], label: "Settings" },
			],
		},
		{
			title: "Row in focus or under the pointer",
			items: [
				{ keys: ["↑", "↓"], label: "Move focus between rows" },
				{ keys: ["Enter", "E"], label: "Edit" },
				{ keys: ["X"], label: "Log as done, or renew a document (Next)" },
				{ keys: ["."], label: "Open its menu" },
				{ keys: ["⌫"], label: "Delete" },
			],
		},
	],
	"/hoshii": [
		{
			title: "Hoshii",
			items: [
				{ keys: ["N"], label: "Add a want" },
				{ keys: ["1"], label: "Now" },
				{ keys: ["2"], label: "Lists" },
				{ keys: ["3"], label: "Year" },
				{ keys: [","], label: "Settings" },
			],
		},
		{
			title: "Want in focus or under the pointer",
			items: [
				{ keys: ["↑", "↓"], label: "Move focus between wants" },
				{ keys: ["Enter"], label: "Open" },
				{ keys: ["E"], label: "Edit" },
				{ keys: ["K"], label: "Keep: into the Plan" },
				{ keys: ["L"], label: "Let go" },
				{ keys: ["B"], label: "Bought it" },
				{ keys: ["."], label: "Open its menu" },
				{ keys: ["⌫"], label: "Delete" },
			],
		},
	],
	"/seiryu": [
		{
			title: "Focus (every project)",
			items: [
				{ keys: ["N"], label: "Capture: one line into any app" },
				{ keys: ["↑", "↓"], label: "Move between cards" },
				{ keys: ["Enter", "E"], label: "Open the card" },
				{ keys: ["X"], label: "Done (Undo in the toast)" },
				{ keys: ["T"], label: "Due today" },
				{ keys: ["D"], label: "Due a day later" },
				{ keys: [","], label: "Settings" },
			],
		},
		{
			title: "Board",
			items: [
				{ keys: ["N"], label: "New card" },
				{ keys: ["F"], label: "Filter" },
				{ keys: ["V"], label: "Board or list" },
				{ keys: ["A"], label: "Archived cards (with no card in focus)" },
				{
					keys: ["⇧", "Click"],
					label: "Select several cards (⌘-click too); X, A, L act on all, Esc clears",
				},
				{ keys: [","], label: "Settings" },
			],
		},
		{
			title: "Card in focus or under the pointer",
			items: [
				{ keys: ["←", "↑", "↓", "→"], label: "Move focus between cards" },
				{ keys: ["Enter", "E"], label: "Open" },
				{ keys: ["Space"], label: "Pick up, then arrows to move, Space to drop" },
				{ keys: ["X"], label: "Done: to the finish column (Undo in the toast)" },
				{ keys: ["L"], label: "Later: off the board till next Monday (again: back now)" },
				{ keys: ["T"], label: "Due today" },
				{ keys: ["D"], label: "Due a day later (from today when it's late or has no date)" },
				{ keys: ["[", "]"], label: "Move to the previous or next column" },
				{ keys: ["1", "2", "3", "4"], label: "Priority: low to urgent" },
				{ keys: ["0"], label: "Clear priority" },
				{ keys: ["A"], label: "Archive" },
				{ keys: ["⌫"], label: "Delete" },
				{ keys: ["."], label: "Open its menu" },
			],
		},
	],
};

function appPrefix(pathname: string) {
	return Object.keys(APP_SHORTCUTS).find(
		(prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
	);
}

/** Whether this page's app has keys of its own (the header then shows the "?" button). */
export const hasAppShortcuts = (pathname: string) => !!appPrefix(pathname);

export function shortcutsFor(
	pathname: string,
	on: readonly ModuleHref[] = MODULE_HREFS,
): ShortcutGroup[] {
	const app = appPrefix(pathname);
	return [...(app ? (APP_SHORTCUTS[app] ?? []) : []), GENERAL_SHORTCUTS].map((g) => ({
		...g,
		items: g.items.filter((i) => !i.module || on.includes(i.module)),
	}));
}
