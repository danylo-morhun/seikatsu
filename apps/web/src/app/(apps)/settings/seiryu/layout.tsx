import { getProjects, getSidebarCards } from "@/features/seiryu/actions/projects";
import { SeiryuNavTabs } from "@/features/seiryu/components/SeiryuNavTabs";
import { getCurrentWorkspace } from "@/lib/session";

// Seiryu's settings are a Seiryu tab on phones: keep its bottom navigation here too.
export default async function SeiryuSettingsLayout({ children }: { children: React.ReactNode }) {
	const workspace = await getCurrentWorkspace();
	const [projects, sidebarCards] = workspace
		? await Promise.all([getProjects(), getSidebarCards()])
		: [[], { today: "", cards: [] }];

	return (
		<>
			{children}
			{workspace && <SeiryuNavTabs projects={projects} sidebarCards={sidebarCards} />}
		</>
	);
}
