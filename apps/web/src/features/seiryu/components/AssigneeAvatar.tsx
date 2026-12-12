"use client";

import { Avatar, cn } from "@seikatsu/ui";
import { createContext, useContext } from "react";
import type { Assignee } from "@/features/seiryu/lib/assignee";

/** The signed-in user, as their cards show them. */
export interface SeiryuUser {
	name: string | null;
	image: string | null;
}

const UserContext = createContext<SeiryuUser>({ name: null, image: null });

/** Set once in Seiryu's layout, so every tile, row and select can show the user's face. */
export function SeiryuUserProvider({
	user,
	children,
}: {
	user: SeiryuUser;
	children: React.ReactNode;
}) {
	return <UserContext.Provider value={user}>{children}</UserContext.Provider>;
}

export function useSeiryuUser() {
	return useContext(UserContext);
}

// Twelve rays, long and short in turn, a little uneven: Claude's spark.
const RAYS = Array.from({ length: 12 }, (_, i) => {
	const angle = (i * 30 + (i % 3) * 4 - 90) * (Math.PI / 180);
	const length = i % 2 === 0 ? 10 : 7.4 + (i % 4) * 0.5;
	return {
		x1: 12 + Math.cos(angle) * 1.6,
		y1: 12 + Math.sin(angle) * 1.6,
		x2: 12 + Math.cos(angle) * length,
		y2: 12 + Math.sin(angle) * length,
	};
});

/** Claude's mark: a clay spark. Decorative; the text around it names Claude. */
export function ClaudeLogo({ className }: { className?: string }) {
	return (
		<svg
			viewBox="0 0 24 24"
			aria-hidden
			className={cn("size-4 shrink-0 text-[#D97757]", className)}
			fill="none"
			stroke="currentColor"
			strokeWidth={2.4}
			strokeLinecap="round"
		>
			{RAYS.map((r) => (
				<line key={`${r.x2}-${r.y2}`} x1={r.x1} y1={r.y1} x2={r.x2} y2={r.y2} />
			))}
		</svg>
	);
}

const SIZE = {
	xs: "size-4 text-[10px]",
	sm: "size-5 text-[10px]",
	md: "size-6 text-[10px]",
};

/** Who a card is for, as a face: the user's photo (or initials), or Claude's spark. */
export function AssigneeAvatar({
	assignee,
	size = "sm",
	className,
}: {
	assignee: Assignee;
	size?: keyof typeof SIZE;
	className?: string;
}) {
	const user = useSeiryuUser();
	if (assignee === "claude")
		return (
			<span
				title="Claude"
				className={cn(
					"inline-flex shrink-0 items-center justify-center rounded-full bg-[#D97757]/15 ring-1 ring-[#D97757]/35 ring-inset",
					SIZE[size],
					className,
				)}
			>
				<ClaudeLogo className="size-[70%]" />
				<span className="sr-only">Claude</span>
			</span>
		);
	return (
		<span title={user.name ?? "Me"} className={cn("inline-flex shrink-0", className)}>
			<Avatar
				src={user.image}
				name={user.name ?? "Me"}
				className={cn(SIZE[size], "font-semibold")}
			/>
		</span>
	);
}
