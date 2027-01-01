import { accounts, and, db, eq, kurojiFunds } from "@seikatsu/db";
import { z } from "zod";
import {
	archiveAccount,
	createAccount,
	deleteAccount,
	unarchiveAccount,
	updateAccount,
} from "@/features/kuroji/actions/accounts";
import { readBalances } from "@/features/kuroji/actions/balances";
import { dismissCapture } from "@/features/kuroji/actions/capture";
import { getPendingCaptures } from "@/features/kuroji/actions/capture-data";
import {
	getRecentTransactions,
	getRecurringTransactions,
	getTags,
} from "@/features/kuroji/actions/data";
import { createFund, deleteFund, updateFund } from "@/features/kuroji/actions/plan";
import { getPlan } from "@/features/kuroji/actions/plan-data";
import { getTaxSettings, getTaxView } from "@/features/kuroji/actions/tax-data";
import { saveTaxes } from "@/features/kuroji/actions/taxes";
import {
	createTransaction,
	deleteTransaction,
	renameTransaction,
} from "@/features/kuroji/actions/transactions";
import { getMonthlyTrends } from "@/features/kuroji/actions/trends";
import { day } from "./shell";
import { tool } from "./types";

const month = z.string().regex(/^\d{4}-\d{2}$/, "YYYY-MM");
const n = (s: string) => Math.round(Number(s) * 100) / 100;
const accountType = z.enum(["ASSET", "LIABILITY", "INCOME", "EXPENSE"]);
const currency = z.string().regex(/^[A-Z]{3}$/);

/** The row an edit starts from: the tools take only the fields that change. */
async function ownAccount(workspaceId: string, id: string) {
	return db.query.accounts.findFirst({
		where: and(eq(accounts.id, id), eq(accounts.workspaceId, workspaceId)),
	});
}
async function ownFund(workspaceId: string, id: string) {
	return db.query.kurojiFunds.findFirst({
		where: and(eq(kurojiFunds.id, id), eq(kurojiFunds.workspaceId, workspaceId)),
	});
}

