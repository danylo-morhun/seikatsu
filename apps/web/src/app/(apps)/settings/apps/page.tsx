import Link from "next/link";
import { redirect } from "next/navigation";
import { SettingsPage, SettingsSection } from "@/components/SettingsSection";
import { ModulesForm } from "@/features/home/components/ModulesForm";
import { APPS_CONFIG } from "@/lib/app-themes";
import { isModule } from "@/lib/modules";
import { getCurrentWorkspace } from "@/lib/session";

export default async function AppsSettingsPage({
	searchParams,
}: {
	searchParams: Promise<{ off?: string }>;
}) {
	const [workspace, { off }] = await Promise.all([getCurrentWorkspace(), searchParams]);
	if (!workspace) redirect("/");
	// Sent here from a page of an app that's off.
	const asked = off && isModule(off) ? APPS_CONFIG[off].name : null;

	return (
		<SettingsPage title="Apps">
			{asked && (
				<p className="rounded-group bg-surface px-[var(--group-px)] py-3 text-sm">
					{asked} is off. Turn it on below to open it.
				</p>
			)}
			<SettingsSection
				title="Which apps are on"
				description="Off hides an app everywhere: the menus, the calendar, Capture, notifications and Claude. Its data stays."
			>
				<ModulesForm off={workspace.modulesOff} />
			</SettingsSection>
			<p className="px-1 text-sm text-muted-foreground">
				<Link
					href="/welcome?again"
					prefetch
					className="underline-offset-2 hover:text-foreground hover:underline"
				>
					Go through the setup again
				</Link>
			</p>
		</SettingsPage>
	);
}
