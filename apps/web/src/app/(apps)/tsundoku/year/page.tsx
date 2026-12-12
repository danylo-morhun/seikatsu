import type { CSSProperties } from "react";
import { Page } from "@/components/Page";
import { PageTitle } from "@/components/PageTitle";
import { SectionHead } from "@/components/Section";
import { YearSwitch } from "@/components/YearSwitch";
import { getGoal } from "@/features/tsundoku/actions/goals";
import { getYearQuotes } from "@/features/tsundoku/actions/quotes";
import { getYearStats } from "@/features/tsundoku/actions/stats";
import { GoalSection } from "@/features/tsundoku/components/GoalSection";
import {
	MonthRows,
	QuoteFeed,
	ReadingCalendar,
	Records,
	TopRated,
	YearCovers,
	YearFigures,
} from "@/features/tsundoku/components/YearSections";
import { getUserToday } from "@/lib/timezone";

const rise = (i: number) => ({ "--i": i }) as CSSProperties;

export default async function TsundokuYearPage({
	searchParams,
}: {
	searchParams: Promise<{ year?: string }>;
}) {
	const [{ year: rawYear }, today] = await Promise.all([searchParams, getUserToday()]);
	const thisYear = Number(today.slice(0, 4));
	const asked = Number(rawYear);
	const year = Number.isInteger(asked) && asked >= 1900 && asked <= thisYear ? asked : thisYear;
	const isCurrent = year === thisYear;

	const [stats, goal, quotes] = await Promise.all([
		getYearStats(year),
		getGoal(year),
		getYearQuotes(year),
	]);

	const startOfYear = Date.UTC(year, 0, 1);
	const daysInYear = (Date.UTC(year + 1, 0, 1) - startOfYear) / 86_400_000;
	const dayOfYear = (Date.parse(`${today}T00:00:00Z`) - startOfYear) / 86_400_000 + 1;
	const yearShare = isCurrent ? dayOfYear / daysInYear : 1;
	const lastMonth = isCurrent ? Number(today.slice(5, 7)) - 1 : 11;

	return (
		<Page className="space-y-10">
			<PageTitle title={`${year} in books`} />
			<div className="space-y-6">
				{stats.years.length > 1 && (
					<YearSwitch years={stats.years} year={year} base="/tsundoku/year" />
				)}
				<YearFigures stats={stats} isCurrent={isCurrent} />
			</div>

			<div className="animate-rise" style={rise(4)}>
				<GoalSection
					year={year}
					target={goal?.targetBooks ?? null}
					booksRead={stats.finished.length}
					yearShare={yearShare}
				/>
			</div>

			<div
				className="grid animate-rise gap-10 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:gap-12"
				style={rise(5)}
			>
				<section aria-labelledby="year-covers">
					<SectionHead id="year-covers" title={<>Read in {year}</>} className="mb-3" />
					<YearCovers books={stats.finished} />
				</section>
				<section aria-labelledby="year-months">
					<SectionHead id="year-months" title="By month" className="mb-3" />
					<MonthRows stats={stats} lastMonth={lastMonth} />
				</section>
			</div>

			<section aria-labelledby="year-days" className="animate-rise" style={rise(6)}>
				<SectionHead
					id="year-days"
					title="Reading days"
					action={
						<span className="font-figures">
							{stats.days.length} {stats.days.length === 1 ? "day" : "days"}
						</span>
					}
					className="mb-3"
				/>
				<ReadingCalendar year={year} days={stats.days} today={today} />
			</section>

			<div
				className="grid animate-rise gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-12"
				style={rise(7)}
			>
				<section aria-labelledby="year-top">
					<SectionHead id="year-top" title="Best of the year" className="mb-3" />
					<TopRated books={stats.finished} />
				</section>
				<section aria-labelledby="year-quotes">
					<SectionHead id="year-quotes" title="Quotes" className="mb-3" />
					<QuoteFeed quotes={quotes} />
				</section>
			</div>

			{stats.finished.length > 0 && (
				<section aria-labelledby="year-records" className="animate-rise" style={rise(8)}>
					<SectionHead id="year-records" title="Records" className="mb-3" />
					<Records stats={stats} />
				</section>
			)}
		</Page>
	);
}
