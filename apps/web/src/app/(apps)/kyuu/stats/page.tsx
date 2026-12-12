import { Page } from "@/components/Page";
import { getSources, getStats } from "@/features/kyuu/actions/applications";
import { StatsView } from "@/features/kyuu/components/StatsView";
import { parseKyuuFilters, type RawKyuuSearchParams } from "@/features/kyuu/lib/search-params";

export default async function KyuuStatsPage({
	searchParams,
}: {
	searchParams: Promise<RawKyuuSearchParams>;
}) {
	const filters = parseKyuuFilters(await searchParams);
	const [stats, sources] = await Promise.all([getStats(filters), getSources()]);

	return (
		<Page>
			<StatsView stats={stats} sources={sources.map((s) => s.source)} />
		</Page>
	);
}
