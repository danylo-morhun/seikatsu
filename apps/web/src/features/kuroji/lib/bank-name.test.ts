import { describe, expect, it, vi } from "vitest";

vi.mock("@seikatsu/db", () => ({}));

const { bankName, knownNames, spellName } = await import("./bank-name");

const CARD = " —  TRANSAKCJA KARTĄ PŁATNICZĄ";
const known = knownNames(["Zabka", "Żabka", "McDonald's", `ROSSMANN 05 Kalisz${CARD}`, null]);

describe("bankName", () => {
	it.each([
		[`NOVA POST KALISZ-01 KALISZ${CARD}`, "Nova Post"],
		[`ZABKA Z1234 KALISZ${CARD}`, "Żabka"],
		[`McDonalds 423 Strzegom Strzegom${CARD}`, "McDonald's"],
		[`ROSSMANN 05 Kalisz${CARD}`, "Rossmann"],
		[`APPLE.COM/BILL CORK${CARD}`, "Apple"],
		[`KFC 12 KALISZ${CARD}`, "KFC"],
		["JAN NOWAK — Wymiana walut - sprzedaż EUR za PLN| 26CU0001FX PRZELEW", "Sell EUR for PLN"],
		["JAN NOWAK — Wymiana walut - kupno USD za PLN PRZELEW", "Buy USD for PLN"],
		["JAN NOWAK — Transfer of funds PRZELEW", "Jan Nowak"],
		["JAN NOWAK — Zwrot za bilety PRZELEW", "Jan Nowak (Zwrot za bilety)"],
		[
			"Jan Nowak — Przelew na telefon 48793***898. Przelew na telefon REALIZACJA PŁATNOŚCI PEOPAY",
			"Jan Nowak",
		],
		["Shop", "Shop"],
		["OPŁATA ZA PROWADZENIE RACHUNKU", "Opłata Za Prowadzenie Rachunku"],
		["Bank transaction", "Bank transaction"],
		["PRZELEW", "PRZELEW"],
	])("%s → %s", (raw, name) => {
		expect(bankName(raw, known)).toBe(name);
	});

	it("names a move between own accounts as one", () => {
		expect(bankName("JAN NOWAK — Transfer of funds PRZELEW", known, true)).toBe(
			"Transfer of funds",
		);
	});

	it("keeps the exchange name for a move between own accounts", () => {
		expect(bankName("JAN NOWAK — sprzedaż EUR za PLN", known, true)).toBe("Sell EUR for PLN");
	});
});

describe("spellName", () => {
	it("repeats the latest spelling, else only calms the capitals", () => {
		expect(spellName("ŻABKA", known)).toBe("Żabka");
		expect(spellName("sklep.example.pl", known)).toBe("sklep.example.pl");
		expect(spellName("Переказ від Олени", known)).toBe("Переказ від Олени");
	});
});