export const kurojiTools = [
	tool({
		name: "kuroji_accounts",
		title: "Kuroji accounts & balances",
		description:
			"Every Kuroji account with its id: ASSET/LIABILITY balances as of `to` (default today), and INCOME/EXPENSE totals for `from`–`to` (default this month). `balance` is in the base currency, `native` in the account's own. Hidden accounts are flagged and left out of `netWorth`, as in the app. Use the ids for kuroji_transactions and kuroji_add_transaction.",
		input: { from: day.optional(), to: day.optional() },
		run: async ({ from, to }, { ws, today }) => {
			const end = to ?? today;
			const start = from ?? `${end.slice(0, 7)}-01`;
			const rows = await readBalances(ws, start, end, today);
			const pick = (type: string) =>
				rows
					.filter((r) => r.type === type)
					.map((r) => ({
						id: r.accountId,
						name: r.name,
						parentId: r.parentId,
						currency: r.currency,
						balance: n(r.balance),
						native: r.currency === ws.baseCurrency ? undefined : n(r.nativeBalance),
						hidden: r.hidden || undefined,
					}));
			const assets = pick("ASSET");
			const liabilities = pick("LIABILITY");
			const visible = (list: typeof assets) =>
				list.filter((a) => !a.hidden).reduce((s, a) => s + a.balance, 0);
			return {
				baseCurrency: ws.baseCurrency,
				balancesAsOf: end,
				flowsFrom: start,
				netWorth: n(String(visible(assets) + visible(liabilities))),
				assets,
				liabilities,
				expenses: pick("EXPENSE"),
				income: pick("INCOME"),
			};
		},
	}),
	tool({
		name: "kuroji_transactions",
		title: "Kuroji transactions",
		description:
			"Search transactions, newest first, 50 per page. Filters: date range, accountIds (from kuroji_accounts), tagId (kuroji_tags), q = text in the description. Each row: from → to account, amount in its currency, baseAmount in the base currency, tags.",
		input: {
			from: day.optional(),
			to: day.optional(),
			accountIds: z.array(z.uuid()).max(50).optional(),
			tagId: z.uuid().optional(),
			q: z.string().max(200).optional(),
			sort: z.enum(["date", "amount"]).optional(),
			page: z.number().int().min(0).default(0),
		},
		run: async ({ sort, page, ...filters }, { ws }) => {
			const res = await getRecentTransactions(
				ws.id,
				{ ...filters, sortField: sort, sortDir: "desc" },
				page,
			);
			return {
				total: res.total,
				page: res.page,
				hasMore: res.hasMore,
				rows: res.rows.map((r) => ({
					id: r.id,
					date: r.date,
					description: r.description,
					from: r.fromAccount,
					fromId: r.fromAccountId,
					to: r.toAccount,
					toId: r.toAccountId,
					amount: Number(r.amount),
					currency: r.currency,
					...(r.fromCurrency !== r.currency
						? { fromAmount: Number(r.fromAmount), fromCurrency: r.fromCurrency }
						: {}),
					baseAmount: n(r.baseAmount),
					tags: r.tags.map((t) => t.name),
					imported: r.imported || undefined,
				})),
			};
		},
	}),
	tool({
		name: "kuroji_plan",
		title: "Kuroji month plan",
		description:
			"The Plan tab for one month (default this one): planned vs actual per category, pace through the month, upcoming recurring payments, funds (savings goals) and totals (income plan, expense plan, free). Base currency. With taxes set up (kuroji_taxes), totals are after tax and leave tax payments out of spending; rows are not changed.",
		input: { month: month.optional() },
		run: async ({ month: m }, { ws, today }) => {
			const {
				assetAccounts: _a,
				categories: _c,
				...plan
			} = await getPlan(ws.id, m ?? today.slice(0, 7));
			return plan;
		},
	}),
	tool({
		name: "kuroji_trends",
		title: "Kuroji monthly flow",
		description:
			"Income (before tax) and expenses (tax payments included) per month for the last `months` months (base currency).",
		input: { months: z.number().int().min(1).max(36).default(6) },
		run: ({ months }, { ws }) => getMonthlyTrends(ws.id, undefined, undefined, months),
	}),
	tool({
		name: "kuroji_taxes",
		title: "Kuroji taxes",
		description:
			"Tax settings (percent per income account, monthly contributions, categories that pay tax) and this month's tax: `tax` on income so far, `paid`, and `toSetAside`, still to be paid. Base currency. `thisMonth` is null when no income has a rate.",
		input: {},
		run: async (_a, { ws, today }) => {
			const settings = await getTaxSettings(ws.id);
			return {
				monthlyContributions: settings.contributions,
				rates: settings.accounts
					.filter((a) => a.type === "INCOME" && a.taxRate !== null)
					.map((a) => ({ id: a.id, name: a.name, rate: a.taxRate })),
				paymentCategories: settings.accounts
					.filter((a) => a.type === "EXPENSE" && a.paysTax)
					.map((a) => ({ id: a.id, name: a.name })),
				thisMonth: await getTaxView(settings, `${today.slice(0, 7)}-01`, today, today),
			};
		},
	}),
	tool({
		name: "kuroji_set_taxes",
		title: "Set up Kuroji taxes",
		description:
			"Change tax settings; only the fields passed change. `rates`: percent of an INCOME account that goes to tax (null = none of its own). `monthlyContributions`: a fixed amount due each month with taxed income. `paymentCategoryIds`: the full list of EXPENSE accounts whose transactions pay tax. Ids from kuroji_accounts.",
		input: {
			rates: z
				.array(z.object({ accountId: z.uuid(), rate: z.number().min(0).max(100).nullable() }))
				.max(200)
				.optional(),
			monthlyContributions: z.number().min(0).max(1e9).optional(),
			paymentCategoryIds: z.array(z.uuid()).max(200).optional(),
		},
		write: true,
		idempotent: true,
		run: async ({ rates, monthlyContributions, paymentCategoryIds }, { ws }) => {
			const now = await getTaxSettings(ws.id);
			return saveTaxes(ws.id, {
				rates: rates ?? [],
				contributions: monthlyContributions ?? now.contributions,
				paymentIds: paymentCategoryIds ?? now.accounts.filter((a) => a.paysTax).map((a) => a.id),
			});
		},
	}),
	tool({
		name: "kuroji_tags",
		title: "Kuroji tags",
		description: "Transaction tags with their ids.",
		input: {},
		run: async (_a, { ws }) => (await getTags(ws.id)).map((t) => ({ id: t.id, name: t.name })),
	}),
	tool({
		name: "kuroji_recurring",
		title: "Kuroji recurring",
		description:
			"Recurring transactions: amount, frequency, next date, accounts, active or paused.",
		input: {},
		run: (_a, { ws }) => getRecurringTransactions(ws.id),
	}),
	tool({
		name: "kuroji_add_transaction",
		title: "Add a Kuroji transaction",
		description:
			"Record money moving between two accounts (ids from kuroji_accounts). Expense: from an ASSET (wallet/card) to an EXPENSE category. Income: from an INCOME account to an ASSET. Transfer: ASSET → ASSET (cross-currency: pass `received` in the destination's currency). `amount` is in `currency` (usually the paying account's). Pass a fresh `requestId` (uuid) so a retry never books it twice.",
		input: {
			fromAccountId: z.uuid(),
			toAccountId: z.uuid(),
			amount: z.number().positive().max(1e12),
			currency: z.string().regex(/^[A-Z]{3}$/),
			date: day.optional(),
			description: z.string().max(500).optional(),
			tagIds: z.array(z.uuid()).max(20).optional(),
			received: z.number().positive().max(1e12).optional(),
			requestId: z.uuid().optional(),
		},
		write: true,
		idempotent: true,
		run: ({ requestId, date, ...input }, { ws, today }) =>
			createTransaction({ workspaceId: ws.id, id: requestId, date: date ?? today, ...input }),
	}),
	tool({
		name: "kuroji_rename_transaction",
		title: "Rename a Kuroji transaction",
		description:
			"Change one transaction's description (id from kuroji_transactions). Amounts, accounts, date and the link to the bank stay. Later payments to the same payee take its spelling.",
		input: { transactionId: z.uuid(), description: z.string().trim().min(1).max(500) },
		write: true,
		idempotent: true,
		run: ({ transactionId, description }) => renameTransaction(transactionId, description),
	}),
	tool({
		name: "kuroji_delete_transaction",
		title: "Delete a Kuroji transaction",
		description:
			"Delete one transaction for good (id from kuroji_transactions): balances change as if it never happened, and there is no undo. For a duplicate or a mistake the user asked to remove; never to make a balance fit.",
		input: { transactionId: z.uuid() },
		write: true,
		destructive: true,
		run: ({ transactionId }) => deleteTransaction(transactionId),
	}),
	tool({
		name: "kuroji_inbox",
		title: "Kuroji inbox",
		description:
			"Payments from Apple Pay and bank notifications waiting to be added, newest first, at most 20. They are not transactions yet and change no balance.",
		input: {},
		run: async (_a, { ws }) =>
			(await getPendingCaptures(ws.id)).map((c) => ({
				id: c.id,
				date: c.day,
				time: c.time,
				merchant: c.merchant,
				amount: c.amount,
				currency: c.currency,
				card: c.card,
				isInflow: c.isInflow || undefined,
			})),
	}),
	tool({
		name: "kuroji_dismiss_payment",
		title: "Dismiss a Kuroji inbox payment",
		description:
			"Take a payment out of the inbox without adding it (id from kuroji_inbox), for one that is already a transaction. Saved transactions stay.",
		input: { paymentId: z.uuid() },
		write: true,
		destructive: true,
		idempotent: true,
		run: ({ paymentId }) => dismissCapture(paymentId),
	}),
	tool({
		name: "kuroji_create_account",
		title: "Create a Kuroji account",
		description:
			"Add an account: ASSET (wallet, card, savings), LIABILITY (debt), INCOME or EXPENSE (categories). `currency` defaults to the base currency; `parentId` nests it under another account of the user.",
		input: {
			name: z.string().trim().min(1).max(80),
			type: accountType,
			currency: currency.optional(),
			parentId: z.uuid().optional(),
		},
		write: true,
		run: async ({ name, type, currency, parentId }, { ws }) => {
			try {
				const a = await createAccount(ws.id, name, type, parentId, undefined, currency);
				return { id: a.id, name: a.name, type: a.type, currency: a.currency };
			} catch (e) {
				return { error: e instanceof Error ? e.message : "Couldn't create the account" };
			}
		},
	}),
	tool({
		name: "kuroji_update_account",
		title: "Edit a Kuroji account",
		description:
			"Change an account's name, type, parent (null = top level), monthly budget (null = none), or archive/restore it (`archived`). Only the fields passed change. Currency can't change here: past entries are in it.",
		input: {
			accountId: z.uuid(),
			name: z.string().trim().min(1).max(80).optional(),
			type: accountType.optional(),
			parentId: z.uuid().nullable().optional(),
			budget: z.number().min(0).max(1e12).nullable().optional(),
			archived: z.boolean().optional(),
		},
		write: true,
		idempotent: true,
		run: async ({ accountId, archived, ...changes }, { ws }) => {
			const a = await ownAccount(ws.id, accountId);
			if (!a) return { error: "Account not found" };
			const edits = Object.values(changes).some((v) => v !== undefined);
			if (edits) {
				const result = await updateAccount(accountId, {
					name: changes.name ?? a.name,
					type: changes.type ?? a.type,
					parentId: changes.parentId === undefined ? a.parentId : changes.parentId,
					budget:
						changes.budget === undefined
							? a.budget == null
								? null
								: Number(a.budget)
							: changes.budget,
				});
				if ("error" in result) return result;
			}
			if (archived !== undefined) {
				const result = await (archived ? archiveAccount : unarchiveAccount)(accountId);
				if ("error" in result) return result;
			}
			return { success: true };
		},
	}),
	tool({
		name: "kuroji_delete_account",
		title: "Delete a Kuroji account",
		description:
			"Delete an account with no transactions, sub-accounts or recurring payments. One with history is refused: archive it with kuroji_update_account instead.",
		input: { accountId: z.uuid() },
		write: true,
		run: ({ accountId }) => deleteAccount(accountId),
	}),
	tool({
		name: "kuroji_create_fund",
		title: "Create a Kuroji fund",
		description:
			"A savings goal on the Plan tab: `target` (base currency) by `dueDate`, kept in an ASSET account. The fund counts that account's balance as its own (funds on one account fill earliest deadline first), so give it an account that holds only savings. Ids: kuroji_plan lists funds.",
		input: {
			name: z.string().trim().min(1).max(80),
			target: z.number().positive().max(1e12),
			dueDate: day,
			accountId: z.uuid(),
		},
		write: true,
		run: (input, { ws }) => createFund(ws.id, input),
	}),
	tool({
		name: "kuroji_update_fund",
		title: "Edit a Kuroji fund",
		description:
			"Change a fund's name, target, due date or account (fund ids from kuroji_plan). Only the fields passed change.",
		input: {
			fundId: z.uuid(),
			name: z.string().trim().min(1).max(80).optional(),
			target: z.number().positive().max(1e12).optional(),
			dueDate: day.optional(),
			accountId: z.uuid().optional(),
		},
		write: true,
		idempotent: true,
		run: async ({ fundId, ...changes }, { ws }) => {
			const f = await ownFund(ws.id, fundId);
			if (!f) return { error: "Fund not found" };
			return updateFund(fundId, {
				name: changes.name ?? f.name,
				target: changes.target ?? Number(f.target),
				dueDate: changes.dueDate ?? f.dueDate,
				accountId: changes.accountId ?? f.accountId,
			});
		},
	}),
	tool({
		name: "kuroji_delete_fund",
		title: "Delete a Kuroji fund",
		description: "Remove a fund (id from kuroji_plan). The money stays in its account.",
		input: { fundId: z.uuid() },
		write: true,
		run: ({ fundId }) => deleteFund(fundId),
	}),
];
