"use client";

import { Delete01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import {
	Button,
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
	Input,
	Label,
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@seikatsu/ui";
import { format } from "date-fns";
import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { ConfirmDelete } from "@/components/ConfirmDelete";
import { EmptyNote, SectionHead } from "@/components/Section";
import { Spinner } from "@/components/Spinner";
import {
	addLockedEntry,
	choosePin,
	deleteLockedAccount,
	getLockState,
	removeLockedEntry,
	saveLockedAccount,
	unlock,
} from "@/features/kuroji/actions/locked";
import { PUSH_BANKS } from "@/features/kuroji/lib/bank-push";
import { CURRENCIES, type Currency, toCurrency } from "@/features/kuroji/lib/constants";
import { payoffMonth } from "@/features/kuroji/lib/debt";
import { formatCurrency } from "@/features/kuroji/lib/format";
import type { LockedAccount, LockedKind } from "@/features/kuroji/lib/locked";
import { parseAmount } from "@/features/kuroji/lib/transaction-schema";
import { NEEDS_CONNECTION } from "@/features/pwa/lib/run";

type Reply = Awaited<ReturnType<typeof unlock>>;
type View =
	| { at: "list" }
	| { at: "account"; account: LockedAccount | null; kind: LockedKind }
	| { at: "entry"; account: LockedAccount };

type Opened = Extract<Reply, { success: true }>;

const GROUPS: { kind: LockedKind; title: string; add: string }[] = [
	{ kind: "credit", title: "Credits", add: "Add credit" },
	{ kind: "debt", title: "Debts", add: "Add debt" },
];
const NONE = "none";
const PIN_LENGTH = 6;

export function LockedAccountsDialog({
	open,
	onOpenChange,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	// The pass and the accounts live only here: closed or in the background, they are gone.
	const [pass, setPass] = useState<string | null>(null);
	const [data, setData] = useState<Opened | null>(null);
	const [view, setView] = useState<View>({ at: "list" });
	const [deleting, setDeleting] = useState<LockedAccount | null>(null);
	const [pending, startTransition] = useTransition();
	const session = useRef(0);

	useEffect(() => {
		if (!open) return;
		const lock = () => {
			if (document.visibilityState === "hidden") onOpenChange(false);
		};
		document.addEventListener("visibilitychange", lock);
		return () => {
			document.removeEventListener("visibilitychange", lock);
			session.current++;
			setPass(null);
			setData(null);
			setView({ at: "list" });
			setDeleting(null);
		};
	}, [open, onOpenChange]);

	async function run(call: () => Promise<Reply>): Promise<boolean> {
		const started = session.current;
		const result: Reply = navigator.onLine
			? await call().catch(() => ({ error: NEEDS_CONNECTION }))
			: { error: NEEDS_CONNECTION };
		// Closed meanwhile: a late answer must not open it again.
		if (started !== session.current) return false;
		if ("error" in result) {
			toast.error(result.error);
			if ("locked" in result && result.locked) {
				setPass(null);
				setData(null);
				setView({ at: "list" });
			}
			return false;
		}
		setPass(result.pass);
		setData(result);
		return true;
	}

	const change = (call: (pass: string) => Promise<Reply>) => {
		if (!pass) return;
		startTransition(async () => {
			if (await run(() => call(pass))) setView({ at: "list" });
		});
	};

	return (
		<>
			<Dialog open={open && !deleting} onOpenChange={onOpenChange}>
				<DialogContent className="max-h-[85vh] content-start overflow-y-auto sm:max-w-sm">
					{!pass || !data ? (
						<PinStep run={run} />
					) : view.at === "account" ? (
						<AccountForm
							account={view.account}
							kind={view.kind}
							baseCurrency={data.baseCurrency}
							categories={data.categories}
							pending={pending}
							onBack={() => setView({ at: "list" })}
							onDelete={() => setDeleting(view.account)}
							onSave={(input) =>
								change((p) => saveLockedAccount(p, view.account?.id ?? null, input))
							}
						/>
					) : view.at === "entry" ? (
						<EntryForm
							account={view.account}
							pending={pending}
							onBack={() => setView({ at: "list" })}
							onSave={(entry) => change((p) => addLockedEntry(p, entry))}
						/>
					) : (
						<>
							<DialogHeader>
								<DialogTitle>Credits and debts</DialogTitle>
								<DialogDescription>
									Kept out of every total, list and export. Closing this locks them.
								</DialogDescription>
							</DialogHeader>
							{data.accounts.length > 0 && (
								<div>
									<p className="text-xs text-muted-foreground">Left to pay in total</p>
									<p className="mt-1 font-figures text-3xl font-semibold tracking-tight">
										{data.owed === null ? "—" : formatCurrency(data.owed, data.baseCurrency)}
									</p>
								</div>
							)}
							<div className="space-y-10">
								{GROUPS.map(({ kind, title, add }) => {
									const group = data.accounts.filter((a) => a.kind === kind);
									return (
										<section key={kind} aria-label={title}>
											<SectionHead title={title} />
											{group.length === 0 ? (
												<EmptyNote>None yet.</EmptyNote>
											) : (
												<div className="space-y-6 pt-3">
													{group.map((account) => (
														<AccountBlock
															key={account.id}
															account={account}
															pending={pending}
															onEdit={() => setView({ at: "account", account, kind })}
															onAdd={() => setView({ at: "entry", account })}
															onRemove={(id) => change((p) => removeLockedEntry(p, id))}
														/>
													))}
												</div>
											)}
											<Button
												variant="outline"
												size="sm"
												className="mt-4"
												onClick={() => setView({ at: "account", account: null, kind })}
											>
												{add}
											</Button>
										</section>
									);
								})}
							</div>
						</>
					)}
				</DialogContent>
			</Dialog>
			<ConfirmDelete
				open={!!deleting}
				onOpenChange={(v) => !v && setDeleting(null)}
				title="Delete this account?"
				description="Its history goes with it."
				onConfirm={async () => {
					if (!deleting || !pass) return;
					if (await run(() => deleteLockedAccount(pass, deleting.id))) setView({ at: "list" });
					setDeleting(null);
				}}
			/>
		</>
	);
}

function PinStep({ run }: { run: (call: () => Promise<Reply>) => Promise<boolean> }) {
	const [isSet, setIsSet] = useState<boolean | null>(null);
	const [pin, setPin] = useState("");
	/** The first of the two entries when choosing a PIN. */
	const [first, setFirst] = useState<string | null>(null);
	const [pending, startTransition] = useTransition();

	useEffect(() => {
		let live = true;
		getLockState()
			.catch(() => ({ error: NEEDS_CONNECTION }))
			.then((r) => {
				if (!live) return;
				if ("error" in r) toast.error(r.error);
				else setIsSet(r.set);
			});
		return () => {
			live = false;
		};
	}, []);

	function onChange(value: string) {
		const digits = value.replace(/\D/g, "").slice(0, PIN_LENGTH);
		setPin(digits);
		if (digits.length < PIN_LENGTH || isSet === null || pending) return;
		if (!isSet && first === null) {
			setFirst(digits);
			setPin("");
			return;
		}
		if (!isSet && first !== digits) {
			toast.error("The PINs differ. Start again.");
			setFirst(null);
			setPin("");
			return;
		}
		startTransition(async () => {
			const ok = await run(() => (isSet ? unlock(digits) : choosePin(digits)));
			if (ok) return;
			setFirst(null);
			setPin("");
		});
	}

	const title = isSet === false ? (first ? "Repeat the PIN" : "Choose a PIN") : "Enter PIN";
	return (
		<>
			<DialogHeader>
				<DialogTitle>{title}</DialogTitle>
				<DialogDescription className={isSet === false ? undefined : "sr-only"}>
					6 digits. It can&apos;t be recovered, so keep it somewhere safe.
				</DialogDescription>
			</DialogHeader>
			<div className="relative">
				{/* Not a password field: the browser would offer to save it. */}
				<Input
					aria-label="PIN"
					autoFocus
					type="text"
					inputMode="numeric"
					autoComplete="off"
					data-1p-ignore
					value={pin}
					onChange={(e) => onChange(e.target.value)}
					className="text-center tracking-[0.5em] [-webkit-text-security:disc]"
				/>
				{(pending || isSet === null) && (
					<Spinner className="absolute top-1/2 right-3 -translate-y-1/2" />
				)}
			</div>
		</>
	);
}

function AccountBlock({
	account,
	pending,
	onEdit,
	onAdd,
	onRemove,
}: {
	account: LockedAccount;
	pending: boolean;
	onEdit: () => void;
	onAdd: () => void;
	onRemove: (id: string) => void;
}) {
	const { name, kind, currency, balance, dueDay, dueAmount, entries } = account;
	const isDebt = kind === "debt";
	const payoff = isDebt
		? payoffMonth(-balance, dueAmount, dueDay, format(new Date(), "yyyy-MM-dd"))
		: null;
	return (
		<section aria-label={name}>
			<div className="flex items-baseline justify-between gap-3">
				<p className="min-w-0 truncate text-sm font-medium">{name}</p>
				<p className="font-figures text-sm font-medium">
					{isDebt && balance > -0.005
						? "Paid off"
						: formatCurrency(isDebt ? -balance : balance, currency)}
				</p>
			</div>
			{dueDay && (
				<p className="text-xs text-muted-foreground">
					{dueAmount ? `${formatCurrency(dueAmount, currency)} due` : "Due"} on day {dueDay} of the
					month
				</p>
			)}
			{payoff && (
				<p className="text-xs text-muted-foreground">
					Paid off around {format(new Date(`${payoff}-01T00:00:00`), "MMMM yyyy")}
				</p>
			)}
			{entries.length > 0 && (
				<ul className="mt-2 divide-y divide-rule border-y border-rule">
					{entries.map((e) => (
						<li key={e.id} className="flex items-center gap-2 py-1.5 text-sm">
							<span className="w-12 shrink-0 text-xs text-muted-foreground">
								{format(new Date(`${e.date}T00:00:00`), "d MMM")}
							</span>
							<span className="min-w-0 flex-1 truncate">{e.description || "Payment"}</span>
							<span className="font-figures">{formatCurrency(e.amount, currency)}</span>
							{e.linked ? (
								// An ordinary transaction: it is deleted where it was added.
								<span className="size-8" />
							) : (
								<Button
									variant="ghost"
									size="icon"
									className="size-8 text-muted-foreground"
									disabled={pending}
									aria-label={`Remove ${e.description || "payment"}`}
									onClick={() => onRemove(e.id)}
								>
									<HugeiconsIcon icon={Delete01Icon} className="size-4" />
								</Button>
							)}
						</li>
					))}
				</ul>
			)}
			<div className="mt-2 flex gap-2">
				<Button variant="outline" size="sm" onClick={onAdd}>
					Add payment
				</Button>
				<Button variant="ghost" size="sm" onClick={onEdit}>
					Edit
				</Button>
			</div>
		</section>
	);
}

function FormButtons({
	pending,
	onBack,
	onDelete,
}: {
	pending: boolean;
	onBack: () => void;
	onDelete?: () => void;
}) {
	return (
		<div className="flex items-center gap-2 pt-2">
			{onDelete && (
				<Button
					type="button"
					variant="ghost"
					className="text-destructive hover:text-destructive"
					disabled={pending}
					onClick={onDelete}
				>
					Delete
				</Button>
			)}
			<Button type="button" variant="ghost" className="ml-auto" disabled={pending} onClick={onBack}>
				Cancel
			</Button>
			<Button type="submit" disabled={pending} className="gap-1.5">
				{pending && <Spinner />}
				{pending ? "Saving…" : "Save"}
			</Button>
		</div>
	);
}

function AccountForm({
	account,
	kind,
	baseCurrency,
	categories,
	pending,
	onBack,
	onDelete,
	onSave,
}: {
	account: LockedAccount | null;
	kind: LockedKind;
	baseCurrency: string;
	categories: Opened["categories"];
	pending: boolean;
	onBack: () => void;
	onDelete: () => void;
	onSave: (input: Parameters<typeof saveLockedAccount>[2]) => void;
}) {
	const [name, setName] = useState(account?.name ?? "");
	const [currency, setCurrency] = useState<Currency>(
		toCurrency(account?.currency ?? (kind === "debt" ? baseCurrency : "UAH")),
	);
	const isDebt = kind === "debt";
	// A debt is typed as what is left to pay; it is kept as a minus, like a credit's balance.
	const [balance, setBalance] = useState(
		account ? String(Number((isDebt ? -account.balance : account.balance).toFixed(2))) : "",
	);
	const [link, setLink] = useState(account?.linkedAccountId ?? NONE);
	const canLink = isDebt && currency === baseCurrency;
	const [dueDay, setDueDay] = useState(account?.dueDay ? String(account.dueDay) : "");
	const [dueAmount, setDueAmount] = useState(account?.dueAmount ? String(account.dueAmount) : "");
	const [bank, setBank] = useState(account?.pushBank ?? NONE);

	function onSubmit(e: React.FormEvent) {
		e.preventDefault();
		const figure = parseAmount(balance) ?? 0;
		const due = parseAmount(dueAmount);
		const day = dueDay.trim() ? Number(dueDay) : null;
		if (!name.trim() || Number.isNaN(figure) || Number.isNaN(due)) {
			toast.error("Check the name and amounts");
			return;
		}
		if (day !== null && !(Number.isInteger(day) && day >= 1 && day <= 31)) {
			toast.error("The due day is 1 to 31");
			return;
		}
		onSave({
			name: name.trim(),
			currency,
			kind,
			balance: isDebt ? 0 - figure : figure,
			linkedAccountId: canLink && link !== NONE ? link : null,
			pushBank: PUSH_BANKS.find((b) => b.id === bank)?.id ?? null,
			dueDay: day,
			dueAmount: due || null,
		});
	}

	return (
		<>
			<DialogHeader>
				<DialogTitle>{account ? account.name : isDebt ? "New debt" : "New credit"}</DialogTitle>
				<DialogDescription>
					{isDebt ? "What you owe a person." : "A minus in the balance is money owed."}
				</DialogDescription>
			</DialogHeader>
			<form onSubmit={onSubmit} className="space-y-4">
				<div className="space-y-2">
					<Label htmlFor="locked-name">Name</Label>
					<Input
						id="locked-name"
						autoComplete="off"
						value={name}
						onChange={(e) => setName(e.target.value)}
					/>
				</div>
				<div className="grid grid-cols-2 gap-3">
					<div className="space-y-2">
						<Label htmlFor="locked-balance">{isDebt ? "Left to pay" : "Balance"}</Label>
						<Input
							id="locked-balance"
							autoComplete="off"
							placeholder={isDebt ? "1 000" : "-1 000"}
							value={balance}
							onChange={(e) => setBalance(e.target.value)}
						/>
					</div>
					<div className="space-y-2">
						<Label htmlFor="locked-currency">Currency</Label>
						<Select value={currency} onValueChange={(v) => setCurrency(toCurrency(v))}>
							<SelectTrigger id="locked-currency">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{CURRENCIES.map((c) => (
									<SelectItem key={c} value={c}>
										{c}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</div>
					<div className="space-y-2">
						<Label htmlFor="locked-due-amount">Monthly payment</Label>
						<Input
							id="locked-due-amount"
							inputMode="decimal"
							autoComplete="off"
							value={dueAmount}
							onChange={(e) => setDueAmount(e.target.value)}
						/>
					</div>
					<div className="space-y-2">
						<Label htmlFor="locked-due-day">Due day</Label>
						<Input
							id="locked-due-day"
							inputMode="numeric"
							autoComplete="off"
							placeholder="1–31"
							value={dueDay}
							onChange={(e) => setDueDay(e.target.value)}
						/>
					</div>
				</div>
				{canLink && (
					<div className="space-y-2">
						<Label htmlFor="locked-link">Paid off by transactions in</Label>
						<Select value={link} onValueChange={setLink}>
							<SelectTrigger id="locked-link">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								<SelectItem value={NONE}>None</SelectItem>
								{categories.map((c) => (
									<SelectItem key={c.id} value={c.id}>
										{c.name}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
						<p className="text-xs text-muted-foreground">
							Each one added from now on lowers what is left.
						</p>
					</div>
				)}
				{!isDebt && (
					<div className="space-y-2">
						<Label htmlFor="locked-bank">Follows notifications of</Label>
						<Select value={bank} onValueChange={setBank}>
							<SelectTrigger id="locked-bank">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								<SelectItem value={NONE}>None</SelectItem>
								{PUSH_BANKS.map((b) => (
									<SelectItem key={b.id} value={b.id}>
										{b.name}, second card
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</div>
				)}
				<FormButtons pending={pending} onBack={onBack} onDelete={account ? onDelete : undefined} />
			</form>
		</>
	);
}

function EntryForm({
	account,
	pending,
	onBack,
	onSave,
}: {
	account: LockedAccount;
	pending: boolean;
	onBack: () => void;
	onSave: (entry: Parameters<typeof addLockedEntry>[1]) => void;
}) {
	const [amount, setAmount] = useState(account.dueAmount ? String(account.dueAmount) : "");
	const [date, setDate] = useState(() => format(new Date(), "yyyy-MM-dd"));
	const [description, setDescription] = useState("");

	return (
		<>
			<DialogHeader>
				<DialogTitle>{account.name}</DialogTitle>
				<DialogDescription>
					{account.kind === "debt"
						? "Lowers what is left; a minus is money borrowed again."
						: "Money in raises the balance; a minus is money out."}
				</DialogDescription>
			</DialogHeader>
			<form
				onSubmit={(e) => {
					e.preventDefault();
					const value = parseAmount(amount);
					if (!value || !date) {
						toast.error("Enter an amount and a date");
						return;
					}
					onSave({ accountId: account.id, amount: value, date, description });
				}}
				className="space-y-4"
			>
				<div className="grid grid-cols-2 gap-3">
					<div className="space-y-2">
						<Label htmlFor="locked-amount">Amount, {account.currency}</Label>
						<Input
							id="locked-amount"
							autoComplete="off"
							value={amount}
							onChange={(e) => setAmount(e.target.value)}
						/>
					</div>
					<div className="space-y-2">
						<Label htmlFor="locked-date">Date</Label>
						<Input
							id="locked-date"
							type="date"
							value={date}
							onChange={(e) => setDate(e.target.value)}
						/>
					</div>
				</div>
				<div className="space-y-2">
					<Label htmlFor="locked-description">Description</Label>
					<Input
						id="locked-description"
						autoComplete="off"
						placeholder="Optional"
						value={description}
						onChange={(e) => setDescription(e.target.value)}
					/>
				</div>
				<FormButtons pending={pending} onBack={onBack} />
			</form>
		</>
	);
}
