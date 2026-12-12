import { cn } from "@seikatsu/ui";

/**
 * Every screen's body: it fills the window between the dock and the right edge, with the same
 * padding on both sides, so moving between apps never shifts the content. It starts where the
 * header's app name starts and ends where the header's last button ends.
 */
export const PAGE_PAD = "px-4 pt-6 pb-28 sm:px-8 md:pt-8 md:pb-10";

export function Page({ className, children }: { className?: string; children: React.ReactNode }) {
	return <div className={cn("w-full", PAGE_PAD, className)}>{children}</div>;
}
