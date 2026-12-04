import { cn } from "@seikatsu/ui";
import Link from "next/link";
import { DropDay } from "@/features/calendar/components/Drag";
import { NewOnDay } from "@/features/calendar/components/Events";
import { Chip, Lanes, Recap, Seals } from "@/features/calendar/components/parts";
import { type DayFigures, hrefOf } from "@/features/calendar/lib/calendar";
import { barsOf, type CalDay } from "@/features/calendar/lib/events";
import type { Money } from "@/features/week/lib/week";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
/** Rows a cell has room for (bars, the recap, chips and "n more" all count). */
const SHOWN = 3;

/**
 * The month in whole weeks. A day ahead lists what's planned on it; a day behind sums up what it
 * held, each figure sealed by its app; its rows are a click away in the day view. Each cell
 * opens its day.
 */
export function MonthGrid({
	days,
	figures,
	month,
	today,
	money,
}: {
	days: CalDay[];
	figures: Map<string, DayFigures>;
	/** "YYYY-MM": days outside it are quieter. */
	month: string;
	today: string;
	money: Money;
}) {
	const weeks = days.length / 7;
	// Each week's several-day events as bars across it.
	const laid = Array.from({ length: weeks }, (_, w) => barsOf(days.slice(w * 7, w * 7 + 7)));
	return (
		<div className="group-card overflow-hidden p-0!">
			<div className="grid grid-cols-7 border-b border-rule">
				{WEEKDAYS.map((d, i) => (
					<div
						key={d}
						className={cn(
							"px-1 py-2 text-center text-[11px] font-medium text-muted-foreground sm:px-3 sm:text-left",
							i >= 5 && "text-muted-foreground/70",
						)}
					>
						{d}
					</div>
				))}
			</div>
			<ol
				aria-label="Days"
				className={cn(
					"grid grid-cols-7",
					// The month fills the screen on a desktop; a phone keeps its cells compact.
					weeks === 6
						? "md:h-[max(36rem,calc(100dvh-15rem))] md:grid-rows-6"
						: "md:h-[max(32rem,calc(100dvh-15rem))] md:grid-rows-5",
				)}
			>
				{days.map((d, i) => {
					const outside = d.date.slice(0, 7) !== month;
					const week = laid[Math.floor(i / 7)];
					const col = i % 7;
					const plan = week?.rest[col] ?? d.plan;
					const lanes = week?.lanes[col] ?? 0;
					const bars = (week?.bars ?? []).filter((b) => b.col === col);
					const figs = d.date <= today ? figures.get(d.date) : undefined;
					const recap =
						!!figs && figs.spent + figs.ticks + figs.cardsDone + figs.pages + figs.km > 0;
					// The lanes and the recap count against the rows a cell has room for; when the
					// plan doesn't fit, "n more" takes the last row.
					const free = Math.max(0, SHOWN - lanes - (recap ? 1 : 0));
					const room = plan.length > free ? Math.max(0, free - 1) : free;
					return (
						<li
							key={d.date}
							className={cn(
								"group/cell relative min-h-16 min-w-0 border-rule transition-colors duration-150 ease-out hover:bg-surface/70 sm:min-h-28",
								i % 7 !== 6 && "border-r",
								i < days.length - 7 && "border-b",
								(i % 7 >= 5 || d.past) && "bg-foreground/[0.018]",
							)}
						>
							<DropDay date={d.date} className="flex h-full flex-col gap-1 p-1 sm:p-1.5">
								<Link
									href={hrefOf("day", d.date, today)}
									prefetch={false}
									aria-label={`Open ${d.date}`}
									className="absolute inset-0 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
								/>
								<div className="relative flex items-center justify-center sm:justify-between">
									<span
										className={cn(
											"relative flex size-6 items-center justify-center rounded-full text-xs font-medium tabular-nums",
											d.isToday
												? "bg-primary font-semibold text-primary-foreground"
												: outside
													? "text-muted-foreground/40"
													: d.past
														? "text-muted-foreground"
														: "text-foreground",
										)}
									>
										{Number(d.date.slice(8))}
									</span>
									<NewOnDay date={d.date} label={d.date} />
								</div>
								{/* Several-day events, level across the week: right under the dates. */}
								{lanes > 0 && (
									<div className="relative flex flex-col gap-0.5 max-sm:hidden">
										<Lanes n={lanes} bars={bars} />
									</div>
								)}
								{/* A phone's cell: the kanji of the apps with something on. */}
								<span className={cn("relative sm:hidden", outside && "opacity-40")}>
									<Seals apps={[...new Set([...d.plan, ...d.done].map((e) => e.app))]} />
								</span>
								<div
									className={cn(
										"relative flex min-h-0 flex-1 flex-col gap-0.5 overflow-hidden max-sm:hidden",
										outside && "opacity-45",
									)}
								>
									{figs && <Recap figures={figs} money={money} className="px-1 pb-0.5" />}
									{plan.slice(0, room).map((e) => (
										<Chip key={e.key} entry={e} date={d.date} />
									))}
								</div>
								{/* Outside the clipped list, so a short cell clips chips, never this. */}
								{plan.length > room && (
									<Link
										href={hrefOf("day", d.date, today)}
										prefetch={false}
										className={cn(
											"relative shrink-0 self-start rounded-[0.45rem] px-1.5 text-[11px] leading-4 font-medium text-muted-foreground outline-none transition-colors duration-150 ease-out hover:bg-surface hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring max-sm:hidden",
											outside && "opacity-45",
										)}
									>
										{plan.length - room} more
									</Link>
								)}
							</DropDay>
						</li>
					);
				})}
			</ol>
		</div>
	);
}
