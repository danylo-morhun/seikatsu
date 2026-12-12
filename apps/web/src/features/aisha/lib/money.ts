// Visits paid in different currencies, summed in one. Pure; the rates come from Kuroji.

import type { YearService } from "./year";

export interface PricedVisit {
	date: string;
	cost: string | null;
	currency: string;
}

/**
 * Each visit's cost in `currency`, for totals: `rates` maps a currency to how much one unit is
 * in `currency`. A cost with no known rate counts as no cost rather than a wrong figure.
 */
export function costsIn(
	visits: PricedVisit[],
	currency: string,
	rates: Map<string, number | null>,
): YearService[] {
	return visits.map(({ date, cost, currency: from }) => {
		if (cost == null || from === currency) return { date, cost };
		const rate = rates.get(from);
		return { date, cost: rate != null ? (Number(cost) * rate).toFixed(2) : null };
	});
}
