import { shiftMonth } from "./plan";

/** Longer than this isn't a plan, only arithmetic. */
const MAX_MONTHS = 600;

/**
 * The month (YYYY-MM) the last payment falls in, at `payment` a month from the next due day on;
 * with no due day, from next month. Null when nothing is owed or no payment is set.
 */
export function payoffMonth(
	owed: number,
	payment: number | null,
	dueDay: number | null,
	today: string,
): string | null {
	if (owed < 0.005 || !payment) return null;
	const payments = Math.ceil((owed - 0.005) / payment);
	if (payments > MAX_MONTHS) return null;
	const thisMonth = dueDay !== null && dueDay >= Number(today.slice(8, 10));
	return shiftMonth(today.slice(0, 7), payments - (thisMonth ? 1 : 0));
}
