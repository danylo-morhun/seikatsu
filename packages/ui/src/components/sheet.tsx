"use client";

import { Cancel01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Dialog as SheetPrimitive } from "radix-ui";
import type * as React from "react";
import { GLASS_DIM, GlassPane } from "../lib/glass-pane";
import { useLook } from "../lib/look";
import { cn } from "../lib/utils";
import { Button } from "./button";

function Sheet({ ...props }: React.ComponentProps<typeof SheetPrimitive.Root>) {
	return <SheetPrimitive.Root data-slot="sheet" {...props} />;
}

function SheetTrigger({ ...props }: React.ComponentProps<typeof SheetPrimitive.Trigger>) {
	return <SheetPrimitive.Trigger data-slot="sheet-trigger" {...props} />;
}

function SheetClose({ ...props }: React.ComponentProps<typeof SheetPrimitive.Close>) {
	return <SheetPrimitive.Close data-slot="sheet-close" {...props} />;
}

function SheetPortal({ ...props }: React.ComponentProps<typeof SheetPrimitive.Portal>) {
	return <SheetPrimitive.Portal data-slot="sheet-portal" {...props} />;
}

function SheetOverlay({
	className,
	...props
}: React.ComponentProps<typeof SheetPrimitive.Overlay>) {
	return (
		<SheetPrimitive.Overlay
			data-slot="sheet-overlay"
			// The glass pictures the page as it is, not its dim (the kit's backdrop does the same).
			data-glass-skip=""
			className={cn(
				"fixed inset-0 z-50 duration-300 ease-drawer data-closed:duration-200 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0",
				useLook() === "glass" ? GLASS_DIM : "bg-black/80 supports-backdrop-filter:backdrop-blur-xs",
				className,
			)}
			{...props}
		/>
	);
}

function SheetContent({
	className,
	children,
	side = "right",
	showCloseButton = true,
	...props
}: React.ComponentProps<typeof SheetPrimitive.Content> & {
	side?: "top" | "right" | "bottom" | "left";
	showCloseButton?: boolean;
}) {
	return (
		<SheetPortal>
			<SheetOverlay />
			<SheetPrimitive.Content data-slot="sheet-content" data-side={side} asChild {...props}>
				<GlassPane
					modal
					data-slot="sheet-content"
					data-side={side}
					className={cn(
						"fixed z-50 flex flex-col text-xs/relaxed text-popover-foreground duration-300 ease-drawer data-closed:duration-200 data-[side=bottom]:inset-x-0 data-[side=bottom]:bottom-0 data-[side=bottom]:h-auto data-[side=bottom]:rounded-t-sheet data-[side=left]:top-[calc(env(safe-area-inset-top)+var(--sheet-inset))] data-[side=left]:bottom-(--sheet-inset) data-[side=left]:left-(--sheet-inset) data-[side=left]:w-3/4 data-[side=left]:max-w-[calc(100%-2*var(--sheet-inset))] data-[side=left]:rounded-sheet data-[side=right]:top-[calc(env(safe-area-inset-top)+var(--sheet-inset))] data-[side=right]:bottom-(--sheet-inset) data-[side=right]:right-(--sheet-inset) data-[side=right]:w-3/4 data-[side=right]:max-w-[calc(100%-2*var(--sheet-inset))] data-[side=right]:rounded-sheet data-[side=top]:inset-x-0 data-[side=top]:top-0 data-[side=top]:h-auto data-[side=top]:rounded-b-sheet data-[side=left]:sm:max-w-sm data-[side=right]:sm:max-w-sm data-open:animate-in data-[side=bottom]:data-open:slide-in-from-bottom data-[side=left]:data-open:slide-in-from-left data-[side=right]:data-open:slide-in-from-right data-[side=top]:data-open:slide-in-from-top data-closed:animate-out data-[side=bottom]:data-closed:slide-out-to-bottom data-[side=left]:data-closed:slide-out-to-left data-[side=right]:data-closed:slide-out-to-right data-[side=top]:data-closed:slide-out-to-top",
						className,
					)}
				>
					{children}
					{showCloseButton && (
						<SheetPrimitive.Close data-slot="sheet-close" asChild>
							<Button
								variant="ghost"
								className="glass absolute top-4 right-4 size-9 rounded-full"
								size="icon"
							>
								<HugeiconsIcon icon={Cancel01Icon} strokeWidth={2} />
								<span className="sr-only">Close</span>
							</Button>
						</SheetPrimitive.Close>
					)}
				</GlassPane>
			</SheetPrimitive.Content>
		</SheetPortal>
	);
}

function SheetHeader({ className, ...props }: React.ComponentProps<"div">) {
	return (
		<div
			data-slot="sheet-header"
			className={cn("flex flex-col gap-1.5 p-6", className)}
			{...props}
		/>
	);
}

function SheetFooter({ className, ...props }: React.ComponentProps<"div">) {
	return (
		<div
			data-slot="sheet-footer"
			className={cn("mt-auto flex flex-col gap-2 p-6", className)}
			{...props}
		/>
	);
}

function SheetTitle({ className, ...props }: React.ComponentProps<typeof SheetPrimitive.Title>) {
	return (
		<SheetPrimitive.Title
			data-slot="sheet-title"
			className={cn("font-heading text-sm font-medium text-foreground", className)}
			{...props}
		/>
	);
}

function SheetDescription({
	className,
	...props
}: React.ComponentProps<typeof SheetPrimitive.Description>) {
	return (
		<SheetPrimitive.Description
			data-slot="sheet-description"
			className={cn("text-xs/relaxed text-muted-foreground", className)}
			{...props}
		/>
	);
}

export {
	Sheet,
	SheetClose,
	SheetContent,
	SheetDescription,
	SheetFooter,
	SheetHeader,
	SheetTitle,
	SheetTrigger,
};
