"use client";

import { cn } from "@seikatsu/ui";
import { AssigneeAvatar } from "@/features/seiryu/components/AssigneeAvatar";
import type { Assignee } from "@/features/seiryu/lib/assignee";

const TABS: { value: Assignee | ""; label: string }[] = [
	{ value: "", label: "All cards" },
	{ value: "me", label: "Mine" },
	{ value: "claude", label: "Claude's" },
];

interface Props {
	value: Assignee | "";
	/** Cards per side under the other filters: all, the user's, Claude's. */
	counts: Record<"" | Assignee, number>;
	onChange: (value: Assignee | "") => void;
}

/** Whose cards the board shows, always in sight: everyone, the user's, or Claude's. */
export function WhoTabs({ value, counts, onChange }: Props) {
	return (
		<div role="group" aria-label="Whose cards" className="flex items-center gap-1">
			{TABS.map((tab) => {
				const on = tab.value === value;
				return (
					<button
						key={tab.value || "all"}
						type="button"
						aria-pressed={on}
						onClick={() => onChange(tab.value)}
						className={cn(
							"inline-flex h-8 items-center gap-1.5 rounded-button border px-2.5 text-xs outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring",
							on
								? "border-(--head-rule) bg-surface-2 text-foreground"
								: "border-transparent text-muted-foreground hover:text-foreground",
						)}
					>
						{tab.value && <AssigneeAvatar assignee={tab.value} size="xs" />}
						{tab.label}
						<span className="font-figures tabular-nums text-muted-foreground">
							{counts[tab.value]}
						</span>
					</button>
				);
			})}
		</div>
	);
}
