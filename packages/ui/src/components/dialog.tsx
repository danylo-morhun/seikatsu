"use client";

import { Cancel01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Dialog as DialogPrimitive } from "radix-ui";
import * as React from "react";
import { GlassPane } from "../lib/glass-pane";
import { useLook } from "../lib/look";
import { cn } from "../lib/utils";

const Dialog = DialogPrimitive.Root;
const DialogTrigger = DialogPrimitive.Trigger;
const DialogPortal = DialogPrimitive.Portal;
const DialogClose = DialogPrimitive.Close;

const DialogOverlay = React.forwardRef<
	React.ElementRef<typeof DialogPrimitive.Overlay>,
	React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
	<DialogPrimitive.Overlay
		ref={ref}
		className={cn(
			"data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 fixed inset-0 z-50 bg-black/50 duration-250 ease-out supports-backdrop-filter:backdrop-blur-[2px] data-[state=closed]:duration-150",
			className,
		)}
		{...props}
	/>
));
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName;

/** Where it sits and how it comes and goes, in both looks (phones: a sheet under the status bar). */
const DIALOG_FRAME =
	"data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-[0.97] data-[state=open]:zoom-in-[0.94] data-[state=open]:slide-in-from-bottom-2 data-[state=open]:blur-in-[6px] data-[state=closed]:blur-out-[2px] fixed top-1/2 left-1/2 z-50 max-h-[85vh] w-full max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-overlay outline-none duration-250 ease-out data-[state=closed]:duration-150 max-sm:duration-450 max-sm:ease-drawer max-sm:data-[state=closed]:duration-250 max-sm:data-[state=open]:zoom-in-100 max-sm:data-[state=closed]:zoom-out-100 max-sm:data-[state=open]:fade-in-100 max-sm:data-[state=closed]:fade-out-100 max-sm:data-[state=open]:blur-in-0 max-sm:data-[state=closed]:blur-out-0 max-sm:data-[state=open]:slide-in-from-bottom max-sm:data-[state=closed]:slide-out-to-bottom max-sm:inset-x-0 max-sm:bottom-0 max-sm:top-[calc(env(safe-area-inset-top)+var(--sheet-top-gap))] max-sm:left-0 max-sm:max-h-none max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-t-sheet max-sm:rounded-b-none";

/** The body's layout: a grid of sections, scrolling when taller than the frame. */
const DIALOG_BODY =
	"grid gap-4 overflow-y-auto [scrollbar-width:none] p-6 max-sm:pb-[max(env(safe-area-inset-bottom),1.5rem)]";

/** A caller's size classes (`sm:max-w-md`, `max-h-[80vh]`) belong to the frame; the rest to the body. */
const FRAME_CLASS = /^(max-w|w|max-h|h|min-h)-/;
function splitClasses(className: string | undefined) {
	const frame: string[] = [];
	const body: string[] = [];
	for (const token of className?.split(/\s+/) ?? []) {
		(FRAME_CLASS.test(token.slice(token.lastIndexOf(":") + 1)) ? frame : body).push(token);
	}
	return { frame: frame.join(" "), body: body.join(" ") };
}

const DialogContent = React.forwardRef<
	React.ElementRef<typeof DialogPrimitive.Content>,
	React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content>
>(({ className, children, ...props }, ref) => {
	const glass = useLook() === "glass";
	const split = splitClasses(className);
	const close = (
		// Phones: close is a glass circle.
		<DialogClose className="ring-offset-background focus:ring-ring absolute top-6 right-6 rounded-sm opacity-70 transition-opacity hover:opacity-100 focus:ring-2 focus:ring-offset-2 focus:outline-none disabled:pointer-events-none max-sm:glass max-sm:top-4 max-sm:right-4 max-sm:flex max-sm:size-9 max-sm:items-center max-sm:justify-center max-sm:rounded-full max-sm:opacity-100">
			<HugeiconsIcon icon={Cancel01Icon} className="size-4" />
			<span className="sr-only">Close</span>
		</DialogClose>
	);
	return (
		<DialogPortal>
			<DialogOverlay />
			{glass ? (
				// The kit's pane never scrolls (its glass would scroll away): the body does, inside it.
				<DialogPrimitive.Content ref={ref} asChild {...props}>
					<GlassPane className={cn(DIALOG_FRAME, "flex flex-col text-foreground", split.frame)}>
						<div className={cn(DIALOG_BODY, "min-h-0 flex-1", split.body)}>{children}</div>
						{close}
					</GlassPane>
				</DialogPrimitive.Content>
			) : (
				<DialogPrimitive.Content
					ref={ref}
					className={cn(
						DIALOG_FRAME,
						DIALOG_BODY,
						"bg-background border shadow-lg max-sm:border-x-0 max-sm:border-b-0",
						className,
					)}
					{...props}
				>
					{children}
					{close}
				</DialogPrimitive.Content>
			)}
		</DialogPortal>
	);
});
DialogContent.displayName = DialogPrimitive.Content.displayName;

const DialogHeader = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
	<div className={cn("flex flex-col gap-2 text-center sm:text-left", className)} {...props} />
);
DialogHeader.displayName = "DialogHeader";

const DialogFooter = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
	<div
		className={cn("flex flex-col-reverse gap-2 sm:flex-row sm:justify-end", className)}
		{...props}
	/>
);
DialogFooter.displayName = "DialogFooter";

const DialogTitle = React.forwardRef<
	React.ElementRef<typeof DialogPrimitive.Title>,
	React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
	<DialogPrimitive.Title
		ref={ref}
		className={cn(
			// The app's kanji (--app-kanji, set per theme) in its pigment seals the dialog — the only colour on the surface.
			"text-lg leading-none font-semibold tracking-tight before:mr-2 before:font-bold before:text-primary before:content-(--app-kanji)",
			className,
		)}
		{...props}
	/>
));
DialogTitle.displayName = DialogPrimitive.Title.displayName;

const DialogDescription = React.forwardRef<
	React.ElementRef<typeof DialogPrimitive.Description>,
	React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
	<DialogPrimitive.Description
		ref={ref}
		className={cn("text-muted-foreground text-sm", className)}
		{...props}
	/>
));
DialogDescription.displayName = DialogPrimitive.Description.displayName;

export {
	Dialog,
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogOverlay,
	DialogPortal,
	DialogTitle,
	DialogTrigger,
};
