"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
	CheckListIcon,
	HourglassIcon,
	Link04Icon,
	Moon02Icon,
	Note01Icon,
	RepeatIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { cn } from "@seikatsu/ui";
import { memo, useId, useState } from "react";
import { formatShortDate } from "@/features/kuroji/lib/dates";
import { AssigneeAvatar } from "@/features/seiryu/components/AssigneeAvatar";
import { DueDateChip } from "@/features/seiryu/components/DueDateChip";
import { PriorityBadge } from "@/features/seiryu/components/PriorityBadge";
import { PRIORITY_CONFIG } from "@/features/seiryu/lib/constants";
import { repeatLabel } from "@/features/seiryu/lib/repeat";
import { type CardData, isTempId, stuckDays } from "@/features/seiryu/lib/types";
import { BAR_FILL, barClip } from "@/lib/bar";

export type { CardData, ChecklistItemData, LabelData } from "@/features/seiryu/lib/types";

/** Labels named on a tile; the rest are counted, and all are in the sheet. */
const MAX_LABELS = 3;

/** Cards just created on this board: their first mount drops in, later remounts don't. */
export const freshCards = new Set<string>();

// Neighbours make room on the strong ease-out, a beat quicker than a page move.
import { SORT_TRANSITION } from "@/lib/motion";

export { SORT_TRANSITION };

// Labels and the due day ride in small hairline capsules, as one row of facts.
const PILL =
	"inline-flex h-5 items-center gap-1 rounded-button border border-(--head-rule) px-1.5 text-[11px] leading-none text-muted-foreground";

// Cards sit one tone above their lane (see --card-bg).
const TILE =
	"rounded-xl bg-(--card-bg) px-3 py-2.5 text-left [-webkit-touch-callout:none] select-none";

interface Props {
	card: CardData;
	today: string;
	/** The name of the group it's in. */
	group?: string;
	/** The open card it waits on. */
	waitingOn?: string;
	/** In a lane between the first and the finish line, where a card can get stuck. */
	inProgress?: boolean;
	onOpen?: (cardId: string) => void;
	/** Shift- or ⌘-click: adds it to (or takes it out of) the selection. */
	onSelect?: (cardId: string) => void;
	selected?: boolean;
}

// Every sortable re-renders on each drag move (dnd-kit context); the body skips that work.
export const KanbanCard = memo(function KanbanCard({
	card,
	today,
	group,
	waitingOn,
	inProgress = false,
	onOpen,
	onSelect,
	selected = false,
}: Props) {
	const isTemp = isTempId(card.id);
	const id = useId();
	const [fresh] = useState(() => freshCards.delete(card.clientKey ?? card.id));
	const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
		id: card.id,
		data: { type: "card", columnId: card.columnId },
		disabled: isTemp,
		transition: SORT_TRANSITION,
	});

	return (
		<div
			ref={setNodeRef}
			data-card-id={card.id}
			style={{ transform: CSS.Translate.toString(transform), transition }}
			{...attributes}
			{...listeners}
			// Named by its title; labels, due date and checklist read as its description,
			// then dnd-kit's how-to-move hint.
			aria-labelledby={`${id}-title`}
			aria-describedby={`${id}-meta ${attributes["aria-describedby"] ?? ""}`.trim()}
			aria-disabled={isTemp || undefined}
			data-selected={selected || undefined}
			onClick={(e) => {
				if (isTemp) return;
				if (onSelect && (e.shiftKey || e.metaKey || e.ctrlKey)) onSelect(card.id);
				else onOpen?.(card.id);
			}}
			onKeyDown={(e) => {
				listeners?.onKeyDown?.(e);
				if (!isTemp && e.key === "Enter") onOpen?.(card.id);
			}}
			className={cn(
				TILE,
				"cursor-grab outline-none transition-[box-shadow,opacity] duration-150 hover:ring-1 hover:ring-foreground/10 focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing",
				fresh && "animate-drop",
				// The lifted card travels in the overlay; its place stays as an empty slot.
				isDragging && "bg-transparent ring-1 ring-rule ring-inset [&>*]:opacity-0",
				isTemp && "cursor-default opacity-70",
				selected && "ring-2 ring-primary hover:ring-primary",
			)}
		>
			<CardBody
				card={card}
				today={today}
				id={id}
				group={group}
				waitingOn={waitingOn}
				inProgress={inProgress}
			/>
		</div>
	);
}, sameCardProps);

