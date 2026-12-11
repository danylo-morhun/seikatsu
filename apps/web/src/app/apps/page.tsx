import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { AppFrame } from "@/components/AppFrame";
import { HOME_COOKIE, homeViewOf } from "@/features/calendar/lib/calendar";
import { AppsView } from "@/features/home/components/AppsView";
import { getStarted } from "@/features/home/lib/today";
import { getCurrentWorkspace } from "@/lib/session";
import { getUserToday } from "@/lib/timezone";

/** Every app that's on, as the user's widgets. */
export default async function AppsPage() {
	const session = await auth();
	if (!session) redirect("/");
	const [workspace, today, jar] = await Promise.all([
		getCurrentWorkspace(),
		getUserToday(),
		cookies(),
	]);
	if (!workspace) redirect("/");
	if (!workspace.onboardedAt) redirect("/welcome");
	// Which apps are in use decides the tiles; each tile's figures then stream in on their own.
	const started = await getStarted(workspace);
	return (
		<AppFrame>
			<AppsView
				ws={workspace}
				today={today}
				started={started}
				calendar={homeViewOf(undefined, jar.get(HOME_COOKIE)?.value)}
			/>
		</AppFrame>
	);
}
