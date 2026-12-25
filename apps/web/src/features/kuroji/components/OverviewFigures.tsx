import { Figure, type FigureProps, Figures } from "@/components/Figures";
import { AnimatedAmount } from "@/features/kuroji/components/AnimatedAmount";
import { LockedAccounts } from "@/features/kuroji/components/LockedAccounts";
import { formatCurrency } from "@/features/kuroji/lib/format";

interface Props {
	currency: string;
	periodLabel: string;
	assets: number;
	liabilities: number;
	income: number;
	expenses: number;
}

/** A figure in money: counts up in the workspace's currency. */
export function MoneyFigure({
	value,
	currency,
	...figure
}: Omit<FigureProps, "value" | "unit" | "of" | "decimals"> & { value: number; currency: string }) {
	return <Figure {...figure} value={<AnimatedAmount value={value} currency={currency} />} />;
}

/**
 * The period at a glance. Hierarchy comes from figure size, not boxes: net worth leads,
 * the period's flows follow, separated by hairlines.
 */
export function OverviewFigures({
	currency,
	periodLabel,
	assets,
	liabilities,
	income,
	expenses,
}: Props) {
	const netWorth = assets - liabilities;
	const net = income - expenses;

	return (
		<LockedAccounts>
			<Figures>
				<MoneyFigure
					lead
					index={0}
					label="Net worth"
					value={netWorth}
					currency={currency}
					tone={netWorth < 0 ? "negative" : undefined}
					note={
						// Debts only earn a mention when there are any.
						liabilities !== 0
							? `${formatCurrency(assets, currency)} assets · ${formatCurrency(liabilities, currency)} debts`
							: undefined
					}
				/>
				<MoneyFigure
					index={1}
					label={`Income · ${periodLabel}`}
					value={income}
					currency={currency}
					tone="positive"
				/>
				<MoneyFigure
					index={2}
					label={`Expenses · ${periodLabel}`}
					value={expenses}
					currency={currency}
				/>
				<MoneyFigure
					index={3}
					label="Net flow"
					value={net}
					currency={currency}
					tone={net < 0 ? "negative" : net > 0 ? "positive" : undefined}
					note={net < 0 ? "Spent more than earned" : net > 0 ? "Earned more than spent" : undefined}
				/>
			</Figures>
		</LockedAccounts>
	);
}