/** The card as it travels under the pointer: lifted off the lane by a soft shadow. */
export function KanbanCardOverlay({
	card,
	today,
	group,
}: {
	card: CardData;
	today: string;
	group?: string;
}) {
	return (
		<div className={cn(TILE, "animate-lift cursor-grabbing shadow-lg")}>
			<CardBody card={card} today={today} group={group} />
		</div>
	);
}

const CardBody = memo(
	function CardBody({
		card,
		today,
		id,
		group,
		waitingOn,
		inProgress = false,
	}: {
		card: CardData;
		today: string;
		id?: string;
		group?: string;
		waitingOn?: string;
		inProgress?: boolean;
	}) {
		const stuck = inProgress ? stuckDays(card.movedAt) : null;
		const total = card.checklistItems.length;
		const done = card.checklistItems.filter((i) => i.isCompleted).length;
		const later = card.startOn && card.startOn > today ? card.startOn : null;
		const byClaude = card.assignee === "claude";
		const hasMeta =
			card.labels.length > 0 ||
			card.priority ||
			card.dueDate ||
			later ||
			card.repeatUnit ||
			stuck ||
			total > 0 ||
			card.hasDescription;

		return (
			<div className={cn("flex flex-col gap-2", (later || waitingOn) && "opacity-60")}>
				<span id={id && `${id}-meta`} className="sr-only">
					{[
						group && `In ${group}.`,
						byClaude && "Claude's card.",
						waitingOn && `Waiting on ${waitingOn}.`,
						card.labels.length > 0 && `Labels: ${card.labels.map((l) => l.name).join(", ")}.`,
						card.priority && `${PRIORITY_CONFIG[card.priority].label} priority.`,
						card.dueDate &&
							`Due ${formatShortDate(card.dueDate, today)}${card.dueTime ? ` at ${card.dueTime}` : ""}${card.dueDate < today ? ", overdue" : ""}.`,
						card.repeatUnit &&
							card.repeatEvery &&
							`Repeats ${repeatLabel(card.repeatEvery, card.repeatUnit).toLowerCase()}.`,
						later && `Hidden until ${formatShortDate(later, today)}.`,
						stuck && `In this column for ${stuck} days.`,
						total > 0 && `${done} of ${total} checklist items done.`,
						card.hasDescription && "Has a description.",
					]
						.filter(Boolean)
						.join(" ")}
				</span>
				{/* The avatar sits beside the group, or beside the title when there's no group. */}
				{group && (
					<div aria-hidden className="flex min-w-0 items-center justify-between gap-2">
						<span className="truncate text-[11px] leading-none text-muted-foreground">{group}</span>
						<AssigneeAvatar assignee={card.assignee} size="xs" />
					</div>
				)}

				<div className="flex min-w-0 items-start justify-between gap-2">
					<p
						id={id && `${id}-title`}
						className="min-w-0 text-sm leading-snug [overflow-wrap:anywhere]"
					>
						{card.title}
					</p>
					{!group && (
						// One title line tall, so the avatar centres on the first line and adds no height.
						<span aria-hidden className="flex h-lh shrink-0 items-center text-sm leading-snug">
							<AssigneeAvatar assignee={card.assignee} size="xs" />
						</span>
					)}
				</div>
				{waitingOn && (
					<p aria-hidden className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
						<HugeiconsIcon icon={Link04Icon} className="h-3.5 w-3.5 shrink-0" />
						<span className="truncate">Waiting on {waitingOn}</span>
					</p>
				)}

				{hasMeta && (
					<div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
						{card.priority && <PriorityBadge priority={card.priority} />}
						{card.labels.length > 0 && (
							<ul aria-hidden className="contents">
								{card.labels.slice(0, MAX_LABELS).map((label) => (
									<li key={label.id} className={cn(PILL, "max-w-full min-w-0")}>
										<span
											className="size-1.5 shrink-0 rounded-full"
											style={{ backgroundColor: label.color }}
										/>
										<span className="truncate">{label.name}</span>
									</li>
								))}
								{card.labels.length > MAX_LABELS && (
									<li className={cn(PILL, "font-figures")}>+{card.labels.length - MAX_LABELS}</li>
								)}
							</ul>
						)}
						{card.dueDate && (
							<DueDateChip
								dueDate={card.dueDate}
								dueTime={card.dueTime}
								today={today}
								className={PILL}
							/>
						)}
						{later && (
							<span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
								<HugeiconsIcon icon={Moon02Icon} className="h-3.5 w-3.5" />
								from {formatShortDate(later, today)}
							</span>
						)}
						{stuck && (
							<span
								aria-hidden
								title={`In this column for ${stuck} days`}
								className="inline-flex items-center gap-1 text-xs text-muted-foreground tabular-nums"
							>
								<HugeiconsIcon icon={HourglassIcon} className="h-3.5 w-3.5" />
								{stuck}d
							</span>
						)}
						{card.repeatUnit && (
							<HugeiconsIcon
								aria-hidden
								icon={RepeatIcon}
								className="h-3.5 w-3.5 text-muted-foreground"
							/>
						)}
						{total > 0 && (
							<span
								className={cn(
									"inline-flex items-center gap-1 text-xs tabular-nums",
									done === total ? "text-foreground" : "text-muted-foreground",
								)}
							>
								<HugeiconsIcon icon={CheckListIcon} className="h-3.5 w-3.5" />
								{done}/{total}
								<span className="sr-only"> checklist items done</span>
								<span
									aria-hidden
									className="relative ml-0.5 h-1 w-8 overflow-hidden rounded-full bg-surface-2"
								>
									<span
										className={cn(BAR_FILL, "absolute inset-0 rounded-full bg-primary/80")}
										style={barClip(done / total)}
									/>
								</span>
							</span>
						)}
						{card.hasDescription && (
							<HugeiconsIcon
								icon={Note01Icon}
								aria-label="Has a description"
								className="h-3.5 w-3.5 text-muted-foreground"
							/>
						)}
					</div>
				)}
			</div>
		);
	},
	(a, b) =>
		a.inProgress === b.inProgress &&
		a.group === b.group &&
		a.waitingOn === b.waitingOn &&
		sameCard(a, b),
);

