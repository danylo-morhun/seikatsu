// Reads the text of a bank's push notification, sent by an iPhone Shortcut, into a payment.
// Abank writes one like this (the rate line only when the card's currency differs):
//
//   🏠 -30.00 PLN
//   Телеком послуги sklep.example.pl
//   Баланс: 4 670.37 ₴
//   Курс 10.9876  ₴/PLN

import { CURRENCIES, type Currency } from "./constants";

/** Banks whose notifications can be read. */
export const PUSH_BANKS = [{ id: "abank", name: "Abank" }] as const;
export type PushBank = (typeof PUSH_BANKS)[number]["id"];

export type BankPush = {
	/** What was paid or received, always positive, in the shop's currency. */
	amount: number;
	currency: Currency;
	isInflow: boolean;
	description: string;
	/** The same money in the card's currency; null when the push gives no rate for it. */
	cardAmount: number | null;
	cardCurrency: Currency;
	/** The card's balance after it. */
	balance: number;
	/** A move between the user's own cards at this bank. */
	ownTransfer: boolean;
};

const SYMBOLS: Record<string, Currency> = {
	"₴": "UAH",
	грн: "UAH",
	zł: "PLN",
	"€": "EUR",
	$: "USD",
	"£": "GBP",
};

const MONEY = /([+\-−–])?\s*(\d[\d\s]*(?:[.,]\d{1,2})?)\s*(₴|грн|zł|€|\$|£|[A-Z]{3})/u;
const BALANCE = /^Баланс\s*:/iu;
const RATE = /^Курс\s*:?\s*(\d+(?:[.,]\d+)?)/iu;
// The bank mixes a Latin "i" into "Зi своєї", so both letters count.
const OWN_TRANSFER = /^(на свою картку|з[iі] сво[єе][їi] картки)$/iu;

function toMoney(line: string) {
	const m = line.match(MONEY);
	if (!m) return null;
	const currency = SYMBOLS[m[3]] ?? m[3];
	if (!(CURRENCIES as readonly string[]).includes(currency)) return null;
	const value = Number(m[2].replace(/\s/g, "").replace(",", "."));
	if (!Number.isFinite(value)) return null;
	return { sign: m[1], value, currency: currency as Currency };
}

/**
 * The bank puts its own category before the shop: "Телеком послуги sklep.example.pl".
 * A Cyrillic start before a Latin name is that category; any other text stays whole.
 */
function shopName(text: string): string {
	return (
		text.match(
			/^[\p{Script=Cyrillic}\s,.'’()&/-]+\s(?=[^\p{Script=Cyrillic}]+$)(.*\p{Script=Latin}.*)$/u,
		)?.[1] ?? text
	);
}

/** The payment in a push, or null when the text isn't one (a code, an advert, a reminder). */
export function parseBankPush(text: string): BankPush | null {
	const lines = text
		.split(/\r?\n/)
		.map((l) => l.replace(/\s+/gu, " ").trim())
		.filter(Boolean);
	const balanceAt = lines.findIndex((l) => BALANCE.test(l));
	if (balanceAt < 1) return null;

	const paid = toMoney(lines[0]);
	const balance = toMoney(lines[balanceAt]);
	// Without a sign there is no telling money in from money out.
	if (!paid?.sign || paid.value <= 0 || !balance) return null;

	const raw = lines.slice(1, balanceAt).join(" ");
	const rate = Number(
		lines
			.map((l) => l.match(RATE)?.[1])
			.find(Boolean)
			?.replace(",", "."),
	);
	const cardAmount =
		paid.currency === balance.currency
			? paid.value
			: rate > 0
				? Math.round(paid.value * rate * 100) / 100
				: null;

	return {
		amount: paid.value,
		currency: paid.currency,
		isInflow: paid.sign === "+",
		description: shopName(raw),
		cardAmount,
		cardCurrency: balance.currency,
		balance: balance.sign && balance.sign !== "+" ? -balance.value : balance.value,
		ownTransfer: OWN_TRANSFER.test(raw),
	};
}
