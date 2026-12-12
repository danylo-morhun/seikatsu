import { redirect } from "next/navigation";
import type { CSSProperties } from "react";
import { Page } from "@/components/Page";
import { PageTitle } from "@/components/PageTitle";
import { SectionHead } from "@/components/Section";
import { YearSwitch } from "@/components/YearSwitch";
import { costsInCurrency, getCar, getCurrentVehicle } from "@/features/aisha/actions/data";
import {
	MonthRows,
	YearFigures,
	YearServices,
	YearSkipped,
} from "@/features/aisha/components/YearSections";
import { CURRENCY } from "@/features/aisha/lib/constants";
import { skippedIn } from "@/features/aisha/lib/skipped";
import { carYear, carYears } from "@/features/aisha/lib/year";
import { getUserToday } from "@/lib/timezone";

const rise = (i: number) => ({ "--i": i }) as CSSProperties;

export default async function AishaYearPage({
	searchParams,
}: {
	searchParams: Promise<{ year?: string }>;
}) {
	const vehicle = await getCurrentVehicle();
	if (!vehicle) redirect("/aisha");

	const [{ year: rawYear }, today] = await Promise.all([searchParams, getUserToday()]);
	const car = await getCar(vehicle, today);
	const thisYear = Number(today.slice(0, 4));
	const years = carYears(
		[...car.readings.map((r) => r.date), ...car.services.map((s) => s.date)],
		thisYear,
	);
	const asked = Number(rawYear);
	const year = years.includes(asked) ? asked : thisYear;
	const stats = carYear(car.readings, await costsInCurrency(car.services, today), year);
	const skips = car.items
		.flatMap((item) =>
			skippedIn(
				item,
				car.services.filter((s) => s.items.some((i) => i.id === item.id)),
				car.readings,
				year,
				today,
			),
		)
		.sort((a, b) => a.due.localeCompare(b.due));
	const lastMonth = year === thisYear ? Number(today.slice(5, 7)) - 1 : 11;
	const currency = CURRENCY;

	return (
		<Page className="space-y-10">
			<PageTitle title={`${year}`} subtitle={`${vehicle.make} ${vehicle.model}`} />
			<div className="space-y-6">
				{years.length > 1 && <YearSwitch years={years} year={year} base="/aisha/year" />}
				<YearFigures year={stats} currency={currency} />
			</div>

			<div
				className="grid animate-rise gap-10 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:gap-12"
				style={rise(4)}
			>
				<section aria-labelledby="year-months">
					<SectionHead id="year-months" title="By month" className="mb-3" />
					<MonthRows year={stats} lastMonth={lastMonth} currency={currency} />
				</section>
				<div className="space-y-10">
					<section aria-labelledby="year-skipped">
						<SectionHead id="year-skipped" title="Skipped" className="mb-3" />
						<YearSkipped skips={skips} />
					</section>
					<section aria-labelledby="year-services">
						<SectionHead id="year-services" title="Services" className="mb-3" />
						<YearServices services={car.services.filter((s) => s.date.startsWith(String(year)))} />
					</section>
				</div>
			</div>
		</Page>
	);
}
