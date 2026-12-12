import {
	Call02Icon,
	Cancel01Icon,
	DiamondIcon,
	HourglassIcon,
	Logout03Icon,
	Mail01Icon,
	Search01Icon,
	SentIcon,
	StarIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { cn } from "@seikatsu/ui";
import { STATUS_CONFIG, type Status } from "../lib/stages";

/**
 * Each status: its glyph, and a colour by what it means for the search (ui-rules.md rule 6).
 * The glyph tells statuses apart; colour only says where an application stands: not sent yet
 * (muted), waiting (ink), moving (the Kyuu pigment), an offer (positive), a no (negative).
 */
export const STATUS_LOOK: Record<Status, { icon: typeof SentIcon; className: string }> = {
	sourced: { icon: Search01Icon, className: "text-muted-foreground" },
	drafted: { icon: Mail01Icon, className: "text-muted-foreground" },
	applied: { icon: SentIcon, className: "text-foreground" },
	hr_screening: { icon: Call02Icon, className: "text-primary" },
	technical_interview: { icon: DiamondIcon, className: "text-primary" },
	offer: { icon: StarIcon, className: "text-positive" },
	rejected: { icon: Cancel01Icon, className: "text-negative" },
	withdrawn: { icon: Logout03Icon, className: "text-muted-foreground/70" },
	ghosted: { icon: HourglassIcon, className: "text-muted-foreground/70" },
};

/** A status as a glyph and a word in its colour; `detail` follows it ("3d", "Oct 21"). */
export function StatusMark({
	status,
	detail,
	className,
}: {
	status: Status;
	detail?: React.ReactNode;
	className?: string;
}) {
	const { icon, className: tone } = STATUS_LOOK[status];
	return (
		<span
			className={cn(
				"inline-flex min-w-0 items-center gap-1.5 text-xs font-medium whitespace-nowrap",
				tone,
				className,
			)}
		>
			<HugeiconsIcon icon={icon} className="size-3.5 shrink-0" strokeWidth={2} />
			<span>{STATUS_CONFIG[status].label}</span>
			{detail && <span className="truncate font-normal opacity-75">· {detail}</span>}
		</span>
	);
}
