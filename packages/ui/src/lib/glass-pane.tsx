"use client";

import { type ComponentProps, createContext, useContext } from "react";
import { GlassCard } from "../liquid-glass/glass-card";
import type { GlassOptics } from "../liquid-glass/glass-layer";
import { useLook } from "./look";

/**
 * The glass of everything that opens over the page (dialogs, sheets, menus, popovers, selects):
 * the kit's own pane, GlassCard with the values GlassDialogContent and GlassPopup give it — a
 * 60% tint (black on a dark page), a 10.25 px frost that lets 11% of the sharp page through, a
 * bend close to the rim and a 0.3 px line. Copied from glass-dialog.tsx, which doesn't export it.
 */
const TINT = 0.6;
const BLUR = 10.25;
const PANE: GlassOptics = {
	borderColor: "#000000",
	borderAlpha: 0.08,
	borderWidth: 0.3,
	frostMix: 0.89,
	frostEdge: 1.15,
	bendDepth: 0.7,
	bendCurve: 12,
	dark: { tintColor: "#000000", borderColor: "#ffffff", borderAlpha: 0.79 },
};

const InPane = createContext(false);

/**
 * Inside a glass pane. Controls there are not glass (glass on glass reads as a smear, and clear
 * glass pictures the page behind the pane, not the pane): they take the kit's dialog buttons'
 * plain look (GlassDialogClose: a soft capsule of the pane's ink, a solid main action).
 */
export function useInPane() {
	return useContext(InPane);
}

/**
 * A raised surface in the current look. Liquid Glass: the kit's pane, which pictures the page
 * behind it (never itself: `data-glass-skip`). Classic: a plain div with the `glass glass-thick`
 * classes, which Classic's tokens flatten to a solid popover. Pass the surface's own classes
 * without those two; give it to a Radix `Content asChild`.
 *
 * The pane must not scroll (the glass would scroll away with it): put a long body in a child
 * with `overflow-y-auto` (see `PaneScroll`).
 */
export function GlassPane({ className, children, ...props }: ComponentProps<"div">) {
	if (useLook() !== "glass") {
		return (
			<div className={`glass glass-thick ${className ?? ""}`} {...props}>
				{children}
			</div>
		);
	}
	return (
		<GlassCard
			data-glass-skip=""
			tint={TINT}
			blur={BLUR}
			optics={PANE}
			className={className}
			{...props}
		>
			<InPane.Provider value={true}>{children}</InPane.Provider>
		</GlassCard>
	);
}
