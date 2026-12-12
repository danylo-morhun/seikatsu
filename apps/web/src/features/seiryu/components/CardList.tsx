"use client";

import { CheckListIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { cn } from "@seikatsu/ui";
import { memo } from "react";
import { EmptyNote } from "@/components/Section";
import { AssigneeAvatar } from "@/features/seiryu/components/AssigneeAvatar";
import { DueDateChip } from "@/features/seiryu/components/DueDateChip";
import { PriorityBadge } from "@/features/seiryu/components/PriorityBadge";
import type { CardData, ColumnData } from "@/features/seiryu/lib/types";

const PILL =
	"inline-flex h-5 shrink-0 items-center gap-1 rounded-button border border-(--head-rule) px-1.5 text-[11px] leading-none text-muted-foreground";

interface Props {
	columns: ColumnData[];
	cardsByColumn: Map<string, CardData[]>;
	groupNames: Map<string, string>;
	today: string;
	onOpen: (cardId: string) => void;
}

/** The board as one list: a heading per column, a dense row per card. Opens a card on click. */
export function CardList({ columns, cardsByColumn, groupNames, today, onOpen }: Props) {
	return (
		<div className="min-h-0 flex-1 overflow-y-auto px-4 pb-28 [scrollbar-width:thin] sm:px-8 md:pb-8">
			{columns.map((column) => {
				const cards = cardsByColumn.get(column.id) ?? [];
				return (
					<section key={column.id} aria-labelledby={`list-${column.id}`} className="mb-4">
						<h2
							id={`list-${column.id}`}
							className="flex items-center gap-2 border-b border-(--head-rule) px-(--head-inset) py-2 text-xs font-medium text-muted-foreground"
						>
							<span
								aria-hidden
								className={cn(
									"size-2.5 shrink-0 rounded-full border-[1.5px]",
									column.isDone ? "border-primary bg-primary" : "border-current",
								)}
								style={column.color ? { borderColor: column.color } : undefined}
							/>
							<span className="text-foreground">{column.name}</span>
							<span className="font-figures tabular-nums">{cards.length}</span>
						</h2>
						{cards.length === 0 ? (
							<EmptyNote>No cards</EmptyNote>
						) : (
							<ul>
								{cards.map((card) => (
									<ListRow
										key={card.id}
										card={card}
										today={today}
										done={column.isDone}
										group={card.groupId ? groupNames.get(card.groupId) : undefined}
										onOpen={onOpen}
									/>
								))}
							</ul>
						)}
					</section>
				);
			})}
		</div>
	);
}

const ListRow = memo(function ListRow({
	card,
	today,
	done,
	group,
	onOpen,
}: {
	card: CardData;
	today: string;
	done: boolean;
	group?: string;
	onOpen: (cardId: string) => void;
}) {
	const total = card.checklistItems.length;
	const ticked = card.checklistItems.filter((i) => i.isCompleted).length;
	return (
		<li data-card-id={card.id}>
			<button
				type="button"
				onClick={() => onOpen(card.id)}
				className="flex min-h-10 w-full items-center gap-3 rounded-md px-(--head-inset) text-left text-sm outline-none transition-colors duration-150 hover:bg-surface focus-visible:ring-2 focus-visible:ring-ring"
			>
				<span className="flex w-4 shrink-0 justify-center">
					{card.priority && <PriorityBadge priority={card.priority} />}
				</span>
				<span
					className={cn("min-w-0 flex-1 truncate", done && "text-muted-foreground line-through")}
				>
					{card.title}
				</span>
				<span className="flex shrink-0 items-center gap-1.5 max-sm:hidden">
					{card.labels.slice(0, 2).map((label) => (
						<span key={label.id} className={PILL}>
							<span
								aria-hidden
								className="size-1.5 rounded-full"
								style={{ backgroundColor: label.color }}
							/>
							{label.name}
						</span>
					))}
					{total > 0 && (
						<span className={cn(PILL, "tabular-nums")}>
							<HugeiconsIcon icon={CheckListIcon} className="size-3" />
							{ticked}/{total}
						</span>
					)}
				</span>
				{group && (
					<span className="w-24 shrink-0 truncate text-right text-xs text-muted-foreground max-md:hidden">
						{group}
					</span>
				)}
				{card.dueDate && (
					<DueDateChip
						dueDate={card.dueDate}
						dueTime={card.dueTime}
						today={today}
						className="shrink-0"
					/>
				)}
				<AssigneeAvatar assignee={card.assignee} size="xs" />
			</button>
		</li>
	);
});
