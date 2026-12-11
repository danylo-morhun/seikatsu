import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { auth } from "@/auth";
import { AppFrame } from "@/components/AppFrame";
import { PageLoader } from "@/components/PageLoader";
import { Landing } from "@/features/auth/components/Landing";
import { CalendarView } from "@/features/calendar/components/CalendarView";
import { anchorOf, HOME_COOKIE, homeViewOf } from "@/features/calendar/lib/calendar";
import { ForgetOfflinePages } from "@/features/pwa/components/ForgetOfflinePages";
import { getCurrentWorkspace } from "@/lib/session";
import { getUserToday } from "@/lib/timezone";

type Search = { v?: string; d?: string; q?: string };

export default async function HomePage({ searchParams }: { searchParams: Promise<Search> }) {
	const session = await auth();

	if (!session) {
		return (
			<>
				<Landing />
				<ForgetOfflinePages />
			</>
		);
	}

	return (
		<AppFrame>
			<Suspense fallback={<PageLoader />}>
				<Calendar searchParams={searchParams} />
			</Suspense>
		</AppFrame>
	);
}

async function Calendar({ searchParams }: { searchParams: Promise<Search> }) {
	const [workspace, today, search, jar] = await Promise.all([
		getCurrentWorkspace(),
		getUserToday(),
		searchParams,
		cookies(),
	]);
	if (!workspace) return null;
	// A new user sets up their apps first.
	if (!workspace.onboardedAt) redirect("/welcome");
	// The widgets were a view of the home; they're the Apps page now.
	if (search.v === "widgets") redirect("/apps");
	// The URL's view, else the one last used on this device.
	return (
		<CalendarView
			ws={workspace}
			today={today}
			view={homeViewOf(search.v, jar.get(HOME_COOKIE)?.value)}
			anchor={anchorOf(search.d, today)}
			q={search.q?.slice(0, 100) ?? ""}
		/>
	);
}
