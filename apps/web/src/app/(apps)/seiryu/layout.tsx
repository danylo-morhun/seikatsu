import { redirect } from "next/navigation";
import { auth } from "@/auth";
import {
	getClaudeOpenCount,
	getProjects,
	getSidebarCards,
} from "@/features/seiryu/actions/projects";
import { SeiryuLayout } from "@/features/seiryu/components/SeiryuLayout";
import { getCurrentWorkspace, requireModule } from "@/lib/session";

export default async function SeiryuRootLayout({ children }: { children: React.ReactNode }) {
	await requireModule("/seiryu");
	const workspace = await getCurrentWorkspace();
	if (!workspace) redirect("/");

	const [projects, sidebarCards, claudeCount, session] = await Promise.all([
		getProjects(),
		getSidebarCards(),
		getClaudeOpenCount(),
		auth(),
	]);
	const user = { name: session?.user?.name ?? null, image: session?.user?.image ?? null };

	return (
		<SeiryuLayout
			projects={projects}
			sidebarCards={sidebarCards}
			claudeCount={claudeCount}
			user={user}
		>
			{children}
		</SeiryuLayout>
	);
}
