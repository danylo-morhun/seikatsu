"use client";

import { AlertDialog as AlertDialogPrimitive } from "radix-ui";
import * as React from "react";

import { GLASS_DIM, GLASS_MOTION, GlassPane } from "../lib/glass-pane";
import { useLook } from "../lib/look";
import { cn } from "../lib/utils";
import { buttonVariants } from "./button";

const AlertDialog = AlertDialogPrimitive.Root;

/** An alert's answer in Liquid Glass (the kit's): a 48 px capsule, not glass (it sits on the pane). */
const ALERT_BUTTON =
	"inline-flex h-12 cursor-pointer items-center justify-center gap-2 rounded-full px-5 text-[15px] font-semibold whitespace-nowrap outline-none transition-[background-color,scale] duration-150 select-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.97] motion-reduce:active:scale-100 disabled:pointer-events-none disabled:opacity-40 [&_svg]:size-4 [&_svg]:shrink-0";
const AlertDialogTrigger = AlertDialogPrimitive.Trigger;
const AlertDialogPortal = AlertDialogPrimitive.Portal;

const AlertDialogOverlay = React.forwardRef<
	React.ComponentRef<typeof AlertDialogPrimitive.Overlay>,
	React.ComponentPropsWithoutRef<typeof AlertDialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
	<AlertDialogPrimitive.Overlay
		// The glass pictures the page as it is, not its dim (the kit's backdrop does the same).
		data-glass-skip=""
		className={cn(
			"fixed inset-0 z-50 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 duration-250 ease-out data-[state=closed]:duration-150",
			useLook() === "glass"
				? GLASS_DIM
				: "bg-black/80 supports-backdrop-filter:backdrop-blur-[2px]",
			className,
		)}
		{...props}
		ref={ref}
	/>
));
AlertDialogOverlay.displayName = AlertDialogPrimitive.Overlay.displayName;

const AlertDialogContent = React.forwardRef<
	React.ComponentRef<typeof AlertDialogPrimitive.Content>,
	React.ComponentPropsWithoutRef<typeof AlertDialogPrimitive.Content>
>(({ className, children, ...props }, ref) => {
	const glass = useLook() === "glass";
	return (
		<AlertDialogPortal>
			<AlertDialogOverlay />
			<AlertDialogPrimitive.Content ref={ref} asChild {...props}>
				<GlassPane
					modal
					className={cn(
						"fixed left-[50%] top-[50%] z-50 grid translate-x-[-50%] translate-y-[-50%]",
						glass
							? // Apple's alert, as the kit measured it: a phone alert's width, 38 px corners, words 22 px in, buttons 14.
								cn(
									GLASS_MOTION,
									"w-[min(20rem,calc(100%-2rem))] gap-4 rounded-[38px] px-[22px] pt-[23px] pb-3.5 text-[15px]",
								)
							: "w-full max-w-lg gap-4 rounded-overlay p-6 duration-250 max-sm:w-[calc(100%-2rem)] ease-out data-[state=closed]:duration-150 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-[0.97] data-[state=open]:zoom-in-[0.94] data-[state=open]:blur-in-[6px] data-[state=closed]:blur-out-[2px]",
						className,
					)}
				>
					{children}
				</GlassPane>
			</AlertDialogPrimitive.Content>
		</AlertDialogPortal>
	);
});
AlertDialogContent.displayName = AlertDialogPrimitive.Content.displayName;

const AlertDialogHeader = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => {
	const glass = useLook() === "glass";
	return (
		<div
			className={cn(
				"flex flex-col",
				glass ? "gap-1.5 text-left" : "space-y-2 text-center sm:text-left",
				className,
			)}
			{...props}
		/>
	);
};
AlertDialogHeader.displayName = "AlertDialogHeader";

const AlertDialogFooter = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => {
	const glass = useLook() === "glass";
	return (
		<div
			className={cn(
				glass
					? // The kit's alert row: two capsules share it, wrapping (Cancel below) when either needs more than half.
						"-mx-2 mt-2.5 flex flex-wrap-reverse gap-2.5 *:grow *:basis-[calc(50%-5px)]"
					: "flex flex-col-reverse sm:flex-row sm:justify-end sm:space-x-2",
				className,
			)}
			{...props}
		/>
	);
};
AlertDialogFooter.displayName = "AlertDialogFooter";

const AlertDialogTitle = React.forwardRef<
	React.ComponentRef<typeof AlertDialogPrimitive.Title>,
	React.ComponentPropsWithoutRef<typeof AlertDialogPrimitive.Title>
>(({ className, ...props }, ref) => (
	<AlertDialogPrimitive.Title
		ref={ref}
		className={cn(
			useLook() === "glass"
				? "text-[17px] leading-[22px] font-semibold text-pretty"
				: "text-lg font-semibold",
			className,
		)}
		{...props}
	/>
));
AlertDialogTitle.displayName = AlertDialogPrimitive.Title.displayName;

const AlertDialogDescription = React.forwardRef<
	React.ComponentRef<typeof AlertDialogPrimitive.Description>,
	React.ComponentPropsWithoutRef<typeof AlertDialogPrimitive.Description>
>(({ className, ...props }, ref) => (
	<AlertDialogPrimitive.Description
		ref={ref}
		className={cn(
			useLook() === "glass"
				? "text-[15px] leading-5 text-pretty opacity-70"
				: "text-sm text-muted-foreground",
			className,
		)}
		{...props}
	/>
));
AlertDialogDescription.displayName = AlertDialogPrimitive.Description.displayName;

const AlertDialogAction = React.forwardRef<
	React.ComponentRef<typeof AlertDialogPrimitive.Action>,
	React.ComponentPropsWithoutRef<typeof AlertDialogPrimitive.Action>
>(({ className, ...props }, ref) => (
	<AlertDialogPrimitive.Action
		ref={ref}
		className={cn(
			useLook() === "glass"
				? cn(ALERT_BUTTON, "bg-primary text-primary-foreground hover:brightness-95")
				: buttonVariants(),
			className,
		)}
		{...props}
	/>
));
AlertDialogAction.displayName = AlertDialogPrimitive.Action.displayName;

const AlertDialogCancel = React.forwardRef<
	React.ComponentRef<typeof AlertDialogPrimitive.Cancel>,
	React.ComponentPropsWithoutRef<typeof AlertDialogPrimitive.Cancel>
>(({ className, ...props }, ref) => (
	<AlertDialogPrimitive.Cancel
		ref={ref}
		className={cn(
			useLook() === "glass"
				? cn(ALERT_BUTTON, "bg-current/10 hover:bg-current/15")
				: cn(buttonVariants({ variant: "outline" }), "mt-2 sm:mt-0"),
			className,
		)}
		{...props}
	/>
));
AlertDialogCancel.displayName = AlertDialogPrimitive.Cancel.displayName;

export {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogOverlay,
	AlertDialogPortal,
	AlertDialogTitle,
	AlertDialogTrigger,
};
