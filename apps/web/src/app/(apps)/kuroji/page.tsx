import { format, subMonths } from "date-fns";
import { redirect } from "next/navigation";
import { after } from "next/server";
import type { CSSProperties } from "react";
import { auth } from "@/auth";
import { Page } from "@/components/Page";
import { PageTitle } from "@/components/PageTitle";
import { SectionHead } from "@/components/Section";
import { getBalances } from "@/features/kuroji/actions/balances";
import { getPendingCaptures } from "@/features/kuroji/actions/capture-data";
import {
	getAccounts,
	getBankProblem,
	getRecentTransactions,
	getTags,
	hasAnyTransactions,
	initializeWorkspace,
} from "@/features/kuroji/actions/data";
import { getPlan, getPlanSuggestions } from "@/features/kuroji/actions/plan-data";
import { getTaxMonths, getTaxSettings, getTaxView } from "@/features/kuroji/actions/tax-data";
import { getMonthlyTrends } from "@/features/kuroji/actions/trends";
import { AccountsOverview } from "@/features/kuroji/components/AccountsOverview";
import { BankSyncNotice } from "@/features/kuroji/components/BankSyncNotice";
import { CaptureInbox } from "@/features/kuroji/components/CaptureInbox";
import { CategoryBreakdown } from "@/features/kuroji/components/CategoryBreakdown";
import { ExpensesEmptyState } from "@/features/kuroji/components/ExpensesEmptyState";
import type { KurojiTab } from "@/features/kuroji/components/KurojiNavTabs";
import { MonthlyFlow } from "@/features/kuroji/components/MonthlyFlow";
import { OnboardingCard } from "@/features/kuroji/components/OnboardingCard";
import { OverviewFigures } from "@/features/kuroji/components/OverviewFigures";
import { PlanSuggestions } from "@/features/kuroji/components/PlanSuggestions";
import { PlanView } from "@/features/kuroji/components/PlanView";
import { TransactionTable } from "@/features/kuroji/components/TransactionTable";
import { displayBalance, rollupRoots } from "@/features/kuroji/lib/balance";
import { periodAfterSync } from "@/features/kuroji/lib/bank-health";
import { parseLocal } from "@/features/kuroji/lib/dates";
import { asOfLabel, periodQuery, resolvePeriod } from "@/features/kuroji/lib/period";
import { generateDueForWorkspace } from "@/features/kuroji/lib/recurring-runner";
import { flowAfterTax } from "@/features/kuroji/lib/tax";
import type { TransactionFilters } from "@/features/kuroji/lib/transaction-filters";
import { getUserToday } from "@/lib/timezone";

const VALID_TABS: KurojiTab[] = ["expense", "accounts", "transactions", "plan"];

