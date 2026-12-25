"use client";

import { Button, Input, Label } from "@seikatsu/ui";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { ConfirmDelete } from "@/components/ConfirmDelete";
import { Spinner } from "@/components/Spinner";
import {
	connectBinance,
	disconnectBinance,
	syncBinanceNow,
} from "@/features/kuroji/actions/binance";
import type { BinanceStatus } from "@/features/kuroji/actions/binance-data";
import type { getAccounts } from "@/features/kuroji/actions/data";
import { AccountPicker } from "@/features/kuroji/components/AccountSelect";
import { formatDateTime } from "@/features/kuroji/lib/dates";
import { NEEDS_CONNECTION } from "@/features/pwa/lib/run";

type Account = Awaited<ReturnType<typeof getAccounts>>[number];

function statusLine({ balance, kurojiBalance }: BinanceStatus): string {
	if (balance === null) return "Not synced yet";
	if (Math.abs(balance - kurojiBalance) < 0.01) return "Balance matches Binance";
	return `Binance ${balance.toFixed(2)} USDT, Kuroji ${kurojiBalance.toFixed(2)}: a trade is still open, or something is missing`;
}

/** Settings: the read-only Binance key and how its last sync went. */
export function BinanceSection({
	workspaceId,
	accounts,
	status,
}: {
	workspaceId: string;
	accounts: Account[];
	status: BinanceStatus | null;
}) {
	const [accountId, setAccountId] = useState("");
	const [apiKey, setApiKey] = useState("");
	const [apiSecret, setApiSecret] = useState("");
	const [confirming, setConfirming] = useState(false);
	const [isPending, startTransition] = useTransition();

	if (status) {
		const name = accounts.find((a) => a.id === status.accountId)?.name ?? "Binance";
		return (
			<div className="flex flex-wrap items-start justify-between gap-3">
				<div className="min-w-0">
					<p className="text-sm font-medium">{name}</p>
					<p className="text-xs text-muted-foreground">{statusLine(status)}</p>
					{status.lastSyncedAt && (
						<p className="text-xs text-muted-foreground">
							Last synced{" "}
							<time dateTime={new Date(status.lastSyncedAt).toISOString()} suppressHydrationWarning>
								{formatDateTime(new Date(status.lastSyncedAt))}
							</time>
						</p>
					)}
					{status.lastError && <p className="mt-1 text-xs text-destructive">{status.lastError}</p>}
				</div>
				<div className="flex gap-2">
					<Button
						variant="outline"
						size="sm"
						className="gap-1.5"
						disabled={isPending}
						onClick={() =>
							startTransition(async () => {
								const result = await syncBinanceNow(workspaceId).catch(() => ({
									error: NEEDS_CONNECTION,
								}));
								if ("error" in result) toast.error(result.error);
								else toast.success(result.imported ? `${result.imported} added` : "Nothing new");
							})
						}
					>
						{isPending && <Spinner />}
						{isPending ? "Syncing…" : "Sync now"}
					</Button>
					<Button
						variant="ghost"
						size="sm"
						className="text-muted-foreground"
						disabled={isPending}
						onClick={() => setConfirming(true)}
					>
						Disconnect
					</Button>
				</div>
				<ConfirmDelete
					open={confirming}
					onOpenChange={setConfirming}
					title="Disconnect Binance?"
					description="The key is deleted here. Delete it at Binance too. What was imported stays."
					confirmLabel="Disconnect"
					onConfirm={async () => {
						const result = await disconnectBinance(workspaceId).catch(() => ({
							error: NEEDS_CONNECTION,
						}));
						if ("error" in result) toast.error(result.error);
						setConfirming(false);
					}}
				/>
			</div>
		);
	}

	return (
		<form
			className="space-y-4"
			onSubmit={(e) => {
				e.preventDefault();
				startTransition(async () => {
					const result = await connectBinance(workspaceId, {
						accountId,
						apiKey,
						apiSecret,
					}).catch(() => ({ error: NEEDS_CONNECTION }));
					if ("error" in result) {
						toast.error(result.error);
						return;
					}
					setApiKey("");
					setApiSecret("");
				});
			}}
		>
			<ol className="list-decimal space-y-1.5 pl-5 text-sm">
				<li>
					At Binance, open <b>API Management</b> and create a system-generated key.
				</li>
				<li>
					Leave only <b>Enable Reading</b> on, and restrict the key to this server's IP address.
				</li>
				<li>Paste both parts here. A key that can trade or withdraw is refused.</li>
			</ol>
			<div className="space-y-2">
				<Label>Account</Label>
				<AccountPicker
					aria-label="Account for Binance"
					className="w-56"
					value={accountId}
					onValueChange={setAccountId}
					accounts={accounts}
					placeholder="Pick a USD account"
				/>
			</div>
			<div className="grid gap-4 sm:grid-cols-2">
				<div className="space-y-2">
					<Label htmlFor="binance-key">API key</Label>
					<Input
						id="binance-key"
						autoComplete="off"
						value={apiKey}
						onChange={(e) => setApiKey(e.target.value)}
					/>
				</div>
				<div className="space-y-2">
					<Label htmlFor="binance-secret">Secret key</Label>
					<Input
						id="binance-secret"
						autoComplete="off"
						className="[-webkit-text-security:disc]"
						value={apiSecret}
						onChange={(e) => setApiSecret(e.target.value)}
					/>
				</div>
			</div>
			<Button
				type="submit"
				variant="outline"
				className="gap-1.5"
				disabled={isPending || !accountId || !apiKey || !apiSecret}
			>
				{isPending && <Spinner />}
				{isPending ? "Connecting…" : "Connect"}
			</Button>
		</form>
	);
}
