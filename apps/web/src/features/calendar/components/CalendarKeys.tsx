"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { startNavigationProgress } from "@/components/NavigationProgress";
import { type CalendarView, HOME_COOKIE } from "@/features/calendar/lib/calendar";
import { pageKey } from "@/lib/capture-shortcut";

const YEAR = 60 * 60 * 24 * 365;

/**
 * The calendar's keys: M W D L pick its view, C swaps the calendar and the apps; in the
 * calendar, [ and ] step back and ahead and T comes back to today. The view shown is remembered
 * on this device, so the home opens on it next time.
 */
export function CalendarKeys({
	view,
	hrefs,
}: {
	/** The calendar view shown; none on the apps page. */
	view?: CalendarView;
	/** Where each key goes from here. */
	hrefs: Partial<Record<string, string>>;
}) {
	const router = useRouter();

	useEffect(() => {
		if (view) document.cookie = `${HOME_COOKIE}=${view}; path=/; max-age=${YEAR}; samesite=lax`;
	}, [view]);

	useEffect(() => {
		function onKeyDown(e: KeyboardEvent) {
			const k = pageKey(e);
			const href = k ? hrefs[k] : undefined;
			if (!href) return;
			e.preventDefault();
			startNavigationProgress();
			router.push(href);
		}
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [router, hrefs]);

	return null;
}
