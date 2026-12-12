"use client";

// Filters as Linear does them, in the app's one menu: F opens a menu of fields with a search
// field on top. Hovering a field opens its values beside it; typing finds values across every
// field at once ("urg", "bug", "до пятницы"). Applied filters read as phrases — Priority · is not · Low — and
// each part of a phrase changes in place.

import { Cancel01Icon, FilterHorizontalIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import {
	Button,
	Calendar,
	cn,
	DropdownMenu,
	DropdownMenuCheckboxItem,
	DropdownMenuContent,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuSub,
	DropdownMenuSubContent,
	DropdownMenuSubTrigger,
	DropdownMenuTrigger,
} from "@seikatsu/ui";
import { format } from "date-fns";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { formatShortDate, parseLocal } from "@/features/kuroji/lib/dates";
import { AssigneeAvatar } from "@/features/seiryu/components/AssigneeAvatar";
import { PriorityBadge } from "@/features/seiryu/components/PriorityBadge";
import { PRIORITIES, PRIORITY_CONFIG } from "@/features/seiryu/lib/constants";
import { parseDueText } from "@/features/seiryu/lib/due-text";
import {
	DUE_FILTERS,
	type DueFilter,
	dueRange,
	type Filters,
	filterCount,
	type LabelOp,
	NO_FILTERS,
	NONE,
	presetDays,
	toDueRange,
} from "@/features/seiryu/lib/filters";
import type { LabelData } from "@/features/seiryu/lib/types";

// "Later" (cards hidden until a start day) isn't here: its own button above the board shows them.
export type FilterField = "priority" | "label" | "due" | "group" | "assignee";

const FIELD_NAMES: Record<FilterField, string> = {
	priority: "Priority",
	label: "Labels",
	due: "Due date",
	group: "Group",
	assignee: "Assignee",
};

/** Fields that take several values: picking one keeps the box open for the next. */
const MULTI = new Set<FilterField>(["priority", "label"]);

interface Choices {
	labels: LabelData[];
	groups: { id: string; name: string }[];
	/** The user's day, for due dates. */
	today: string;
}

type Option = {
	field: FilterField;
	value: string;
	label: string;
	icon?: ReactNode;
	/** Quiet text at the row's end: the days a named span covers. */
	detail?: string;
};

/** "Dec 15 – Dec 20", "by Dec 20", "from Dec 15", "Overdue": what a due filter says. */
export function describeDue(due: Filters["due"], today: string): string {
	const preset = DUE_FILTERS.find((d) => d.value === due);
	if (preset) return preset.label.replace(/^Due /, "");
	const range = dueRange(due);
	if (!range) return "";
	const [from, to] = range;
	const short = (day: string) => formatShortDate(day, today);
	if (from && to) return from === to ? short(from) : `${short(from)} – ${short(to)}`;
	return from ? `from ${short(from)}` : `by ${short(to ?? "")}`;
}

const dot = (color: string) => (
	<span aria-hidden className="size-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />
);

/** "Dec 7 – 13", "Dec 30 – Jan 5", "Dec 13": a span short enough for a row's end. */
function spanText(days: [string, string] | null, today: string) {
	if (!days) return undefined;
	const [from, to] = days;
	if (from === to) return formatShortDate(from, today);
	const sameMonth = from.slice(0, 7) === to.slice(0, 7);
	return `${formatShortDate(from, today)} – ${sameMonth ? Number(to.slice(8)) : formatShortDate(to, today)}`;
}

function optionsOf(field: FilterField, { labels, groups, today }: Choices): Option[] {
	switch (field) {
		case "priority":
			return [
				...[...PRIORITIES].reverse().map((p) => ({
					field,
					value: p,
					label: PRIORITY_CONFIG[p].label,
					icon: <PriorityBadge priority={p} />,
				})),
				{ field, value: NONE, label: "No priority" },
			];
		case "label":
			return [
				...labels.map((l) => ({ field, value: l.id, label: l.name, icon: dot(l.color) })),
				{ field, value: NONE, label: "No labels" },
			];
		case "due":
			return DUE_FILTERS.map((d) => ({
				field,
				value: d.value,
				label: d.label,
				detail: spanText(presetDays(d.value, today), today),
			}));
		case "group":
			return [
				...groups.map((g) => ({ field, value: g.id, label: g.name })),
				{ field, value: "none", label: "No group" },
			];
		case "assignee":
			return [
				{ field, value: "me", label: "Mine", icon: <AssigneeAvatar assignee="me" size="xs" /> },
				{
					field,
					value: "claude",
					label: "Claude's",
					icon: <AssigneeAvatar assignee="claude" size="xs" />,
				},
			];
	}
}

function isActive(filters: Filters, { field, value }: Option) {
	switch (field) {
		case "priority":
			return filters.priorities.includes(value);
		case "label":
			return filters.labelIds.includes(value);
		case "due":
			return filters.due === value;
		case "group":
			return filters.group === value;
		case "assignee":
			return filters.assignee === value;
	}
}

const toggled = (list: string[], value: string) =>
	list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

/** The filters with an option picked (or un-picked when it was on). */
function pick(filters: Filters, option: Option): Filters {
	const on = isActive(filters, option);
	switch (option.field) {
		case "priority":
			return { ...filters, priorities: toggled(filters.priorities, option.value) };
		case "label":
			return { ...filters, labelIds: toggled(filters.labelIds, option.value) };
		case "due":
			return { ...filters, due: on ? "" : (option.value as Filters["due"]) };
		case "group":
			return { ...filters, group: on ? "" : option.value };
		case "assignee":
			return { ...filters, assignee: on ? "" : (option.value as Filters["assignee"]) };
	}
}

/** What a field is set to now, shown beside it in the list of fields. */
function summaryOf(field: FilterField, filters: Filters, choices: Choices) {
	const names = (values: string[]) =>
		optionsOf(field, choices)
			.filter((o) => values.includes(o.value))
			.map((o) => o.label)
			.join(", ");
	switch (field) {
		case "priority":
			return names(filters.priorities);
		case "label":
			return names(filters.labelIds);
		case "due":
			return describeDue(filters.due, choices.today);
		case "group":
			return names([filters.group]);
		case "assignee":
			return names([filters.assignee ?? ""]);
	}
}

const matches = (text: string, query: string) =>
	query
		.toLowerCase()
		.split(/\s+/)
		.every((word) => text.toLowerCase().includes(word));

/** Where a menu's search field sits: the menu it belongs to finds it here. */
const SEARCH = "data-menu-search";

/**
 * Keys typed on a menu's rows go to its search field: Radix would read them as typeahead.
 * Capture runs before Radix sees the key, and the key's text lands in the field it now has.
 */
function typeToSearch(e: React.KeyboardEvent<HTMLElement>) {
	if (e.key.length !== 1 || e.metaKey || e.ctrlKey || e.altKey) return;
	if (e.target instanceof HTMLInputElement) return;
	const field = e.currentTarget.querySelector<HTMLInputElement>(`[${SEARCH}]`);
	if (!field) return;
	e.stopPropagation();
	field.focus();
}

/** A menu's search field: arrows go down into the rows, Escape closes, other keys stay here. */
function SearchField({
	value,
	onChange,
	placeholder,
	label,
	focusOnOpen = false,
}: {
	value: string;
	onChange: (value: string) => void;
	placeholder: string;
	label: string;
	focusOnOpen?: boolean;
}) {
	const ref = useRef<HTMLInputElement>(null);
	useEffect(() => {
		if (!focusOnOpen) return;
		const frame = requestAnimationFrame(() => ref.current?.focus());
		return () => cancelAnimationFrame(frame);
	}, [focusOnOpen]);

	return (
		<div className="px-0.5 pt-0.5 pb-1">
			<input
				ref={ref}
				{...{ [SEARCH]: "" }}
				aria-label={label}
				value={value}
				placeholder={placeholder}
				onChange={(e) => onChange(e.target.value)}
				onKeyDown={(e) => {
					if (e.key === "ArrowDown") {
						e.preventDefault();
						e.currentTarget
							.closest('[role="menu"]')
							?.querySelector<HTMLElement>('[role^="menuitem"]')
							?.focus();
					} else if (e.key !== "Escape" && e.key !== "Tab") {
						e.stopPropagation();
					}
				}}
				className="h-8 w-full rounded-field bg-foreground/[0.06] px-2 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
			/>
		</div>
	);
}

interface ItemsProps {
	filters: Filters;
	onChange: (filters: Filters) => void;
	choices: Choices;
	/** Closes the whole menu (a single-value pick is done). */
	onDone: () => void;
}

/** One value as a menu row: a checkmark when it's on; several can be on for priority and labels. */
function OptionItem({
	option,
	hint,
	filters,
	onChange,
}: Omit<ItemsProps, "choices" | "onDone"> & { option: Option; hint?: string }) {
	return (
		<DropdownMenuCheckboxItem
			checked={isActive(filters, option)}
			onSelect={(e) => {
				if (MULTI.has(option.field)) e.preventDefault();
			}}
			onCheckedChange={() => onChange(pick(filters, option))}
		>
			{option.icon}
			{hint && <span className="shrink-0 text-xs text-muted-foreground">{hint}</span>}
			<span className="min-w-0 flex-1 truncate">{option.label}</span>
			{option.detail && (
				<span className="shrink-0 pl-3 text-xs text-muted-foreground">{option.detail}</span>
			)}
		</DropdownMenuCheckboxItem>
	);
}

/** A field's values; a search field on top once there are more than a handful. */
function FieldItems({ field, filters, onChange, choices }: ItemsProps & { field: FilterField }) {
	const [query, setQuery] = useState("");
	const all = optionsOf(field, choices);
	const shown = all.filter((o) => !query.trim() || matches(o.label, query.trim()));
	return (
		<>
			{all.length > 7 && (
				<SearchField
					value={query}
					onChange={setQuery}
					placeholder={`${FIELD_NAMES[field]}…`}
					label={`Find ${FIELD_NAMES[field].toLowerCase()}`}
				/>
			)}
			{shown.length === 0 && (
				<p className="px-2 py-1.5 text-sm text-muted-foreground">Nothing found</p>
			)}
			{shown.map((option) => (
				<OptionItem key={option.value} option={option} filters={filters} onChange={onChange} />
			))}
		</>
	);
}

/**
 * Due dates: typed words or a named span on the left, a calendar on the right. Two clicks on
 * the calendar pick a range: the first day, then the last (the same day twice = that day).
 */
function DueItems({ filters, onChange, choices, onDone }: ItemsProps) {
	const [query, setQuery] = useState("");
	const [first, setFirst] = useState<string | null>(null);
	const typed = parseDueText(query, choices.today);
	const presets = optionsOf("due", choices).filter(
		(o) => !query.trim() || matches(o.label, query.trim()),
	);
	// A named span ("This week") shows its days on the calendar too.
	const range: [string | null, string | null] | null =
		dueRange(filters.due) ??
		(DUE_FILTERS.some((d) => d.value === filters.due)
			? presetDays(filters.due as DueFilter, choices.today)
			: null);
	const from = first ?? range?.[0] ?? undefined;
	const to = first ? undefined : (range?.[1] ?? undefined);

	return (
		<div className="flex items-start">
			<div className="w-56 shrink-0">
				<SearchField
					value={query}
					onChange={setQuery}
					placeholder="friday, before jan 5…"
					label="Due date in words"
				/>
				{typed && !DUE_FILTERS.some((d) => d.value === typed) && (
					<OptionItem
						option={{ field: "due", value: typed, label: describeDue(typed, choices.today) }}
						filters={filters}
						onChange={onChange}
					/>
				)}
				{presets.map((option) => (
					<OptionItem key={option.value} option={option} filters={filters} onChange={onChange} />
				))}
				{!typed && presets.length === 0 && (
					<p className="px-2 py-1.5 text-sm text-muted-foreground">Try “next week”, “15–20 dec”</p>
				)}
			</div>
			{/* Keys stay in the calendar (Escape still closes the menu), so arrows don't leave it. */}
			<div
				role="none"
				className="ml-1.5 border-l border-border/60 pl-1.5"
				onKeyDown={(e) => e.key !== "Escape" && e.stopPropagation()}
			>
				<p className="px-2 pt-1 text-xs text-muted-foreground">
					{first ? "Now the last day" : "Pick the first day"}
				</p>
				<Calendar
					mode="range"
					weekStartsOn={1}
					selected={{
						from: from ? parseLocal(from) : undefined,
						to: to ? parseLocal(to) : undefined,
					}}
					defaultMonth={parseLocal(range?.[0] ?? range?.[1] ?? choices.today)}
					onSelect={() => {}}
					onDayClick={(day) => {
						const value = format(day, "yyyy-MM-dd");
						if (!first) return setFirst(value);
						setFirst(null);
						onChange({ ...filters, due: toDueRange(first, value) });
						onDone();
					}}
				/>
			</div>
		</div>
	);
}

/** A field's own menu: its values, or the due date's words, spans and calendar. */
function FieldMenu(props: ItemsProps & { field: FilterField }) {
	return props.field === "due" ? <DueItems {...props} /> : <FieldItems {...props} />;
}

const FIELDS: FilterField[] = ["priority", "label", "due", "group", "assignee"];

interface MenuProps extends Choices {
	filters: Filters;
	onChange: (filters: Filters) => void;
	open: boolean;
	onOpenChange: (open: boolean) => void;
}

/**
 * The "Filter" button (F). Its menu lists the fields; hovering one opens its values beside it.
 * Typing searches values across every field at once ("urg", "bug", "до пятницы").
 */
export function FilterMenu({ filters, onChange, open, onOpenChange, ...choices }: MenuProps) {
	// Group and who have their own controls beside the menu; they don't add to its count.
	const count = filterCount({ ...filters, group: "", assignee: "" });
	const [query, setQuery] = useState("");
	useEffect(() => {
		if (!open) setQuery("");
	}, [open]);
	const q = query.trim();
	const typedDue = q ? parseDueText(q, choices.today) : null;
	const done = () => onOpenChange(false);
	const items: ItemsProps = { filters, onChange, choices, onDone: done };

	return (
		<DropdownMenu open={open} onOpenChange={onOpenChange}>
			<DropdownMenuTrigger asChild>
				<Button variant="outline" className="gap-1.5 md:h-8 md:px-3" aria-keyshortcuts="F">
					<HugeiconsIcon icon={FilterHorizontalIcon} className="h-4 w-4" />
					Filter
					{count > 0 && (
						<span className="font-figures text-xs tabular-nums text-muted-foreground">{count}</span>
					)}
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="start" className="w-64" onKeyDownCapture={typeToSearch}>
				<SearchField
					value={query}
					onChange={setQuery}
					placeholder="Filter…"
					label="Filter"
					focusOnOpen
				/>
				{!q &&
					FIELDS.map((field) => (
						<DropdownMenuSub key={field}>
							<DropdownMenuSubTrigger>
								<span className="shrink-0">{FIELD_NAMES[field]}</span>
								<span className="min-w-0 flex-1 truncate text-right text-xs text-muted-foreground">
									{summaryOf(field, filters, choices)}
								</span>
							</DropdownMenuSubTrigger>
							<DropdownMenuSubContent
								sideOffset={6}
								className={field === "due" ? "w-auto" : "w-56"}
								onKeyDownCapture={typeToSearch}
							>
								<FieldMenu field={field} {...items} />
							</DropdownMenuSubContent>
						</DropdownMenuSub>
					))}
				{q && (
					<>
						{typedDue && (
							<OptionItem
								hint="Due"
								option={{
									field: "due",
									value: typedDue,
									label: describeDue(typedDue, choices.today),
								}}
								filters={filters}
								onChange={onChange}
							/>
						)}
						{FIELDS.flatMap((field) =>
							optionsOf(field, choices)
								.filter((o) => matches(`${o.label} ${FIELD_NAMES[field]}`, q))
								.filter((o) => !(field === "due" && o.value === typedDue))
								.map((option) => (
									<OptionItem
										key={`${field}-${option.value}`}
										hint={FIELD_NAMES[field]}
										option={option}
										filters={filters}
										onChange={onChange}
									/>
								)),
						)}
					</>
				)}
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

const LABEL_OPS: { value: LabelOp; one: string; many: string }[] = [
	{ value: "any", one: "is", many: "is any of" },
	{ value: "all", one: "is", many: "is all of" },
	{ value: "none", one: "is not", many: "is none of" },
];

/** One part of a phrase that opens something: an operator or the values. */
const PART =
	"inline-flex h-7 cursor-pointer max-w-56 items-center px-2 text-xs outline-none transition-colors hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring";

/** The values part of a phrase: opens that field's menu right there. */
function ValuePart({
	field,
	label,
	...items
}: Omit<ItemsProps, "onDone"> & { field: FilterField; label: string }) {
	const [open, setOpen] = useState(false);
	return (
		<DropdownMenu open={open} onOpenChange={setOpen}>
			<DropdownMenuTrigger asChild>
				<button
					type="button"
					aria-label={`${FIELD_NAMES[field]}: ${label}. Change`}
					className={PART}
				>
					<span className="truncate">{label}</span>
				</button>
			</DropdownMenuTrigger>
			<DropdownMenuContent
				align="start"
				className={field === "due" ? "w-auto" : "w-56"}
				onKeyDownCapture={typeToSearch}
			>
				<FieldMenu field={field} {...items} onDone={() => setOpen(false)} />
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

/** An operator part: a small menu of what the phrase can say. */
function OpPart<T extends string>({
	value,
	options,
	onChange,
	label,
}: {
	value: T;
	options: { value: T; label: string }[];
	onChange: (value: T) => void;
	label: string;
}) {
	const current = options.find((o) => o.value === value)?.label ?? options[0]?.label;
	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<button
					type="button"
					aria-label={`${label}: ${current}. Change`}
					className={cn(PART, "text-muted-foreground")}
				>
					{current}
				</button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="start" className="w-36">
				<DropdownMenuRadioGroup value={value} onValueChange={(v) => onChange(v as T)}>
					{options.map((o) => (
						<DropdownMenuRadioItem key={o.value} value={o.value}>
							{o.label}
						</DropdownMenuRadioItem>
					))}
				</DropdownMenuRadioGroup>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

/** The applied filters as phrases: field · operator · values, each part changes in place. */
export function FilterChips({
	filters,
	onChange,
	...choices
}: Choices & { filters: Filters; onChange: (filters: Filters) => void }) {
	const names = (field: FilterField, values: string[]) =>
		optionsOf(field, choices)
			.filter((o) => values.includes(o.value))
			.map((o) => o.label)
			.join(", ");

	const chips: {
		field: FilterField;
		op?: ReactNode;
		label: string;
		remove: () => void;
	}[] = [];

	if (filters.priorities.length > 0) {
		chips.push({
			field: "priority",
			op: (
				<OpPart
					label="Priority"
					value={filters.priorityOp ?? "is"}
					options={[
						{ value: "is", label: filters.priorities.length > 1 ? "is any of" : "is" },
						{ value: "not", label: filters.priorities.length > 1 ? "is none of" : "is not" },
					]}
					onChange={(priorityOp) => onChange({ ...filters, priorityOp })}
				/>
			),
			label: names("priority", filters.priorities) || filters.priorities.join(", "),
			remove: () => onChange({ ...filters, priorities: [], priorityOp: "is" }),
		});
	}
	if (filters.labelIds.length > 0) {
		const many = filters.labelIds.length > 1;
		chips.push({
			field: "label",
			op: (
				<OpPart
					label="Labels"
					value={filters.labelOp ?? "any"}
					options={LABEL_OPS.filter((o) => many || o.value !== "all").map((o) => ({
						value: o.value,
						label: many ? o.many : o.one,
					}))}
					onChange={(labelOp) => onChange({ ...filters, labelOp })}
				/>
			),
			label: names("label", filters.labelIds) || "Removed label",
			remove: () => onChange({ ...filters, labelIds: [], labelOp: "any" }),
		});
	}
	if (filters.due) {
		// "by Dec 20" and "from Dec 15" say their own verb; the rest read "is …".
		const open = dueRange(filters.due)?.some((end) => end === null);
		chips.push({
			field: "due",
			op: open ? <span className="w-1" /> : <span className="px-2 text-muted-foreground">is</span>,
			label: describeDue(filters.due, choices.today),
			remove: () => onChange({ ...filters, due: "" }),
		});
	}
	if (chips.length === 0) return null;

	return (
		<ul className="flex flex-wrap items-center gap-1.5" aria-label="Applied filters">
			{chips.map((chip) => (
				<li
					key={chip.field}
					className="animate-swap inline-flex h-7 items-center overflow-hidden rounded-button bg-surface text-xs"
				>
					<span className="pr-0.5 pl-2.5 text-muted-foreground">{FIELD_NAMES[chip.field]}</span>
					{chip.op}
					<ValuePart
						field={chip.field}
						label={chip.label}
						filters={filters}
						onChange={onChange}
						choices={choices}
					/>
					<button
						type="button"
						onClick={chip.remove}
						aria-label={`Remove filter ${FIELD_NAMES[chip.field]}`}
						className="flex h-7 w-7 cursor-pointer items-center justify-center text-muted-foreground outline-none transition-colors hover:bg-surface-2 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
					>
						<HugeiconsIcon icon={Cancel01Icon} className="h-3 w-3" />
					</button>
				</li>
			))}
			{chips.length > 1 && (
				<li>
					<button
						type="button"
						onClick={() =>
							onChange({
								...NO_FILTERS,
								group: filters.group,
								assignee: filters.assignee,
								later: filters.later,
							})
						}
						className="h-7 cursor-pointer rounded-md px-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
					>
						Clear all
					</button>
				</li>
			)}
		</ul>
	);
}
