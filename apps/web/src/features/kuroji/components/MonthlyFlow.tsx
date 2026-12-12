import { cn } from "@seikatsu/ui";
import Link from "next/link";
import { EmptyNote, SectionHead } from "@/components/Section";
import type { MonthlyTrend } from "@/features/kuroji/actions/trends";
import { formatCurrency } from "@/features/kuroji/lib/format";
import { flowRows } from "@/features/kuroji/lib/monthly-flow";
import { BAR_FILL, barClip } from "@/lib/bar";

const RANGES = [
	{ label: "3M", value: "3m" },
	{ label: "6M", value: "6m" },
	{ label: "1Y", value: "1y" },
] as const;

interface Props {
	data: MonthlyTrend[];
	currency: string;
	trendParam: string;
	/** A custom period fixes the months shown, so the range switch is hidden. */
	hasDateFilter: boolean;
	/** Current search params, to keep the rest of the URL when switching range. */
	searchParams: Record<string, string | undefined>;
	/** First and last month shown (YYYY-MM); runs of empty months fold into one row. */
	range: { from: string; to: string };
}

function monthLabel(month: string, withYear: boolean) {
	const d = new Date(`${month.slice(0, 7)}-01T00:00:00Z`);
	return new Intl.DateTimeFormat("en", {
		month: "short",
		...(withYear ? { year: "2-digit" } : {}),
		timeZone: "UTC",
	}).format(d);
}

/** "Mar – Jun 2025", or "Nov 2024 – Feb 2025" across years; full years, never "Jan 15". */
function gapLabel(from: string, to: string) {
	const year = (m: string) => m.slice(0, 4);
	const start = monthLabel(from, false);
	const end = `${monthLabel(to, false)} ${year(to)}`;
	return year(from) === year(to) ? `${start} – ${end}` : `${start} ${year(from)} – ${end}`;
}

/**
 * Income against spending, one row per month, newest first. Both bars share one scale;
 * the right column says the only thing that matters about the month: what was left.
 */
export function MonthlyFlow({
	data,
	currency,
	trendParam,
	hasDateFilter,
	searchParams,
	range,
}: Props) {
	const rows = flowRows(data, range.from, range.to);
	const max = Math.max(1, ...data.flatMap((m) => [m.income, m.expenses]));
	const multiYear = range.from.slice(0, 4) !== range.to.slice(0, 4);

	function rangeHref(value: string) {
		const params = new URLSearchParams();
		for (const [k, v] of Object.entries(searchParams)) if (v) params.set(k, v);
		if (value === "6m") params.delete("trend");
		else params.set("trend", value);
		const qs = params.toString();
		return qs ? `/kuroji?${qs}` : "/kuroji";
	}

	return (
		<section aria-labelledby="flow-title">
			<SectionHead
				id="flow-title"
				title="Monthly flow"
				note={
					// The legend sits with the bars it explains (ui-rules.md rule 3).
					rows.length > 0 && (
						<span className="inline-flex items-center gap-3 text-[11px]">
							<span className="flex items-center gap-1.5">
								<span aria-hidden className="h-1.5 w-3 rounded-full bg-positive" />
								Income
							</span>
							<span className="flex items-center gap-1.5">
								<span aria-hidden className="h-1.5 w-3 rounded-full bg-foreground/70" />
								Spent
							</span>
						</span>
					)
				}
				action={
					!hasDateFilter && (
						<nav aria-label="Range" className="relative flex rounded-button bg-surface p-0.5">
							{/* One chip slides under the chosen range; segments share a width so it can. */}
							<span
								aria-hidden
								className="absolute inset-y-0.5 left-0.5 w-9 rounded-button-inset bg-surface-2 shadow-sm transition-transform duration-400 ease-spring-snap motion-reduce:transition-none"
								style={{
									transform: `translateX(${
										Math.max(
											RANGES.findIndex((r) => r.value === trendParam),
											0,
										) * 100
									}%)`,
								}}
							/>
							{RANGES.map((r) => (
								<Link
									key={r.value}
									href={rangeHref(r.value)}
									prefetch
									aria-current={trendParam === r.value ? "true" : undefined}
									className={cn(
										"relative w-9 rounded-button-inset py-1 text-center text-xs font-medium text-muted-foreground transition-colors hover:text-foreground",
										trendParam === r.value && "text-foreground",
									)}
								>
									{r.label}
								</Link>
							))}
						</nav>
					)
				}
			/>

			{rows.length === 0 ? (
				<EmptyNote>No income or spending in this range.</EmptyNote>
			) : (
				<ol className="inset-group">
					{rows.map((m, i) => {
						if (m.kind === "gap") {
							return (
								<li key={m.from} className="py-2.5 text-xs text-muted-foreground">
									{gapLabel(m.from, m.to)} · no activity
								</li>
							);
						}
						const net = m.income - m.expenses;
						return (
							<li
								key={m.month}
								className="grid grid-cols-[3.25rem_minmax(0,1fr)_auto] items-center gap-x-3 py-2.5"
							>
								<span className="text-xs text-muted-foreground">
									{monthLabel(m.month, multiYear)}
								</span>
								<span className="flex flex-col gap-1" aria-hidden>
									<span className="h-1.5 rounded-full bg-surface-2">
										<span
											className={cn("block h-full rounded-full bg-positive", BAR_FILL)}
											style={barClip(m.income / max, i)}
										/>
									</span>
									<span className="h-1.5 rounded-full bg-surface-2">
										<span
											className={cn("block h-full rounded-full bg-foreground/70", BAR_FILL)}
											style={barClip(m.expenses / max, i)}
										/>
									</span>
								</span>
								<span className="text-right">
									<span
										className={cn(
											"block font-figures text-sm font-medium",
											net < 0
												? "text-negative"
												: net > 0
													? "text-positive"
													: "text-muted-foreground",
										)}
									>
										<span className="sr-only">Left </span>
										{net > 0 ? "+" : ""}
										{formatCurrency(net, currency)}
									</span>
									<span className="block text-[11px] text-muted-foreground">
										<span className="sr-only">, income </span>
										{formatCurrency(m.income, currency)}
										<span className="sr-only">, spent</span> /{" "}
										{formatCurrency(m.expenses, currency)}
									</span>
								</span>
							</li>
						);
					})}
				</ol>
			)}
		</section>
	);
}
