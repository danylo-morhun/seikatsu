import { getProjects } from "@/features/seiryu/actions/projects";
import { FocusView } from "@/features/seiryu/components/FocusView";
import { SeiryuWelcome } from "@/features/seiryu/components/SeiryuWelcome";
import { isAssignee } from "@/features/seiryu/lib/assignee";
import { getFocus } from "@/features/seiryu/lib/focus-data";

export default async function SeiryuPage({
	searchParams,
}: {
	searchParams: Promise<{ assignee?: string }>;
}) {
	const { assignee: asked } = await searchParams;
	const assignee = isAssignee(asked) ? asked : "me";
	const [projects, focus] = await Promise.all([getProjects(), getFocus(assignee)]);
	if (projects.length === 0) return <SeiryuWelcome />;

	return (
		<FocusView
			sections={focus.sections}
			today={focus.today}
			projectCount={projects.length}
			assignee={assignee}
			others={focus.others}
		/>
	);
}
