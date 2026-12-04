import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { SettingsPage, SettingsSection } from "@/components/SettingsSection";
import { ClaudeSection } from "@/features/mcp/components/ClaudeSection";
import { getClaudeAccess } from "@/features/mcp/lib/grants-data";
import { originOf, resourceOf } from "@/features/mcp/lib/oauth";
import { getCurrentWorkspace } from "@/lib/session";

export default async function ClaudeSettingsPage() {
	const workspace = await getCurrentWorkspace();
	if (!workspace) redirect("/");
	const [claude, h] = await Promise.all([getClaudeAccess(workspace.id), headers()]);
	return (
		<SettingsPage title="Claude">
			<SettingsSection
				title="Connection"
				description="Let Claude (claude.ai, Claude Code) read seikatsu and, if you allow it, make changes."
			>
				<ClaudeSection
					url={resourceOf(originOf(h))}
					grants={claude.grants}
					writes={claude.writes}
				/>
			</SettingsSection>
		</SettingsPage>
	);
}
