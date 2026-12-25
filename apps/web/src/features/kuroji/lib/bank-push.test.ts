import { describe, expect, it } from "vitest";
import { parseBankPush } from "./bank-push";

describe("parseBankPush", () => {
	it("reads a payment abroad, with what left the card", () => {
		expect(
			parseBankPush(
				"🏠 -30.00 PLN\nТелеком послуги sklep.example.pl\nБаланс: 4 670.37 ₴\nКурс 10.9876  ₴/PLN",
			),
		).toEqual({
			amount: 30,
			currency: "PLN",
			isInflow: false,
			description: "sklep.example.pl",
			cardAmount: 329.63,
			cardCurrency: "UAH",
			balance: 4670.37,
			ownTransfer: false,
		});
	});

	it("reads both sides of a move between own cards", () => {
		expect(parseBankPush(" -5.00 ₴\nНа свою картку\nБаланс: 5 000.00 ₴")).toMatchObject({
			amount: 5,
			isInflow: false,
			cardAmount: 5,
			balance: 5000,
			ownTransfer: true,
		});
		expect(parseBankPush(" +5.00 ₴\nЗi своєї картки\nБаланс: -1 000.00 ₴")).toMatchObject({
			amount: 5,
			isInflow: true,
			balance: -1000,
			ownTransfer: true,
		});
	});

	it("reads amounts with no-break spaces", () => {
		expect(parseBankPush("-1\u00a0250.50 ₴\nСільпо\nБаланс: 12\u202f000.00 ₴")).toMatchObject({
			amount: 1250.5,
			description: "Сільпо",
			balance: 12000,
		});
	});

	it("leaves the card amount open when the rate is missing", () => {
		expect(parseBankPush("-30.00 PLN\nLidl\nБаланс: 100.00 ₴")).toMatchObject({ cardAmount: null });
	});

	it("is not fooled by texts that aren't payments", () => {
		expect(parseBankPush("Код підтвердження: 1234")).toBeNull();
		expect(parseBankPush("Кешбек до 500 ₴ чекає на вас")).toBeNull();
		expect(parseBankPush("")).toBeNull();
	});
});
