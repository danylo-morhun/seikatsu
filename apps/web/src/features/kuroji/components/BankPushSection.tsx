"use client";

import { Button } from "@seikatsu/ui";
import { useTransition } from "react";
import { toast } from "sonner";
import { Spinner } from "@/components/Spinner";
import { setPushAccount } from "@/features/kuroji/actions/capture";
import type { PushAccount } from "@/features/kuroji/actions/capture-data";
import type { getAccounts } from "@/features/kuroji/actions/data";
import { AccountPicker } from "@/features/kuroji/components/AccountSelect";
import { PUSH_BANKS, type PushBank } from "@/features/kuroji/lib/bank-push";
import { formatCurrency } from "@/features/kuroji/lib/format";

type Account = Awaited<ReturnType<typeof getAccounts>>[number];

function status(linked: PushAccount | undefined): string {
	if (!linked) return "Off";
	const { bankBalance, kurojiBalance, currency } = linked;
	if (bankBalance === null) return "Waiting for the first notification";
	if (Math.abs(bankBalance - kurojiBalance) < 1) return "Balance matches the bank";
	return `Bank ${formatCurrency(bankBalance, currency)}, Kuroji ${formatCurrency(kurojiBalance, currency)}: a payment is missing or doubled`;
}

/** Settings: which account each bank's notifications post to, and how to set up the Shortcut. */
export function BankPushSection({
	workspaceId,
	accounts,
	linked,
	hasKey,
}: {
	workspaceId: string;
	accounts: Account[];
	linked: PushAccount[];
	hasKey: boolean;
}) {
	const [isPending, startTransition] = useTransition();

	function save(bank: PushBank, accountId: string | null) {
		startTransition(async () => {
			const result = await setPushAccount(workspaceId, { bank, accountId }).catch(() => ({
				error: "Couldn't save. Check your connection.",
			}));
			if ("error" in result) toast.error(result.error);
		});
	}

	return (
		<div className="space-y-3">
			{PUSH_BANKS.map((bank) => {
				const current = linked.find((l) => l.bank === bank.id);
				return (
					<div key={bank.id} className="space-y-2">
						<div className="flex flex-wrap items-center gap-2">
							<span className="w-24 shrink-0 text-sm">{bank.name}</span>
							<AccountPicker
								aria-label={`Account for ${bank.name} notifications`}
								className="w-56"
								value={current?.accountId ?? ""}
								onValueChange={(id) => save(bank.id, id)}
								accounts={accounts}
								placeholder="Pick an account"
							/>
							{current && (
								<Button
									variant="ghost"
									className="text-muted-foreground"
									disabled={isPending}
									onClick={() => save(bank.id, null)}
								>
									Turn off
								</Button>
							)}
							{isPending && <Spinner />}
						</div>
						<p className="text-xs text-muted-foreground">{status(current)}</p>
					</div>
				);
			})}
			{linked.length > 0 && (
				<ol className="list-decimal space-y-1.5 pl-5 text-sm">
					<li>
						On the iPhone, open Shortcuts → Automation and add <b>When I receive a notification</b>{" "}
						from the bank's app. Leave Notify off.
					</li>
					<li>
						Add a <b>Text</b> action with the <b>Notification</b> variable in it.
					</li>
					<li>
						Add <b>Get Contents of URL</b>:{" "}
						<code className="font-mono text-xs">/api/kuroji/push</code> on this site's address,
						Method <b>POST</b>, and the same <b>Authorization</b> header as the Apple Pay Shortcut.
						{!hasKey && " Set up Apple Pay above first: it makes the key."}
					</li>
					<li>
						Request Body <b>JSON</b>, two Text fields:{" "}
						<code className="font-mono text-xs">bank</code> →{" "}
						<code className="font-mono text-xs">abank</code>,{" "}
						<code className="font-mono text-xs">text</code> → the Text action.
					</li>
				</ol>
			)}
		</div>
	);
}
