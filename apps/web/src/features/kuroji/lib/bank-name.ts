// Turns a bank's own text into the short name a person would type: "NOVA POST KALISZ-01
// KALISZ — TRANSAKCJA KARTĄ PŁATNICZĄ" becomes "Nova Post".

import { asc, db, eq, transactions } from "@seikatsu/db";
import { ruleKeyword } from "./rule-keyword";

const SEPARATOR = " — ";
const CARD = /transakcja kart|card (transaction|payment)/i;
const EXCHANGE = /(sprzedaż|sell|kupno|buy)\s+([A-Z]{3})\s+(?:za|for)\s+([A-Z]{3})/i;
/** What the bank adds about the kind of payment; it says nothing about this one. */
const KIND =
	/realizacja płatności\s*\S*|transakcja kartą( płatniczą)?|przelew (na telefon|środków|przychodzący|wychodzący)( \+?\d[\d*]*\.?)?|transfer of funds|\bprzelew\b/giu;
const MAX_DETAIL = 60;

/** "ŻABKA" and "zabka", "McDonald's" and "MCDONALDS" are one name. */
function fold(name: string): string {
	return name
		.toLowerCase()
		.replaceAll("ł", "l")
		.normalize("NFD")
		.replace(/[^\p{L}\p{N}]/gu, "");
}

/** Shouted words get one capital; words with their own casing, and ones like "KFC", stay. */
function calm(text: string): string {
	return text.replace(/[\p{L}\p{M}'’]+/gu, (word) => {
		if (word.length < 2 || word !== word.toUpperCase()) return word;
		if (!/[AEIOUYĄĘÓАЕЄИІЇОУЮЯ]/u.test(word)) return word;
		return word[0] + word.slice(1).toLowerCase();
	});
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** The names already used in Kuroji, by their folded form, so a new payment repeats them. */
export type KnownNames = Map<string, string>;

export function knownNames(descriptions: (string | null)[]): KnownNames {
	const names: KnownNames = new Map();
	for (const d of descriptions) {
		if (!d || d.includes(SEPARATOR)) continue;
		const key = fold(d);
		if (key) names.set(key, d);
	}
	return names;
}

/** Oldest first, so the latest spelling is the one kept. No auth here: callers authorize. */
export async function readKnownNames(workspaceId: string): Promise<KnownNames> {
	const rows = await db
		.select({ description: transactions.description })
		.from(transactions)
		.where(eq(transactions.workspaceId, workspaceId))
		.orderBy(asc(transactions.date), asc(transactions.createdAt));
	return knownNames(rows.map((r) => r.description));
}

/** A payee's name as it is already written in Kuroji, else without the shouting. */
export function spellName(name: string, known: KnownNames): string {
	return known.get(fold(name)) ?? calm(name);
}

/** The name for one bank booking. `own` = the other side is one of the user's accounts. */
export function bankName(raw: string, known: KnownNames, own = false): string {
	const exchange = raw.match(EXCHANGE);
	if (exchange) {
		const verb = /^(sprzedaż|sell)$/i.test(exchange[1]) ? "Sell" : "Buy";
		return `${verb} ${exchange[2].toUpperCase()} for ${exchange[3].toUpperCase()}`;
	}
	if (own) return "Transfer of funds";

	const at = raw.indexOf(SEPARATOR);
	const party = at === -1 ? "" : raw.slice(0, at).trim();
	const details = at === -1 ? raw : raw.slice(at + SEPARATOR.length);
	if (party && CARD.test(details)) {
		const shop = (ruleKeyword(raw) ?? party).replace(/\.(com|pl|eu|net)(\/.*)?$/i, "");
		return spellName(shop, known);
	}

	const detail = details
		.replace(KIND, " ")
		.replace(/\s+/g, " ")
		.replace(/^[\s.,|]+|[\s.,|]+$/g, "");
	const said = /\p{L}{2}/u.test(detail) ? detail : "";
	if (!party) return said ? capital(spellName(said, known)) : raw;
	const name = spellName(party.replace(/\s+/g, " "), known);
	if (!said || said.length > MAX_DETAIL || fold(said) === fold(party)) return name;
	return `${name} (${calm(said)})`;
}
