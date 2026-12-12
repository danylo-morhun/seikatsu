"use client";

import { useSyncExternalStore } from "react";
import {
	type Filters,
	parseSavedFilters,
	SAVED_FILTERS_COOKIE,
	savedQueryFor,
	withSavedFilters,
} from "@/features/seiryu/lib/filters";

/**
 * The saved-filters cookie in the browser. The board writes it; the project list reads it, so
 * a project link already carries the filters the board will open with (no prefetched page
 * without them, and no redirect).
 */
const CHANGE_EVENT = "seiryu:saved-filters";

function readCookie() {
	return document.cookie.match(new RegExp(`(?:^|; )${SAVED_FILTERS_COOKIE}=([^;]*)`))?.[1] ?? "";
}

export function readSavedFilters() {
	return parseSavedFilters(readCookie());
}

/** Remembers the board's filters for the next visit and tells the project links. */
export function saveFilters(projectId: string, filters: Filters) {
	const saved = withSavedFilters(readSavedFilters(), projectId, filters);
	const value = encodeURIComponent(JSON.stringify(saved));
	if (value === readCookie()) return;
	document.cookie = `${SAVED_FILTERS_COOKIE}=${value}; path=/seiryu; max-age=31536000; samesite=lax`;
	window.dispatchEvent(new Event(CHANGE_EVENT));
}

function subscribe(onChange: () => void) {
	window.addEventListener(CHANGE_EVENT, onChange);
	return () => window.removeEventListener(CHANGE_EVENT, onChange);
}

/** The raw cookie, re-read whenever the board saves; "" on the server. */
export function useSavedFiltersRaw() {
	return useSyncExternalStore(subscribe, readCookie, () => "");
}

/** A board's link with the filters it reopens with. */
export function boardHref(projectId: string, savedRaw: string) {
	const query = savedQueryFor(parseSavedFilters(savedRaw), projectId);
	return query ? `/seiryu/${projectId}?${query}` : `/seiryu/${projectId}`;
}
