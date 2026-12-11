"use client";

import { QuillWrite01Icon } from "@hugeicons/core-free-icons";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { SHELL } from "@/components/AppSidebar";
import { TabBar, TabBarAction } from "@/components/TabBar";
import { openCapture } from "@/features/capture/lib/key";

/** The calendar, Apps and Settings' list: the shell's own pages (everything else is an app or a
 * settings page). */
export const isShellPage = (pathname: string) =>
	pathname === "/" || pathname === "/apps" || pathname === "/settings";

const ORIGIN_KEY = "seikatsu:origin";

/** Where the user came into an app from, for its back button; the calendar when unknown. */
export function shellOrigin(): string {
	try {
		return sessionStorage.getItem(ORIGIN_KEY) ?? "/";
	} catch {
		return "/";
	}
}

/**
 * Phones: the shell's bar on its own pages — Calendar, Apps, Settings, and Capture beside them
 * (an app shows its own tabs instead). Everywhere: remembers the last shell page, so an app's
 * back button returns there.
 */
export function ShellNav() {
	const pathname = usePathname();
	const searchParams = useSearchParams();
	const shell = isShellPage(pathname);
	const query = searchParams.toString();

	useEffect(() => {
		if (!shell) return;
		try {
			sessionStorage.setItem(ORIGIN_KEY, query ? `${pathname}?${query}` : pathname);
		} catch {
			// No storage: back goes to the calendar.
		}
	}, [shell, pathname, query]);

	if (!shell) return null;
	return (
		<TabBar
			label="seikatsu"
			active={SHELL.findIndex((s) => s.match(pathname))}
			items={SHELL.map(({ to, label, icon }) => ({ href: to, label, icon }))}
			besideBar
			action={
				<TabBarAction
					icon={QuillWrite01Icon}
					aria-label="Capture"
					aria-keyshortcuts="Meta+K"
					onClick={() => openCapture()}
					className="h-[60px] w-[60px] shadow-lg [&_svg]:size-6"
				/>
			}
		/>
	);
}
