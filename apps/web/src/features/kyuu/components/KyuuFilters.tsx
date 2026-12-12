"use client";

import { Search01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Input, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@seikatsu/ui";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { startNavigationProgress } from "@/components/NavigationProgress";
import { pageKey } from "@/lib/capture-shortcut";
import { CARRY_PARAMS } from "../lib/carry-params";
import { STATUS_CONFIG, type Status } from "../lib/stages";
import { KyuuDateRangeFilter } from "./KyuuDateRangeFilter";

/** The table's own filters, cleared with the shared ones but not carried to Stats. */
const OWN_PARAMS = ["status"] as const;

/**
 * Search, source, how it was sent, when: shared by All and Stats through the URL.
 * `statuses` (All only) adds a status pick among the view's statuses.
 */
export function KyuuFilters({
	sources,
	statuses,
}: {
	sources: string[];
	statuses?: readonly Status[];
}) {
	const router = useRouter();
	const pathname = usePathname();
	const searchParams = useSearchParams();
	const urlQuery = searchParams.get("q") ?? "";
	const [query, setQuery] = useState(urlQuery);
	const inputRef = useRef<HTMLInputElement>(null);
	// The q this input pushed last. When that push lands, the user may already have typed
	// more, so only a URL change from elsewhere (back, clear, link) resets the input.
	const pushed = useRef(urlQuery);

	function setParam(key: string, value: string | null) {
		const params = new URLSearchParams(searchParams.toString());
		if (value === null) params.delete(key);
		else params.set(key, value);
		params.delete("page");
		startNavigationProgress();
		router.push(`${pathname}?${params.toString()}`);
	}

	useEffect(() => {
		if (urlQuery === pushed.current) return;
		pushed.current = urlQuery;
		setQuery(urlQuery);
	}, [urlQuery]);

	useEffect(() => {
		if (query.trim() === urlQuery) return;
		const timer = setTimeout(() => {
			pushed.current = query.trim();
			setParam("q", query.trim() || null);
		}, 350);
		return () => clearTimeout(timer);
	}, [query, urlQuery]);

	// "/" jumps to the search.
	useEffect(() => {
		function onKeyDown(e: KeyboardEvent) {
			if (pageKey(e) !== "/") return;
			e.preventDefault();
			inputRef.current?.focus();
		}
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, []);

	const source = searchParams.get("source") ?? "all";
	const method = searchParams.get("method") ?? "all";
	const status = searchParams.get("status") ?? "all";
	const filtered = [...CARRY_PARAMS, ...OWN_PARAMS].some((k) => searchParams.get(k));

	function clearAll() {
		const params = new URLSearchParams(searchParams.toString());
		for (const k of [...CARRY_PARAMS, ...OWN_PARAMS, "page"]) params.delete(k);
		setQuery("");
		pushed.current = "";
		const qs = params.toString();
		startNavigationProgress();
		router.push(qs ? `${pathname}?${qs}` : pathname);
	}

	return (
		<div className="flex flex-wrap items-center gap-2">
			<div className="relative min-w-0 flex-1 max-sm:basis-full sm:max-w-xs sm:basis-56">
				<HugeiconsIcon
					icon={Search01Icon}
					className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
				/>
				<Input
					ref={inputRef}
					type="search"
					aria-label="Search company or role"
					aria-keyshortcuts="/"
					placeholder="Company or role"
					className="rounded-button border-(--search-border) bg-(--search-bg) pl-8"
					value={query}
					onChange={(e) => setQuery(e.target.value)}
					onKeyDown={(e) => {
						if (e.key === "Escape") e.currentTarget.blur();
					}}
				/>
			</div>

			{statuses && statuses.length > 1 && (
				<Select value={status} onValueChange={(v) => setParam("status", v === "all" ? null : v)}>
					<SelectTrigger
						aria-label="Status"
						className="w-36 max-sm:w-auto max-sm:min-w-0 max-sm:grow max-sm:basis-[40%]"
					>
						<SelectValue>{STATUS_CONFIG[status as Status]?.label ?? "Any status"}</SelectValue>
					</SelectTrigger>
					<SelectContent>
						<SelectItem value="all">Any status</SelectItem>
						{statuses.map((s) => (
							<SelectItem key={s} value={s}>
								{STATUS_CONFIG[s].label}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			)}

			{sources.length > 0 && (
				<Select value={source} onValueChange={(v) => setParam("source", v === "all" ? null : v)}>
					<SelectTrigger
						aria-label="Source"
						className="w-36 max-sm:w-auto max-sm:min-w-0 max-sm:grow max-sm:basis-[40%]"
					>
						{/* Named here too: the server renders no item to read the label from. */}
						<SelectValue>{source === "all" ? "Any source" : source}</SelectValue>
					</SelectTrigger>
					<SelectContent>
						<SelectItem value="all">Any source</SelectItem>
						{sources.map((s) => (
							<SelectItem key={s} value={s}>
								{s}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			)}

			<Select value={method} onValueChange={(v) => setParam("method", v === "all" ? null : v)}>
				<SelectTrigger
					aria-label="How it was sent"
					className="w-36 max-sm:w-auto max-sm:min-w-0 max-sm:grow max-sm:basis-[40%]"
				>
					<SelectValue>
						{method === "auto"
							? "By the pipeline"
							: method === "manual"
								? "By hand"
								: "Sent any way"}
					</SelectValue>
				</SelectTrigger>
				<SelectContent>
					<SelectItem value="all">Sent any way</SelectItem>
					<SelectItem value="auto">By the pipeline</SelectItem>
					<SelectItem value="manual">By hand</SelectItem>
				</SelectContent>
			</Select>

			<KyuuDateRangeFilter />

			{filtered && (
				<button
					type="button"
					onClick={clearAll}
					className="h-9 shrink-0 rounded-md px-2.5 text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
				>
					Clear
				</button>
			)}
		</div>
	);
}
