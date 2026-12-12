"use client";

import { Popover as PopoverPrimitive } from "radix-ui";
import type * as React from "react";

import { GlassPane } from "../lib/glass-pane";
import { cn } from "../lib/utils";

const Popover = PopoverPrimitive.Root;
const PopoverTrigger = PopoverPrimitive.Trigger;
const PopoverAnchor = PopoverPrimitive.Anchor;

function PopoverContent({
	className,
	align = "center",
	sideOffset = 4,
	children,
	...props
}: React.ComponentProps<typeof PopoverPrimitive.Content>) {
	return (
		<PopoverPrimitive.Portal>
			<PopoverPrimitive.Content align={align} sideOffset={sideOffset} asChild {...props}>
				<GlassPane
					className={cn(
						"text-popover-foreground data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 origin-(--radix-popover-content-transform-origin) data-[state=open]:duration-300 data-[state=open]:ease-spring-snap data-[state=closed]:duration-100 data-[state=closed]:ease-out z-50 w-72 rounded-menu p-4 outline-none",
						className,
					)}
				>
					{children}
				</GlassPane>
			</PopoverPrimitive.Content>
		</PopoverPrimitive.Portal>
	);
}

export { Popover, PopoverAnchor, PopoverContent, PopoverTrigger };
