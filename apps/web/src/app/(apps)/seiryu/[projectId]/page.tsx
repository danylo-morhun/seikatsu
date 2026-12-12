import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getBoard } from "@/features/seiryu/actions/cards";
import { getProjects } from "@/features/seiryu/actions/projects";
import { KanbanBoard } from "@/features/seiryu/components/KanbanBoard";
import { toArchivedRows } from "@/features/seiryu/lib/archive";
import {
	hasFilterParams,
	parseSavedFilters,
	SAVED_FILTERS_COOKIE,
	savedQueryFor,
} from "@/features/seiryu/lib/filters";
import { getUserTimeZone, getUserToday } from "@/lib/timezone";

export default async function SeiryuProjectPage({
	params,
	searchParams,
}: {
	params: Promise<{ projectId: string }>;
	searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
	const [{ projectId }, query, cookieStore] = await Promise.all([params, searchParams, cookies()]);

	// Back on a board with no filters in the link: the last filters come back (see withSavedFilters).
	const current = new URLSearchParams();
	for (const [key, value] of Object.entries(query)) {
		for (const v of Array.isArray(value) ? value : value === undefined ? [] : [value])
			current.append(key, v);
	}
	if (!hasFilterParams(current)) {
		const saved = savedQueryFor(
			parseSavedFilters(cookieStore.get(SAVED_FILTERS_COOKIE)?.value),
			projectId,
		);
		if (saved) {
			const next = new URLSearchParams(saved);
			for (const [key, value] of current) next.append(key, value);
			redirect(`/seiryu/${projectId}?${next.toString()}`);
		}
	}

	const [projects, board, today, timeZone] = await Promise.all([
		getProjects(),
		getBoard(projectId),
		getUserToday(),
		getUserTimeZone(),
	]);
	const project = projects.find((p) => p.id === projectId);

	// Stale links (a deleted project) land on the Seiryu index instead of a 404.
	if (!project || !board) redirect("/seiryu");

	return (
		<Suspense>
			<KanbanBoard
				project={{ id: project.id, name: project.name }}
				today={today}
				columns={board.columns}
				cards={board.cards}
				projectLabels={board.labels}
				groups={board.groups}
				archived={toArchivedRows(board.archived, timeZone)}
				archivedTotal={board.archivedTotal}
			/>
		</Suspense>
	);
}