export default async function KurojiPage({
	searchParams,
}: {
	searchParams: Promise<{
		tab?: string;
		from?: string;
		to?: string;
		all?: string;
		page?: string;
		account?: string;
		q?: string;
		sort?: string;
		dir?: string;
		tag?: string;
		trend?: string;
		month?: string;
	}>;
}) {
	const session = await auth();
	if (!session?.user?.id) redirect("/");

	const {
		tab: rawTab,
		from: rawFrom,
		to: rawTo,
		all: rawAll,
		page: rawPage,
		account: rawAccount,
		q: rawQ,
		sort: rawSort,
		dir: rawDir,
		tag: rawTag,
		trend: rawTrend,
		month: rawMonth,
	} = await searchParams;

	const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

	const tab: KurojiTab = VALID_TABS.includes(rawTab as KurojiTab)
		? (rawTab as KurojiTab)
		: "expense";

	const today = await getUserToday();
	const period = resolvePeriod({ from: rawFrom, to: rawTo, all: rawAll }, today);
	const { from, to, hasDateFilter } = period;

	const pageNum = rawPage && /^\d+$/.test(rawPage) ? Math.max(0, Number.parseInt(rawPage, 10)) : 0;
	const accountId = rawAccount && UUID.test(rawAccount) ? rawAccount : undefined;
	const q = rawQ?.trim() || undefined;
	const sortField = rawSort === "amount" ? "amount" : "date";
	const sortDir = rawDir === "asc" ? "asc" : "desc";
	const tagId = rawTag && UUID.test(rawTag) ? rawTag : undefined;

	const workspace = await initializeWorkspace(session.user.id);
	// The daily cron materializes recurring transactions; this only covers a missed run,
	// after the response is sent, so it never delays the page.
	const recurringDay = await getUserToday();
	after(() => generateDueForWorkspace(workspace, recurringDay));

	// Apple Pay payments waiting to be added: on every tab, right under the title (ui-rules.md
	// rule 13). It also opens `?capture=<id>` from a push.
	const captures = await getPendingCaptures(workspace.id);
	const inbox = (className?: string) => (
		<CaptureInbox
			workspaceId={workspace.id}
			baseCurrency={workspace.baseCurrency}
			captures={captures}
			className={className}
		/>
	);

	// ── Overview ────────────────────────────────────────────────────────────────
	if (tab === "expense") {
		const trendParam = rawTrend === "3m" || rawTrend === "1y" ? rawTrend : "6m";
		const trendMonths = trendParam === "3m" ? 3 : trendParam === "1y" ? 12 : 6;

		const [balances, trends, started, bankProblem, taxSettings] = await Promise.all([
			getBalances(workspace.id, from, to),
			getMonthlyTrends(
				workspace.id,
				hasDateFilter ? from : undefined,
				hasDateFilter ? to : undefined,
				trendMonths,
			),
			hasAnyTransactions(workspace.id),
			getBankProblem(workspace.id),
			getTaxSettings(workspace.id),
		]);
		const firstTrend = trends[0]?.month;
		const [taxes, taxMonths] = await Promise.all([
			getTaxView(taxSettings, from, to, today),
			firstTrend
				? getTaxMonths(taxSettings, `${firstTrend}-01`, hasDateFilter ? to : undefined)
				: [],
		]);
		const trendData = flowAfterTax(trends, taxMonths, taxSettings.contributions);

		// Each entry counted once: rollup roots only (a child under a same-type parent is
		// already in the parent's balance; one under another type's parent is not).
		const roots = rollupRoots(balances);
		const topLevel = (type: string, excludeOpeningBalance = false) =>
			roots
				.filter(
					(b) =>
						b.type === type &&
						!b.hidden &&
						(!excludeOpeningBalance || b.name !== "Opening Balance"),
				)
				.reduce((acc, b) => acc + Number(b.balance), 0);
		const income = displayBalance("INCOME", topLevel("INCOME"));
		const expenses = displayBalance("EXPENSE", topLevel("EXPENSE"));
		const assets = topLevel("ASSET");
		// Liabilities are stored negative; shown as what is owed (an overpaid one goes negative).
		const liabilities = displayBalance("LIABILITY", topLevel("LIABILITY", true));
		const query = periodQuery(
			new URLSearchParams(
				Object.entries({ from: rawFrom, to: rawTo, all: rawAll }).filter(
					(e): e is [string, string] => !!e[1],
				),
			),
		);

		return (
			<>
				{!started ? (
					<Page>
						{inbox("mb-10")}
						<OnboardingCard workspaceId={workspace.id} baseCurrency={workspace.baseCurrency} />
					</Page>
				) : (
					<Page className="space-y-10">
						<PageTitle title="Expenses" />
						{inbox()}
						<div className="space-y-4">
							{bankProblem && <BankSyncNotice problem={bankProblem} />}
							<OverviewFigures
								currency={workspace.baseCurrency}
								periodLabel={period.label}
								assets={assets}
								liabilities={liabilities}
								income={income}
								expenses={expenses}
								taxes={taxes}
							/>
						</div>

						<div
							className="grid animate-rise gap-10 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:gap-12"
							style={{ "--i": 4 } as CSSProperties}
						>
							<section aria-labelledby="spending-title">
								<SectionHead id="spending-title" title="Where it went" />
								{income === 0 && expenses === 0 ? (
									<ExpensesEmptyState
										from={from}
										to={to}
										syncGap={bankProblem && periodAfterSync(bankProblem, from) ? bankProblem : null}
									/>
								) : (
									<CategoryBreakdown
										balances={balances}
										currency={workspace.baseCurrency}
										periodQuery={query}
									/>
								)}
							</section>
							<MonthlyFlow
								data={trendData}
								currency={workspace.baseCurrency}
								trendParam={trendParam}
								hasDateFilter={hasDateFilter}
								searchParams={{ from: rawFrom, to: rawTo, all: rawAll }}
								range={{
									from:
										hasDateFilter && from
											? from.slice(0, 7)
											: format(subMonths(parseLocal(today), trendMonths - 1), "yyyy-MM"),
									to: hasDateFilter && to ? to.slice(0, 7) : today.slice(0, 7),
								}}
							/>
						</div>
					</Page>
				)}
			</>
		);
	}

	// ── Plan ────────────────────────────────────────────────────────────────────
	if (tab === "plan") {
		const month =
			rawMonth && /^\d{4}-(0[1-9]|1[0-2])$/.test(rawMonth) ? rawMonth : today.slice(0, 7);
		const plan = await getPlan(workspace.id, month);
		const nothingPlanned =
			plan.expense.length === 0 && plan.income.length === 0 && plan.funds.length === 0;
		const suggestions = nothingPlanned ? await getPlanSuggestions(workspace.id, month) : [];

		return (
			<Page>
				<PageTitle title="Plan" />
				{inbox("mb-10")}
				<PlanView
					data={plan}
					workspaceId={workspace.id}
					empty={
						<PlanSuggestions
							workspaceId={workspace.id}
							currency={workspace.baseCurrency}
							suggestions={suggestions}
						/>
					}
				/>
			</Page>
		);
	}

	// ── Accounts ────────────────────────────────────────────────────────────────
	if (tab === "accounts") {
		const [balances, accounts] = await Promise.all([
			getBalances(workspace.id, from, to),
			getAccounts(workspace.id),
		]);

		return (
			<Page>
				<PageTitle title="Accounts" />
				{inbox("mb-10")}
				<AccountsOverview
					balances={balances}
					accounts={accounts}
					currency={workspace.baseCurrency}
					workspaceId={workspace.id}
					periodLabel={period.label}
					asOfLabel={asOfLabel(to, today)}
				/>
			</Page>
		);
	}

	// ── Transactions ─────────────────────────────────────────────────────────────
	const filters: TransactionFilters = {
		from,
		to,
		accountIds: accountId ? [accountId] : undefined,
		tagId,
		q,
		sortField,
		sortDir,
	};
	const [recentTransactions, accounts, allTags, bankProblem] = await Promise.all([
		getRecentTransactions(workspace.id, filters, pageNum),
		getAccounts(workspace.id),
		getTags(workspace.id),
		getBankProblem(workspace.id),
	]);

	return (
		<Page className="animate-rise">
			{bankProblem && <BankSyncNotice problem={bankProblem} className="mb-4" />}
			<TransactionTable
				largeTitle
				notice={inbox("mb-10")}
				transactions={recentTransactions.rows}
				currency={workspace.baseCurrency}
				workspaceId={workspace.id}
				page={recentTransactions.page}
				hasMore={recentTransactions.hasMore}
				total={recentTransactions.total}
				filters={filters}
				accountFilterId={accountId}
				accountFilterName={accountId ? accounts.find((a) => a.id === accountId)?.name : undefined}
				tagFilterId={tagId}
				tagFilterName={tagId ? allTags.find((t) => t.id === tagId)?.name : undefined}
				searchQuery={q}
				dateFrom={from}
				dateTo={to}
				sortField={sortField}
				sortDir={sortDir}
			/>
		</Page>
	);
}
