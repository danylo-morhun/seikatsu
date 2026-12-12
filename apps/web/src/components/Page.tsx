import { cn } from "@seikatsu/ui";

/**
 * Every screen's body: the same edge, padding and room for the phone's bottom bar, so moving
 * between apps never shifts the content sideways. It starts where the header's app name starts.
 *
 * - `wide`: tables, grids, boards, calendars, two-column analysis.
 * - `reading`: one column of lists, a detail page, forms. Rows stay close enough to read across.
 */
export const PAGE_WIDTH = {
	wide: "max-w-[104rem]",
	reading: "max-w-[68rem]",
} as const;

export type PageWidth = keyof typeof PAGE_WIDTH;

/** Padding of a page body; also for a scrolling pane that is the page (Seiryu's lists). */
export const PAGE_PAD = "px-4 pt-6 pb-28 sm:px-8 md:pt-8 md:pb-10";

export function Page({
	width = "wide",
	className,
	children,
}: {
	width?: PageWidth;
	className?: string;
	children: React.ReactNode;
}) {
	return <div className={cn("w-full", PAGE_WIDTH[width], PAGE_PAD, className)}>{children}</div>;
}
