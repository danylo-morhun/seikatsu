"use client";

import { QuillWrite01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button, cn, Tooltip, TooltipContent, TooltipTrigger } from "@seikatsu/ui";
import dynamic from "next/dynamic";
import { Suspense, useEffect, useState } from "react";
import { Kbd } from "@/components/Kbd";
import { CAPTURE_EVENT, isCaptureKey } from "@/features/capture/lib/key";

// The dialog (and its server action) loads on first open, so no page ships it up front.
const CaptureDialog = dynamic(() =>
	import("@/features/capture/components/CaptureDialog").then((m) => m.CaptureDialog),
);

/** Starts loading the dialog early (hover, focus, typing), so it opens at once. */
export const loadDialog = () => void import("@/features/capture/components/CaptureDialog");

/** The header's capture: one line into any app. ⌘K / Ctrl+K opens it from anywhere. */
export function CaptureButton({ className }: { className?: string }) {
	const [open, setOpen] = useState(false);
	const [mounted, setMounted] = useState(false);
	/** A line typed elsewhere (the home's bar), read as soon as the dialog opens. */
	const [line, setLine] = useState<{ text: string } | null>(null);

	useEffect(() => {
		function onKeyDown(e: KeyboardEvent) {
			if (!isCaptureKey(e)) return;
			e.preventDefault();
			setMounted(true);
			setOpen(true);
		}
		function onCapture(e: Event) {
			const text = (e as CustomEvent<string>).detail;
			setLine(text ? { text } : null);
			setMounted(true);
			setOpen(true);
		}
		window.addEventListener("keydown", onKeyDown);
		window.addEventListener(CAPTURE_EVENT, onCapture);
		return () => {
			window.removeEventListener("keydown", onKeyDown);
			window.removeEventListener(CAPTURE_EVENT, onCapture);
		};
	}, []);

	return (
		<>
			<Tooltip>
				<TooltipTrigger asChild>
					<Button
						variant="ghost"
						size="icon"
						className={cn("md:size-8", className)}
						aria-label="Capture"
						aria-keyshortcuts="Meta+K Control+K"
						onPointerEnter={loadDialog}
						onFocus={loadDialog}
						onClick={() => {
							setLine(null);
							setMounted(true);
							setOpen(true);
						}}
					>
						<HugeiconsIcon icon={QuillWrite01Icon} className="h-4 w-4" />
					</Button>
				</TooltipTrigger>
				<TooltipContent className="flex items-center gap-2">
					Capture
					<Kbd className="h-5 min-w-5">⌘K</Kbd>
				</TooltipContent>
			</Tooltip>
			{/* Its own boundary: while the dialog's code loads, nothing else on the page suspends. */}
			{mounted && (
				<Suspense fallback={null}>
					<CaptureDialog
						open={open}
						onOpenChange={(v) => {
							setOpen(v);
							if (!v) setLine(null);
						}}
						line={line}
					/>
				</Suspense>
			)}
		</>
	);
}
