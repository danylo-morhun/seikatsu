"use client";

import {
	Button,
	DropdownMenu,
	DropdownMenuCheckboxItem,
	DropdownMenuContent,
	DropdownMenuTrigger,
	Input,
	Label,
} from "@seikatsu/ui";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Spinner } from "@/components/Spinner";
import { saveTaxes } from "@/features/kuroji/actions/taxes";
import { parseAmount } from "@/features/kuroji/lib/transaction-schema";

interface Props {
	workspaceId: string;
	currency: string;
	contributions: number;
	income: { id: string; name: string; taxRate: number | null }[];
	expense: { id: string; name: string; paysTax: boolean }[];
}

export function TaxSettingsForm({ workspaceId, currency, contributions, income, expense }: Props) {
	const [rates, setRates] = useState<Record<string, string>>(() =>
		Object.fromEntries(income.map((a) => [a.id, a.taxRate === null ? "" : String(a.taxRate)])),
	);
	const [monthly, setMonthly] = useState(contributions ? String(contributions) : "");
	const [paying, setPaying] = useState(
		() => new Set(expense.filter((a) => a.paysTax).map((a) => a.id)),
	);
	const [isPending, startTransition] = useTransition();
	const payingNames = expense.filter((a) => paying.has(a.id)).map((a) => a.name);

	function onSubmit(e: React.FormEvent) {
		e.preventDefault();
		const parsed = income.map((a) => ({
			accountId: a.id,
			rate: parseAmount(rates[a.id]) ?? null,
		}));
		const amount = parseAmount(monthly) ?? null;
		if (Number.isNaN(amount) || parsed.some((r) => Number.isNaN(r.rate))) {
			toast.error("Check the rates and the amount");
			return;
		}
		startTransition(async () => {
			const result = await saveTaxes(workspaceId, {
				contributions: amount,
				rates: parsed,
				paymentIds: [...paying],
			});
			if ("error" in result) toast.error(result.error);
			else toast.success("Taxes saved");
		});
	}

	return (
		<form onSubmit={onSubmit} className="max-w-md space-y-4">
			<fieldset className="space-y-2">
				<legend className="text-sm font-medium">Tax on income, %</legend>
				{income.map((a) => (
					<div key={a.id} className="flex items-center justify-between gap-4">
						<Label htmlFor={`tax-${a.id}`} className="min-w-0 truncate font-normal">
							{a.name}
						</Label>
						<Input
							id={`tax-${a.id}`}
							inputMode="decimal"
							autoComplete="off"
							placeholder="None"
							className="w-24"
							value={rates[a.id] ?? ""}
							onChange={(e) => setRates((r) => ({ ...r, [a.id]: e.target.value }))}
						/>
					</div>
				))}
				<p className="text-xs text-muted-foreground">
					Empty takes the parent account&apos;s rate. 0 means no tax.
				</p>
			</fieldset>
			<div className="space-y-2">
				<Label htmlFor="tax-contributions">Contributions per month, {currency}</Label>
				<Input
					id="tax-contributions"
					inputMode="decimal"
					autoComplete="off"
					placeholder="None"
					value={monthly}
					onChange={(e) => setMonthly(e.target.value)}
				/>
				<p className="text-xs text-muted-foreground">Counted in months with taxed income.</p>
			</div>
			<div className="space-y-2">
				<Label htmlFor="tax-paying">Categories that pay it</Label>
				<DropdownMenu>
					<DropdownMenuTrigger asChild>
						<Button
							id="tax-paying"
							type="button"
							variant="outline"
							className="w-full justify-start font-normal"
						>
							<span className="truncate">{payingNames.join(", ") || "Choose categories"}</span>
						</Button>
					</DropdownMenuTrigger>
					<DropdownMenuContent align="start" className="max-h-72 overflow-y-auto">
						{expense.map((a) => (
							<DropdownMenuCheckboxItem
								key={a.id}
								checked={paying.has(a.id)}
								onSelect={(e) => e.preventDefault()}
								onCheckedChange={(on) =>
									setPaying((before) => {
										const next = new Set(before);
										if (on) next.add(a.id);
										else next.delete(a.id);
										return next;
									})
								}
							>
								{a.name}
							</DropdownMenuCheckboxItem>
						))}
					</DropdownMenuContent>
				</DropdownMenu>
				<p className="text-xs text-muted-foreground">
					Their transactions settle the tax and don&apos;t count as spending. Sub-accounts are
					included.
				</p>
			</div>
			<Button type="submit" disabled={isPending} className="gap-1.5">
				{isPending && <Spinner />}
				{isPending ? "Saving…" : "Save changes"}
			</Button>
		</form>
	);
}
