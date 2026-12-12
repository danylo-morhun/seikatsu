import { redirect } from "next/navigation";
import { Page } from "@/components/Page";
import { costsInCurrency, getCar, getCurrentVehicle } from "@/features/aisha/actions/data";
import { AishaWelcome } from "@/features/aisha/components/AishaWelcome";
import { NextView } from "@/features/aisha/components/NextView";
import { CURRENCY } from "@/features/aisha/lib/constants";
import { getCurrentWorkspace } from "@/lib/session";
import { getUserToday } from "@/lib/timezone";

export default async function AishaPage() {
	const [workspace, vehicle, today] = await Promise.all([
		getCurrentWorkspace(),
		getCurrentVehicle(),
		getUserToday(),
	]);
	if (!workspace) redirect("/");

	if (!vehicle) {
		return (
			<Page>
				<AishaWelcome workspaceId={workspace.id} />
			</Page>
		);
	}

	const car = await getCar(vehicle, today);
	const thisYear = await costsInCurrency(
		car.services.filter((s) => s.date.startsWith(today.slice(0, 4))),
		today,
	);

	return (
		<Page>
			<NextView
				car={{
					vehicle: car.vehicle,
					queue: car.queue,
					firstReading: car.firstReading,
					currentKm: car.currentKm,
					kmPerDay: car.kmPerDay,
					documentCount: car.documents.length,
				}}
				today={today}
				spent={{
					amount: thisYear.reduce((n, s) => n + (s.cost != null ? Number(s.cost) : 0), 0),
					services: thisYear.length,
					currency: CURRENCY,
				}}
			/>
		</Page>
	);
}
