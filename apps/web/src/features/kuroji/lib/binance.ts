// Binance, read-only: signed GETs of what moved the user's USDT. Server-only.
// Docs: developers.binance.com (C2C, Pay, Wallet).

import { createHmac } from "node:crypto";
import { dayIn } from "@/lib/timezone";

const API = "https://api.binance.com";
export const COIN = "USDT";

export type Keys = { apiKey: string; apiSecret: string };

/** Something that moved the USDT. `amount` is signed: money in is positive. */
export type Move = {
	id: string;
	at: Date;
	amount: number;
	description: string;
	/** A P2P trade: the money on its other side, always positive. */
	fiat?: { amount: number; currency: string };
};

async function call<T>(
	keys: Keys,
	path: string,
	params: Record<string, string | number> = {},
	method: "GET" | "POST" = "GET",
): Promise<T> {
	const query = new URLSearchParams(
		Object.entries({ ...params, recvWindow: 10_000, timestamp: Date.now() }).map(([k, v]) => [
			k,
			String(v),
		]),
	).toString();
	const signature = createHmac("sha256", keys.apiSecret).update(query).digest("hex");
	const res = await fetch(`${API}${path}?${query}&signature=${signature}`, {
		method,
		headers: { "X-MBX-APIKEY": keys.apiKey },
		cache: "no-store",
		signal: AbortSignal.timeout(20_000),
	});
	const body = (await res.json().catch(() => null)) as (T & { msg?: string }) | null;
	// Binance says what is wrong ("Invalid API-key, IP, or permissions … request ip: …").
	if (!res.ok || !body) throw new Error(body?.msg ?? `Binance answered ${res.status}`);
	return body;
}

type Restrictions = Record<string, boolean | number>;

/** Why this key must not be kept, or null. Only reading, and only from a named address. */
export function keyProblem(r: Restrictions): string | null {
	if (r.enableReading !== true) return "The key can't read. Turn on Enable Reading.";
	const extra = Object.entries(r).filter(
		([name, on]) =>
			on === true && !["ipRestrict", "enableReading", "enableFixReadOnly"].includes(name),
	);
	if (extra.length > 0) return "The key can do more than read. Leave only Enable Reading on.";
	if (r.ipRestrict !== true) return "Restrict the key to this server's IP address.";
	return null;
}

export const keyRestrictions = (keys: Keys) =>
	call<Restrictions>(keys, "/sapi/v1/account/apiRestrictions");

type P2pOrder = {
	orderNumber: string;
	tradeType: "BUY" | "SELL";
	asset: string;
	fiat: string;
	amount: string;
	totalPrice: string;
	orderStatus: string;
	createTime: number;
	commission?: string | number;
	takerCommission?: string | number;
};
type Deposit = { id: string; amount: string; coin: string; status: number; insertTime: number };
type Withdrawal = {
	id: string;
	amount: string;
	transactionFee: string;
	coin: string;
	status: number;
	applyTime: string;
};
type PayTrade = {
	orderType: string;
	transactionId: string;
	transactionTime: number;
	amount: string;
	currency: string;
	payerInfo?: { name?: string };
	receiverInfo?: { name?: string };
};

export function p2pMove(o: P2pOrder): Move | null {
	if (o.asset !== COIN || o.orderStatus !== "COMPLETED") return null;
	const sold = o.tradeType === "SELL";
	// The fee is taken in USDT: on top of what is sold, out of what is bought.
	const fee = Number(o.commission) || Number(o.takerCommission) || 0;
	const amount = Number(o.amount);
	return {
		id: `binance:p2p:${o.orderNumber}`,
		at: new Date(o.createTime),
		amount: sold ? -(amount + fee) : amount - fee,
		description: sold ? "Binance P2P sale" : "Binance P2P purchase",
		fiat: { amount: Number(o.totalPrice), currency: o.fiat },
	};
}

export function depositMove(d: Deposit): Move | null {
	// 1 = done, 6 = credited, not yet free to withdraw.
	if (d.coin !== COIN || ![1, 6].includes(d.status)) return null;
	return {
		id: `binance:deposit:${d.id}`,
		at: new Date(d.insertTime),
		amount: Number(d.amount),
		description: "Binance deposit",
	};
}

export function withdrawalMove(w: Withdrawal): Move | null {
	if (w.coin !== COIN || w.status !== 6) return null;
	return {
		id: `binance:withdrawal:${w.id}`,
		at: new Date(`${w.applyTime.replace(" ", "T")}Z`),
		amount: -(Number(w.amount) + (Number(w.transactionFee) || 0)),
		description: "Binance withdrawal",
	};
}

export function payMove(p: PayTrade): Move | null {
	const amount = Number(p.amount);
	if (p.currency !== COIN || !amount) return null;
	const who = amount > 0 ? p.payerInfo?.name : p.receiverInfo?.name;
	return {
		id: `binance:pay:${p.transactionId}`,
		at: new Date(p.transactionTime),
		amount,
		description: who ? `Binance Pay ${who}` : "Binance Pay",
	};
}

const DAY_MS = 86_400_000;
/** The shortest window an endpoint takes is 30 days (P2P). */
const WINDOW_MS = 29 * DAY_MS;

/** Every move of the USDT from `from` to now, oldest first. */
export async function fetchMoves(keys: Keys, from: Date, now = new Date()): Promise<Move[]> {
	const moves: (Move | null)[] = [];
	for (let start = from.getTime(); start < now.getTime(); start += WINDOW_MS) {
		const end = Math.min(start + WINDOW_MS - 1, now.getTime());
		const range = { startTime: start, endTime: end };
		for (let page = 1; ; page++) {
			const { data = [] } = await call<{ data?: P2pOrder[] }>(
				keys,
				"/sapi/v1/c2c/orderMatch/listUserOrderHistory",
				{ startTimestamp: start, endTimestamp: end, page, rows: 100 },
			);
			moves.push(...data.map(p2pMove));
			if (data.length < 100) break;
		}
		const [deposits, withdrawals, pay] = await Promise.all([
			call<Deposit[]>(keys, "/sapi/v1/capital/deposit/hisrec", { coin: COIN, ...range }),
			call<Withdrawal[]>(keys, "/sapi/v1/capital/withdraw/history", { coin: COIN, ...range }),
			call<{ data?: PayTrade[] }>(keys, "/sapi/v1/pay/transactions", { ...range, limit: 100 }),
		]);
		moves.push(
			...deposits.map(depositMove),
			...withdrawals.map(withdrawalMove),
			...(pay.data ?? []).map(payMove),
		);
	}
	return moves
		.filter((m): m is Move => m !== null && m.at >= from)
		.sort((a, b) => a.at.getTime() - b.at.getTime());
}

type Asset = { asset: string; free: string; locked: string; freeze: string; withdrawing?: string };

/** USDT in the spot and funding wallets, held orders included. */
export async function fetchBalance(keys: Keys): Promise<number> {
	const wallets = await Promise.all([
		call<Asset[]>(keys, "/sapi/v3/asset/getUserAsset", { asset: COIN }, "POST"),
		call<Asset[]>(keys, "/sapi/v1/asset/get-funding-asset", { asset: COIN }, "POST"),
	]);
	return wallets
		.flat()
		.filter((a) => a.asset === COIN)
		.reduce(
			(sum, a) =>
				sum + Number(a.free) + Number(a.locked) + Number(a.freeze) + (Number(a.withdrawing) || 0),
			0,
		);
}

export const moveDay = (move: Move, timeZone: string) => dayIn(timeZone, move.at);
