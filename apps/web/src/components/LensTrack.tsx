"use client";

import { cn } from "@seikatsu/ui";
import { GlassLens } from "@seikatsu/ui/liquid-glass/glass-lens";
import type { ComponentProps } from "react";

/**
 * A row of tabs whose selection is the Liquid Glass kit's lens (GlassLens): on a change it
 * leaves the old tab as clear glass that bends the labels it passes, then settles as the flat
 * mark (`LensMark`) in the new one. The tabs are the caller's own links or buttons, each with
 * `lensTab(selected)`; the selected one holds a `LensMark`. Liquid Glass look only.
 */
export function LensTrack({
	value,
	className,
	children,
	...rest
}: ComponentProps<"div"> & { value: string | number | null }) {
	return (
		<div
			data-glass-host=""
			role="tablist"
			aria-orientation="horizontal"
			className={cn("relative isolate", className)}
			{...rest}
		>
			<GlassLens value={value} />
			{children}
		</div>
	);
}

/**
 * The flat mark of the selected tab; its colour and corners are the lens's. Opaque: the lens takes
 * the colour without its alpha, so a see-through mark would land as a white lens. White on a light
 * page, a warm grey on a dark one (the kit's GlassTabs: white / neutral-700, warmed to the theme).
 */
export function LensMark({ className }: { className?: string }) {
	return (
		<span
			aria-hidden
			data-glass-highlight=""
			className={cn(
				"pointer-events-none absolute inset-0 rounded-[inherit] bg-white [[data-glass-moving]_&]:opacity-0 dark:bg-[#3b3633]",
				className,
			)}
		/>
	);
}

/**
 * A tab's role and colour: ink when selected, muted otherwise; while the lens travels the
 * selected label reads muted too, so it shows through the clear glass as the others do.
 */
export function lensTab(selected: boolean) {
	return {
		role: "tab",
		"aria-selected": selected,
		className: cn(
			"relative [[data-glass-moving]_&]:transition-none",
			selected
				? "text-foreground [[data-glass-traveling]_&]:text-muted-foreground"
				: "text-muted-foreground hover:text-foreground",
		),
	} as const;
}

/** Wraps a tab's label above the lens. */
export function LensLabel({ className, ...props }: ComponentProps<"span">) {
	return <span className={cn("relative z-20", className)} {...props} />;
}
