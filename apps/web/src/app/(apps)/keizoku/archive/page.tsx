import { Page } from "@/components/Page";
import { PageTitle } from "@/components/PageTitle";
import { getArchivedHabits } from "@/features/keizoku/actions/habits";
import { ArchivedHabits } from "@/features/keizoku/components/HabitLists";

export default async function KeizokuArchivePage() {
	const habits = await getArchivedHabits();

	return (
		<Page width="reading">
			<PageTitle
				title="Archive"
				subtitle="Off Today, history kept. Their days still count in the Year."
			/>
			<ArchivedHabits habits={habits} />
		</Page>
	);
}
