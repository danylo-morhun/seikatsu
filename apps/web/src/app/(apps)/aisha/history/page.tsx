import { redirect } from "next/navigation";
import { Page } from "@/components/Page";
import { getCar, getChromeData, getCurrentVehicle } from "@/features/aisha/actions/data";
import { type HistoryReading, HistoryView } from "@/features/aisha/components/HistoryView";
import { carYears } from "@/features/aisha/lib/year";
import { getUserToday } from "@/lib/timezone";

// Every save re-renders the page and resends the list; the full history is one click away.
const RECENT_SERVICES = 50;

export default async function AishaHistoryPage({
	searchParams,
}: {
	searchParams: Promise<{ all?: string; year?: string }>;
}) {
	const vehicle = await getCurrentVehicle();
	if (!vehicle) redirect("/aisha");

	const [{ all, year: rawYear }, today] = await Promise.all([searchParams, getUserToday()]);
	const [car, chrome] = await Promise.all([getCar(vehicle, today), getChromeData()]);
	if (!chrome) redirect("/aisha");

	// Newest first, each with how far the car went since the reading before it.
	const readings: HistoryReading[] = car.readings
		.map((r, i) => ({ ...r, delta: i > 0 ? r.km - car.readings[i - 1].km : null }))
		.reverse();

	// ?year= narrows both lists to one year; any other value shows everything.
	const years = carYears(
		[...car.readings.map((r) => r.date), ...car.services.map((s) => s.date)],
		Number(today.slice(0, 4)),
	);
	const year = years.includes(Number(rawYear)) ? Number(rawYear) : null;
	const inYear = (d: { date: string }) => year == null || d.date.startsWith(String(year));
	const services = car.services.filter(inYear);

	return (
		<Page>
			<HistoryView
				car={chrome}
				services={all || year ? services : services.slice(0, RECENT_SERVICES)}
				serviceCount={services.length}
				readings={readings.filter(inYear)}
				readingTotal={readings.length}
				years={years}
				year={year}
			/>
		</Page>
	);
}
