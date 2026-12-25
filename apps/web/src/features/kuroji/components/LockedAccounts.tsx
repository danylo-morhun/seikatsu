"use client";

import dynamic from "next/dynamic";
import { useRef, useState } from "react";

const LockedAccountsDialog = dynamic(
	() => import("./LockedAccountsDialog").then((m) => m.LockedAccountsDialog),
	{ ssr: false },
);

const HOLD_MS = 1500;
const SLOP_PX = 10;

/** The figures row; holding its last figure asks for the PIN of the locked accounts. */
export function LockedAccounts({ children }: { children: React.ReactNode }) {
	const [open, setOpen] = useState(false);
	const [used, setUsed] = useState(false);
	const hold = useRef<{ timer: ReturnType<typeof setTimeout>; x: number; y: number } | null>(null);

	function cancel() {
		if (hold.current) clearTimeout(hold.current.timer);
		hold.current = null;
	}

	return (
		<>
			<div
				className="[&_section>:last-child]:select-none [&_section>:last-child]:[-webkit-touch-callout:none]"
				onPointerDown={(e) => {
					cancel();
					const last = e.currentTarget.querySelector("section > :last-child");
					if (e.button !== 0 || !last?.contains(e.target as Node)) return;
					hold.current = {
						x: e.clientX,
						y: e.clientY,
						timer: setTimeout(() => {
							hold.current = null;
							setUsed(true);
							setOpen(true);
						}, HOLD_MS),
					};
				}}
				onPointerMove={(e) => {
					const from = hold.current;
					if (from && Math.hypot(e.clientX - from.x, e.clientY - from.y) > SLOP_PX) cancel();
				}}
				onPointerUp={cancel}
				onPointerCancel={cancel}
				onPointerLeave={cancel}
				// Android opens a menu on a long press, which would end the hold.
				onContextMenu={(e) => hold.current && e.preventDefault()}
			>
				{children}
			</div>
			{used && <LockedAccountsDialog open={open} onOpenChange={setOpen} />}
		</>
	);
}
