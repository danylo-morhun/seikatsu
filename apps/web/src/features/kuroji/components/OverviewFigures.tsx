import { Figure, type FigureProps, Figures } from "@/components/Figures";
import type { TaxView } from "@/features/kuroji/actions/tax-data";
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
	/** Set once some income is taxed: income is shown after tax, and paying it isn't spending. */
	taxes: TaxView | null;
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
	taxes,
}: Props) {
	const netWorth = assets - liabilities;
	const incomeAfterTax = income - (taxes?.tax ?? 0);
	const spent = expenses - (taxes?.paid ?? 0);
	const net = incomeAfterTax - spent;
	const setAside = taxes?.toSetAside ?? 0;
	const notes = [
		setAside >= 0.5 && `${formatCurrency(setAside, currency)} to set aside for taxes`,
		// Debts only earn a mention when there are any.
		liabilities !== 0 &&
			`${formatCurrency(assets, currency)} assets · ${formatCurrency(liabilities, currency)} debts`,
	].filter(Boolean);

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
					note={notes.length > 0 ? notes.join(" · ") : undefined}
				/>
				<MoneyFigure
					index={1}
					label={`Income · ${periodLabel}`}
					value={incomeAfterTax}
					currency={currency}
					tone={incomeAfterTax < 0 ? "negative" : "positive"}
					note={
						taxes && taxes.tax > 0 ? `${formatCurrency(income, currency)} before tax` : undefined
					}
				/>
				<MoneyFigure
					index={2}
					label={`Expenses · ${periodLabel}`}
					value={spent}
					currency={currency}
					note={
						taxes && taxes.paid !== 0
							? `+ ${formatCurrency(taxes.paid, currency)} taxes`
							: undefined
					}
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
