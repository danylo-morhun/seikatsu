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

/**
 * Apple's modal, as the kit's GlassDialogContent draws it. The page behind dims to 30% black and
 * stays sharp (no blur: the pane's own frost is the only one).
 */
export const GLASS_DIM = "bg-black/30";
/**
 * Its way in and out: up from 92% on the kit's spring (omega 16, zeta 0.6, over 0.6 s), so it
 * lands a little past its size and settles; out to 97% in 150 ms. Phones keep their sheet slide.
 */
export const GLASS_MOTION =
	"data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0 data-[state=open]:zoom-in-[0.92] data-[state=closed]:zoom-out-[0.97] data-[state=open]:duration-600 data-[state=open]:ease-[linear(0,0.094,0.303,0.54,0.752,0.914,1.02,1.076,1.094,1.089,1.07,1.048,1.027,1.011,1,0.993,0.991,0.991,0.993,0.995,1)] data-[state=closed]:duration-150 data-[state=closed]:ease-out motion-reduce:data-[state=open]:zoom-in-100";
/** The shadow under a modal pane (the kit's): deeper than a card's, so it stands off the page. */
function PaneShadow() {
	return (
		<span
			aria-hidden
			className="pointer-events-none absolute inset-0 -z-[3] rounded-[inherit] shadow-[0_28px_70px_rgb(0_0_0/0.16)] dark:shadow-[0_28px_70px_rgb(0_0_0/0.5)]"
		/>
	);
}

/**
 * A modal's bend. The card pulls the page towards its centre by 6.5% of the viewport at the rim:
 * a lens on a control, but on a dialog-sized pane it curls straight lines behind it (a list's
 * bars) along the edges. A large Apple pane barely bends the page: a tenth of the pull, in the
 * outermost few pixels, under a fainter line.
 */
const MODAL: GlassOptics = {
	...PANE,
	refraction: 0.1,
	bendDepth: 0.15,
	// Its rim on a dark page: the kit's 79% white line reads as a frame around a large pane; an
	// Apple sheet's edge is a faint hairline.
	dark: { ...PANE.dark, borderAlpha: 0.2 },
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
export function GlassPane({
	className,
	children,
	modal = false,
	...props
}: ComponentProps<"div"> & {
	/** A dialog's pane: the kit's deep shadow under it. */ modal?: boolean;
}) {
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
			optics={modal ? MODAL : PANE}
			className={className}
			{...props}
		>
			{modal && <PaneShadow />}
			<InPane.Provider value={true}>{children}</InPane.Provider>
		</GlassCard>
	);
}
