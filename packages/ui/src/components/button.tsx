"use client";

import { Slot as SlotPrimitive } from "radix-ui";

const Slot = SlotPrimitive.Root;

import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";
import { useInPane } from "../lib/glass-pane";
import { useLook } from "../lib/look";
import { cn } from "../lib/utils";
import { GlassLayer } from "../liquid-glass/glass-layer";

const buttonVariants = cva(
	"inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-button text-sm font-medium transition-[color,background-color,border-color,box-shadow,opacity,transform] duration-150 ease-out active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
	{
		variants: {
			variant: {
				// Hover is one step of the button's own colour, never a see-through wash of it.
				default:
					"bg-primary text-primary-foreground shadow-xs hover:bg-[color-mix(in_oklch,var(--primary),black_10%)]",
				destructive:
					"bg-destructive text-white shadow-xs hover:bg-[color-mix(in_oklch,var(--destructive),black_10%)]",
				outline:
					"border border-input bg-background shadow-xs hover:bg-accent hover:text-accent-foreground data-[state=open]:bg-accent data-[state=open]:text-accent-foreground",
				secondary: "bg-secondary text-secondary-foreground shadow-xs hover:bg-secondary/80",
				// A trigger whose menu is open keeps its pressed look.
				ghost:
					"hover:bg-accent hover:text-accent-foreground data-[state=open]:bg-accent data-[state=open]:text-accent-foreground",
				link: "text-primary underline-offset-4 hover:underline active:scale-100",
			},
			size: {
				// A glyph reads as further in than words: its side gets the smaller inset.
				default: "h-10 px-4 py-2 md:h-9 has-[>svg:first-child]:pl-3 has-[>svg:last-child]:pr-3",
				sm: "h-8 rounded-button px-3 text-xs has-[>svg:first-child]:pl-2.5 has-[>svg:last-child]:pr-2.5",
				lg: "h-11 rounded-button px-8",
				icon: "size-10 md:size-9",
			},
		},
		defaultVariants: {
			variant: "default",
			size: "default",
		},
	},
);

export interface ButtonProps
	extends React.ButtonHTMLAttributes<HTMLButtonElement>,
		VariantProps<typeof buttonVariants> {
	asChild?: boolean;
}

/** Clear glass before it draws: the kit's own fallback (GlassButton's `clear`). */
const CLEAR =
	"border border-black/10 bg-white/60 text-neutral-900 shadow-sm backdrop-blur-md dark:border-white/15 dark:bg-white/10 dark:text-white data-[glass-tone=dark]:text-white data-[glass-tone=light]:text-neutral-900";

/**
 * The Liquid Glass look: the button is a glass host (`data-glass-host`) whose first child is the
 * kit's GlassLayer, which draws it in WebGL2, swells it under the pointer and grows it on a
 * press. Its own classes stay ours and go through `cn`, so a caller's `px-3.5`, `shrink` or
 * `rounded-r-none` still wins (the kit's GlassButton writes its own sizes where they can't be
 * overridden). Before the first frame, and for good without WebGL2, the CSS look below shows.
 */
const glassVariants = cva(
	"inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-semibold select-none outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
	{
		variants: {
			variant: {
				// Tinted glass takes the host's own background colour.
				default: "bg-primary text-primary-foreground",
				destructive: "bg-destructive text-white",
				// Clear glass bends the page; its text follows the tone the glass ends up.
				outline: CLEAR,
				secondary: CLEAR,
			},
			// The kit's rows: 32, 40 and 48 px.
			size: {
				default: "h-10 px-5 has-[>svg:first-child]:pl-4 has-[>svg:last-child]:pr-4",
				sm: "h-8 gap-1.5 px-4 text-[13px] has-[>svg:first-child]:pl-3 has-[>svg:last-child]:pr-3",
				lg: "h-12 px-6 text-[15px]",
				icon: "size-10",
			},
		},
		defaultVariants: { variant: "default", size: "default" },
	},
);

/**
 * In a glass pane (a dialog, a sheet, a menu) buttons are not glass: the kit's dialog answers
 * (glass-dialog.tsx `LOOK`): a soft capsule of the pane's ink, the main action solid.
 */
const paneVariants = cva(
	"inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-semibold select-none outline-none transition-[background-color,scale,filter] duration-150 ease-out active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
	{
		variants: {
			variant: {
				default: "bg-primary text-primary-foreground hover:brightness-95",
				destructive: "bg-current/10 text-destructive hover:bg-current/15",
				outline: "bg-current/10 hover:bg-current/15",
				secondary: "bg-current/10 hover:bg-current/15",
			},
			size: {
				default: "h-10 px-5 has-[>svg:first-child]:pl-4 has-[>svg:last-child]:pr-4",
				sm: "h-8 gap-1.5 px-4 text-[13px] has-[>svg:first-child]:pl-3 has-[>svg:last-child]:pr-3",
				lg: "h-12 px-6 text-[15px]",
				icon: "size-10",
			},
		},
		defaultVariants: { variant: "default", size: "default" },
	},
);

/**
 * Ghost and link stay plain in both looks: they are the quiet actions of rows and toolbars, and
 * glass on every one of them would melt neighbours into one body.
 */
const GLASS = new Set<ButtonProps["variant"]>(["default", "destructive", "outline", "secondary"]);
type GlassVariant = VariantProps<typeof glassVariants>["variant"];

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
	({ className, variant, size, asChild = false, children, ...props }, ref) => {
		const look = useLook();
		const inPane = useInPane();
		if (look === "glass" && inPane && GLASS.has(variant ?? "default")) {
			const Comp = asChild ? Slot : "button";
			return (
				<Comp
					ref={ref}
					className={cn(paneVariants({ variant: variant as GlassVariant, size }), className)}
					{...props}
				>
					{children}
				</Comp>
			);
		}
		if (look === "glass" && GLASS.has(variant ?? "default")) {
			const tinted = variant == null || variant === "default" || variant === "destructive";
			const Comp = asChild ? Slot : "button";
			return (
				<Comp
					ref={ref}
					data-glass-host=""
					className={cn(glassVariants({ variant: variant as GlassVariant, size }), className)}
					{...props}
				>
					{/* The glass layer must be the host's first child; with asChild, of the child's. */}
					<GlassLayer material={tinted ? "tinted" : "clear"} />
					{asChild ? <SlotPrimitive.Slottable>{children}</SlotPrimitive.Slottable> : children}
				</Comp>
			);
		}
		const Comp = asChild ? Slot : "button";
		return (
			<Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props}>
				{children}
			</Comp>
		);
	},
);
Button.displayName = "Button";

export { Button, buttonVariants };
