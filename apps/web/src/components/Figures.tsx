import { cn } from "@seikatsu/ui";
import { Children, type CSSProperties } from "react";
import { AnimatedNumber } from "@/components/AnimatedNumber";

/** Desktop columns by how many figures there are: the lead a little wider than the rest. */
const COLUMNS: Record<number, string> = {
	2: "md:grid-cols-[1.4fr_1fr]",
	3: "md:grid-cols-[1.4fr_1fr_1fr]",
	4: "md:grid-cols-[1.4fr_1fr_1fr_1fr]",
};

/**
 * A screen's figures at a glance (see `figure-row`): tiles in Liquid Glass, ruled apart in
 * Classic. On a phone the lead takes the whole first line and the rest go two by two; one left
 * over takes a line of its own, so no tile sits beside a hole.
 */
export function Figures({
	label = "Summary",
	className,
	children,
}: {
	label?: string;
	className?: string;
	children: React.ReactNode;
}) {
	const count = Children.toArray(children).filter(Boolean).length;
	return (
		<section
			aria-label={label}
			className={cn(
				"figure-row max-md:[&>:last-child:nth-child(even)]:col-span-2",
				COLUMNS[count],
				className,
			)}
		>
			{children}
		</section>
	);
}

export type FigureProps = Parameters<typeof Figure>[0];

/** One figure: a label, the figure, an optional note. The lead is larger and spans a phone's row. */
export function Figure({
	label,
	value,
	unit,
	note,
	tone,
	of,
	decimals = 0,
	lead = false,
	index,
	className,
}: {
	label: React.ReactNode;
	/** A number counts up; text (already formatted) or a node shows as it is; null is a dash. */
	value: React.ReactNode | null;
	/** Muted, after the value ("km", "days", "★"). */
	unit?: React.ReactNode;
	note?: React.ReactNode;
	tone?: "positive" | "negative";
	/** "3 / 7": the whole a number is out of. */
	of?: number;
	decimals?: number;
	lead?: boolean;
	/** Position in the row: figures arrive one after another. */
	index: number;
	className?: string;
}) {
	return (
		<div
			className={cn("min-w-0 animate-rise", lead && "max-md:col-span-2", className)}
			style={{ "--i": index } as CSSProperties}
		>
			<p className="truncate text-xs text-muted-foreground">{label}</p>
			<p
				data-total={lead ? "lead" : undefined}
				className={cn(
					"mt-1 truncate font-figures font-semibold tracking-tight",
					lead ? "text-3xl md:text-4xl" : "text-2xl md:text-[1.75rem]",
					tone === "positive" && "text-positive",
					tone === "negative" && "text-negative",
				)}
			>
				{value == null ? (
					"—"
				) : typeof value === "number" ? (
					<AnimatedNumber value={value} decimals={decimals} />
				) : (
					value
				)}
				{value != null && of != null && <span className="text-muted-foreground"> / {of}</span>}
				{value != null && unit && (
					<span className="ml-1 text-base font-medium text-muted-foreground">{unit}</span>
				)}
			</p>
			{note && <div className="mt-1 truncate text-xs text-muted-foreground">{note}</div>}
		</div>
	);
}
