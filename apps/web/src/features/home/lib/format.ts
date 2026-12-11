/** Whole units: the home reads amounts at a glance; Kuroji keeps the cents. */
export function money(amount: number, currency: string) {
	return new Intl.NumberFormat("pl-PL", {
		style: "currency",
		currency,
		currencyDisplay: "narrowSymbol",
		useGrouping: "always",
		maximumFractionDigits: 0,
	}).format(amount);
}

export const km = (n: number) => `${new Intl.NumberFormat("pl-PL").format(Math.abs(n))} km`;
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
