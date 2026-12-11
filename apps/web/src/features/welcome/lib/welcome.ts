// First-run setup (/welcome): which apps a new user keeps. Pure.

import { APP_HREFS, type AppHref, MODULE_HREFS, type ModuleHref, modulesOn } from "@/lib/modules";

/** What's switched off for a choice: every app not picked. */
export function offFor(apps: readonly AppHref[]): ModuleHref[] {
	return MODULE_HREFS.filter((m) => !apps.includes(m));
}

/** The choice to start from: what's on now when setting up again, else no apps. */
export function startingChoice(off: readonly string[] | null): { apps: AppHref[] } {
	if (!off) return { apps: [] };
	const on = modulesOn(off);
	return { apps: APP_HREFS.filter((h) => on.includes(h)) };
}

/** Which details the last step asks for; none, and the setup ends a step early. */
export function detailsFor(
	apps: readonly AppHref[],
	canSetCurrency: boolean,
	/** No boards yet: a first one is offered. */
	noBoards = true,
): { currency: boolean; board: boolean } {
	return {
		currency: canSetCurrency && apps.includes("/kuroji"),
		board: noBoards && apps.includes("/seiryu"),
	};
}
