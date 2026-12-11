// Which apps a workspace has switched on. Stored as the ones switched off
// (`workspaces.hidden_apps`), so an app added later is on for everyone until they turn it off.
// Off means gone everywhere: navigation, Apps, the calendar, ⌘K, Capture, pushes, MCP. The
// shell's own pages (the calendar, Apps, Settings) are always there. Pure.

import { APPS_CONFIG } from "@/lib/app-themes";

export type AppHref = keyof typeof APPS_CONFIG;
/** What can be switched off: an app. */
export type ModuleHref = AppHref;

export const APP_HREFS = Object.keys(APPS_CONFIG) as AppHref[];
export const MODULE_HREFS: ModuleHref[] = APP_HREFS;

export const isModule = (value: string): value is ModuleHref =>
	(MODULE_HREFS as string[]).includes(value);

/** What's on, from what was switched off. Old entries (the shell's features that are gone)
 * mean nothing. */
export function modulesOn(off: readonly string[]): ModuleHref[] {
	return MODULE_HREFS.filter((m) => !off.includes(m));
}

/** The app a page belongs to: "/kuroji/x" is Kuroji's; none for the shell's own pages. */
export function moduleOfPath(pathname: string): ModuleHref | null {
	const path = pathname.split(/[?#]/)[0] ?? "";
	return APP_HREFS.find((href) => path === href || path.startsWith(`${href}/`)) ?? null;
}

/** Whether a page is reachable with these apps on. */
export function pathIsOn(pathname: string, on: readonly ModuleHref[]): boolean {
	const module = moduleOfPath(pathname);
	return module === null || on.includes(module);
}

/** The app an MCP tool belongs to, by its name; none for the shell's (`today`, `week`,
 * `calendar…`). */
export function moduleOfTool(name: string): ModuleHref | null {
	const app = name.split("_")[0];
	return APP_HREFS.find((href) => href === `/${app}`) ?? null;
}