function sameCardProps(a: Props, b: Props) {
	return (
		a.onOpen === b.onOpen &&
		a.onSelect === b.onSelect &&
		a.selected === b.selected &&
		a.inProgress === b.inProgress &&
		a.group === b.group &&
		a.waitingOn === b.waitingOn &&
		sameCard(a, b)
	);
}

// Field-wise: a server re-render sends new objects for unchanged cards.
function sameCard(
	{ card: a, today: ta }: { card: CardData; today: string },
	{ card: b, today: tb }: { card: CardData; today: string },
) {
	if (a === b && ta === tb) return true;
	return (
		ta === tb &&
		a.id === b.id &&
		a.columnId === b.columnId &&
		a.groupId === b.groupId &&
		a.title === b.title &&
		a.hasDescription === b.hasDescription &&
		a.priority === b.priority &&
		a.assignee === b.assignee &&
		a.dueDate === b.dueDate &&
		a.dueTime === b.dueTime &&
		a.startOn === b.startOn &&
		a.repeatUnit === b.repeatUnit &&
		a.movedAt === b.movedAt &&
		a.position === b.position &&
		a.labels.length === b.labels.length &&
		a.labels.every(
			(l, i) =>
				l.id === b.labels[i]?.id && l.name === b.labels[i]?.name && l.color === b.labels[i]?.color,
		) &&
		a.checklistItems.length === b.checklistItems.length &&
		a.checklistItems.every((c, i) => c.isCompleted === b.checklistItems[i]?.isCompleted)
	);
}
