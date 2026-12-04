"use client";

import { Add01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button, Checkbox, Label } from "@seikatsu/ui";
import { useId, useOptimistic, useState, useTransition } from "react";
import { toast } from "sonner";
import { ConfirmDelete } from "@/components/ConfirmDelete";
import { SettingsSection } from "@/components/SettingsSection";
import { Spinner } from "@/components/Spinner";
import { disconnectGoogle, setCalendarShown, syncNow } from "@/features/calendar/actions/google";
import type { GoogleAccountRow } from "@/features/calendar/google/settings";

const AGO = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

function ago(at: Date): string {
	const minutes = Math.round((at.getTime() - Date.now()) / 60_000);
	if (minutes > -60) return AGO.format(minutes, "minute");
	const hours = Math.round(minutes / 60);
	return hours > -24 ? AGO.format(hours, "hour") : AGO.format(Math.round(hours / 24), "day");
}

const CONNECT = "/api/calendar/google/connect";

/** Not connected: what it does, and the way to Google's consent. */
export function ConnectGoogle({ error }: { error?: string }) {
	return (
		<SettingsSection
			title="Google Calendar"
			description="Both ways: Google's events on the home calendar, seikatsu's rows in Google."
		>
			<div className="space-y-3 py-3">
				<p className="max-w-prose text-sm text-muted-foreground">
					Your Google calendars show on seikatsu's calendar, and you can move or change their events
					from here. seikatsu writes its own rows (your events, cards due, booked calls, the car,
					bills) to a calendar of their own, "seikatsu"; change one there and it changes here. You
					can connect several Google accounts.
				</p>
				{error && (
					<p role="alert" className="text-[0.8rem] text-destructive">
						{error}
					</p>
				)}
				<Button asChild>
					<a href={CONNECT}>Connect Google Calendar</a>
				</Button>
			</div>
		</SettingsSection>
	);
}

/** Connected: each account with its calendars, then add another and sync now. */
export function GoogleAccounts({
	accounts,
	error,
}: {
	accounts: GoogleAccountRow[];
	error?: string;
}) {
	const [syncing, startSync] = useTransition();
	return (
		<>
			{accounts.map((a) => (
				<AccountSection key={a.id} account={a} several={accounts.length > 1} />
			))}
			<div className="flex flex-wrap items-center gap-2 px-(--head-inset)">
				<Button asChild variant="outline" className="gap-1.5">
					<a href={`${CONNECT}?add`}>
						<HugeiconsIcon icon={Add01Icon} className="size-4" strokeWidth={2} />
						Add Google account
					</a>
				</Button>
				<Button
					variant="ghost"
					className="gap-1.5"
					disabled={syncing}
					onClick={() =>
						startSync(async () => {
							const result = await syncNow().catch(() => ({ error: "Couldn't reach seikatsu" }));
							if ("error" in result) toast.error(result.error);
						})
					}
				>
					{syncing && <Spinner />}
					{syncing ? "Syncing…" : "Sync now"}
				</Button>
				{error && (
					<p role="alert" className="basis-full text-[0.8rem] text-destructive">
						{error}
					</p>
				)}
			</div>
		</>
	);
}

/** One account: who it is, how its sync went, its calendars to show; disconnect. */
function AccountSection({ account, several }: { account: GoogleAccountRow; several: boolean }) {
	const id = useId();
	const [leaving, setLeaving] = useState(false);
	const [, startToggle] = useTransition();
	const [calendars, setOptimistic] = useOptimistic(
		account.calendars,
		(list, next: { id: string; shown: boolean }) =>
			list.map((c) => (c.id === next.id ? { ...c, shown: next.shown } : c)),
	);
	const status = account.lastError
		? `Last sync failed: ${account.lastError}`
		: account.lastSyncedAt
			? `Synced ${ago(new Date(account.lastSyncedAt))}`
			: "First sync on its way";

	return (
		<SettingsSection
			title={account.email}
			description={
				<span className={account.lastError ? "text-destructive" : undefined}>{status}</span>
			}
			action={
				<Button
					variant="ghost"
					size="sm"
					className="text-muted-foreground hover:text-destructive"
					onClick={() => setLeaving(true)}
				>
					Disconnect
				</Button>
			}
		>
			<ul className="inset-group" aria-label={`${account.email}'s calendars`}>
				{calendars.length === 0 && (
					<li className="py-3 text-sm text-muted-foreground">
						Its calendars arrive with the sync.
					</li>
				)}
				{calendars.map((c) => (
					<li key={c.id} className="flex items-start gap-3 py-3">
						<Checkbox
							id={`${id}-${c.id}`}
							checked={c.own || c.shown}
							disabled={c.own}
							onCheckedChange={(v) =>
								startToggle(async () => {
									setOptimistic({ id: c.id, shown: v === true });
									const result = await setCalendarShown({ id: c.id, shown: v === true }).catch(
										() => ({ error: "Couldn't save. Check your connection." }),
									);
									if ("error" in result) toast.error(result.error);
								})
							}
							className="mt-0.5"
						/>
						<div className="min-w-0 flex-1">
							<Label
								htmlFor={`${id}-${c.id}`}
								className="flex items-center gap-2 text-sm font-normal"
							>
								<span
									aria-hidden
									className="size-2.5 shrink-0 rounded-full bg-(--dot)"
									style={{ "--dot": c.color ?? "var(--muted-foreground)" } as React.CSSProperties}
								/>
								<span className="truncate">{c.name}</span>
							</Label>
							<p className="mt-0.5 text-sm text-muted-foreground">
								{c.own
									? "seikatsu's own rows, kept in step both ways"
									: c.writable
										? "Its events can be moved and changed here"
										: "Read only"}
							</p>
						</div>
					</li>
				))}
			</ul>
			<ConfirmDelete
				open={leaving}
				onOpenChange={setLeaving}
				title={`Disconnect ${account.email}?`}
				description={
					account.mirror
						? several
							? `seikatsu stops reading its calendars. Its "seikatsu" calendar stays in Google as it is; seikatsu's rows move to your next account.`
							: `seikatsu stops reading its calendars and writing to "seikatsu". That calendar stays in Google with what's in it.`
						: "seikatsu stops reading its calendars. Nothing changes in Google."
				}
				confirmLabel="Disconnect"
				onConfirm={async () => {
					const result = await disconnectGoogle({ id: account.id });
					if ("error" in result) toast.error(result.error);
					else setLeaving(false);
				}}
			/>
		</SettingsSection>
	);
}
