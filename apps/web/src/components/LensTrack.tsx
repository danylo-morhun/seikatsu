"use client";

import { cn, useLook } from "@seikatsu/ui";
import { GlassLens } from "@seikatsu/ui/liquid-glass/glass-lens";
import type { ComponentProps } from "react";

/**
 * A row of navigation links whose selection is the Liquid Glass kit's lens (GlassLens): on a
 * change it leaves the old link as clear glass that bends the labels it passes, then settles as
 * the flat mark in the new one. It stays a `nav` of links (screen readers and keys see links,
 * `aria-current` on the current one); each link holds a `LensSlot`, which is all the lens reads.
 * Liquid Glass look only.
 */
export function LensTrack({
	value,
	as = "nav",
	className,
	children,
	...rest
}: ComponentProps<"nav"> & {
	value: string | number | null;
	/** `div` when an outer `nav` already names the links (a bar with a button beside them). */
	as?: "nav" | "div";
}) {
	// Both are plain HTMLElements with the same props; typed as nav so one ref type fits either.
	const Tag = as as "nav";
	return (
		<Tag
			data-glass-host=""
			data-orientation="horizontal"
			className={cn("relative isolate", className)}
			{...rest}
		>
			{/* Without the kit (no GPU), the selected link keeps its mark and nothing travels. */}
			{useLook() === "glass" && <GlassLens value={value} />}
			{children}
		</Tag>
	);
}

/**
 * What the lens measures in each link. The kit finds its options by `role="tab"` and the selected
 * one by the mark inside it; this hidden span, laid over the whole link, gives it both without
 * turning the link into a tab for anyone else.
 */
export function LensSlot({ lit }: { lit: boolean }) {
	return (
		<span aria-hidden role="tab" className="pointer-events-none absolute inset-0 rounded-[inherit]">
			{lit && <LensMark />}
		</span>
	);
}

/**
 * The flat mark of the selected tab; its colour and corners are the lens's. Opaque: the lens takes
 * the colour without its alpha, so a see-through mark would land as a white lens. White on a light
 * page, a warm grey on a dark one (the kit's GlassTabs: white / neutral-700, warmed to the theme).
 */
function LensMark({ className }: { className?: string }) {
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
 * A link's colour: ink when selected, muted otherwise; while the lens travels the selected label
 * reads muted too, so it shows through the clear glass as the others do.
 */
export function lensTab(selected: boolean) {
	return cn(
		"relative [[data-glass-moving]_&]:transition-none",
		selected
			? "text-foreground [[data-glass-traveling]_&]:text-muted-foreground"
			: "text-muted-foreground hover:text-foreground",
	);
}

/** Wraps a tab's label above the lens. */
export function LensLabel({ className, ...props }: ComponentProps<"span">) {
	return <span className={cn("relative z-20", className)} {...props} />;
}
