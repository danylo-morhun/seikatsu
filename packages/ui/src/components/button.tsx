"use client";

import { Slot as SlotPrimitive } from "radix-ui";

const Slot = SlotPrimitive.Root;

import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";
import { useLook } from "../lib/look";
import { cn } from "../lib/utils";
import {
	GlassButton,
	type GlassButtonProps,
	type GlassButtonSize,
} from "../liquid-glass/glass-button";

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

/** Glass sizes: rows are 32, 40 or 48 px tall (the kit's own heights). */
const GLASS_SIZE: Record<NonNullable<ButtonProps["size"]>, GlassButtonSize> = {
	default: "md",
	sm: "sm",
	lg: "lg",
	icon: "md",
};

/**
 * Filled buttons are tinted glass in their own colour; outline and secondary are clear glass.
 * Ghost and link stay plain: they are the quiet actions of rows and toolbars, and glass on
 * every one would melt neighbours into one body.
 */
const GLASS_TONE: Partial<Record<NonNullable<ButtonProps["variant"]>, string>> = {
	default: "bg-primary text-primary-foreground",
	destructive: "bg-destructive text-white",
	outline: "",
	secondary: "",
};

/**
 * The kit writes its own height, padding and gap after a caller's classes can reach them; the
 * caller's box classes (`lg:px-3`, `md:h-8`, `w-full`) are made `!important` so they still win.
 */
const BOX = /^(p[xlr]?|h|w|size|gap|min-w|max-w)-/;
function insist(className: string | undefined) {
	return className
		?.split(/\s+/)
		.map((token) => {
			const cut = token.lastIndexOf(":") + 1;
			const utility = token.slice(cut);
			return BOX.test(utility) ? `${token.slice(0, cut)}!${utility}` : token;
		})
		.join(" ");
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
	({ className, variant, size, asChild = false, ...props }, ref) => {
		const look = useLook();
		const tone = GLASS_TONE[variant ?? "default"];
		if (look === "glass" && tone !== undefined) {
			const tinted = variant === "default" || variant == null || variant === "destructive";
			return (
				<GlassButton
					ref={ref}
					asChild={asChild}
					material={tinted ? "tinted" : "clear"}
					size={GLASS_SIZE[size ?? "default"]}
					className={cn(tone, size === "icon" && "!w-10 !px-0", insist(className))}
					// A <button> submits by default; the kit's answers `button`. Keep the HTML default.
					{...(props as Omit<GlassButtonProps, "type">)}
					type={props.type ?? "submit"}
				/>
			);
		}
		const Comp = asChild ? Slot : "button";
		return (
			<Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />
		);
	},
);
Button.displayName = "Button";

export { Button, buttonVariants };
