import { cn } from "@seikatsu/ui";

/**
 * A section's head, the same in every app: its name, an optional muted note beside it, and at
 * right an action and how many there are. Liquid Glass sets it just inside the group below;
 * Classic rules it off from the rows (tokens `--head-inset`, `--head-rule`).
 */
export function SectionHead({
	id,
	title,
	note,
	count,
	action,
	tone,
	className,
}: {
	/** For the section's `aria-labelledby`. */
	id?: string;
	title: React.ReactNode;
	note?: React.ReactNode;
	count?: number | string;
	action?: React.ReactNode;
	/** Overdue sections say so in the deficit colour. */
	tone?: "negative";
	className?: string;
}) {
	return (
		<div
			className={cn(
				"flex min-h-8 items-center justify-between gap-3 border-b border-(--head-rule) px-(--head-inset) pb-1",
				className,
			)}
		>
			<h2
				id={id}
				className={cn(
					"flex min-w-0 items-baseline gap-2 text-sm font-medium",
					tone === "negative" && "text-negative",
				)}
			>
				<span className="shrink-0">{title}</span>
				{note && <span className="truncate font-normal text-muted-foreground">{note}</span>}
			</h2>
			{(action || count != null) && (
				<div className="flex shrink-0 items-center gap-3 text-xs text-muted-foreground">
					{action}
					{count != null && <span className="font-figures">{count}</span>}
				</div>
			)}
		</div>
	);
}

/** What a section says when it has nothing: one muted line, inset like the head. */
export function EmptyNote({
	children,
	className,
}: {
	children: React.ReactNode;
	className?: string;
}) {
	return (
		<p className={cn("px-(--head-inset) py-4 text-sm text-muted-foreground", className)}>
			{children}
		</p>
	);
}
