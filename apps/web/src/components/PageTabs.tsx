"use client";

import { cn } from "@seikatsu/ui";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { useDesign } from "@/components/DesignProvider";
import { LensLabel, LensSlot, LensTrack, lensTab } from "@/components/LensTrack";
import { TravelUnderline } from "@/components/TravelUnderline";
import { useIndicator } from "@/hooks/useIndicator";

/** The tapped tab's href while its page loads (Liquid Glass). */
const Shown = createContext<string | null>(null);

/**
 * In-page section tabs (settings sections, Kyuu's views). Liquid Glass: a segmented
 * control whose selection is the kit's glass lens (LensTrack).
 * Classic: a strip on a rule baseline with one travelling underline. Wide sets scroll sideways.
 */
export function PageTabs({
	label,
	fill = false,
	children,
}: {
	label: string;
	/** Phones: the set spans the row, tabs sharing it evenly (a view switcher). */
	fill?: boolean;
	children: React.ReactNode;
}) {
	const glass = useDesign().design === "glass";
	const navRef = useRef<HTMLElement>(null);
	const pathname = usePathname();
	const searchParams = useSearchParams();
	const location = `${pathname}?${searchParams.toString()}`;
	// The tapped tab, until the URL catches up, so the indicator leaves on the tap.
	const [pending, setPending] = useState<{ href: string; from: string } | null>(null);
	const target = pending?.from === location ? pending.href : null;
	// Classic measures the label, so the underline spans the word.
	const tab = target ? `a[href="${CSS.escape(target)}"]` : '[aria-current="page"]';
	const indicator = useIndicator(navRef, `${tab} > span`, `${location}|${target}|${glass}`);

	// A wide set scrolls inside its track; keep the current tab in view.
	useEffect(() => {
		navRef.current
			?.querySelector('[aria-current="page"]')
			?.scrollIntoView({ block: "nearest", inline: "nearest" });
	}, [location]);

	const onClick = (e: React.MouseEvent) => {
		const href = (e.target as HTMLElement).closest("a")?.getAttribute("href");
		if (href) setPending({ href, from: location });
	};

	if (glass) {
		return (
			<Shown.Provider value={target}>
				<LensTrack
					ref={navRef}
					value={target ?? location}
					onClick={onClick}
					aria-label={label}
					className={cn(
						"inline-flex max-w-full overflow-x-auto rounded-full bg-black/[0.05] p-0.5 [scrollbar-width:none] dark:bg-white/[0.08]",
						fill && "max-sm:flex max-sm:w-full max-sm:*:flex-1 max-sm:*:text-center",
					)}
				>
					{children}
				</LensTrack>
			</Shown.Provider>
		);
	}

	return (
		<nav
			ref={navRef}
			onClick={onClick}
			aria-label={label}
			className={cn(
				"relative -mx-4 flex overflow-x-auto border-b border-rule px-1.5 [scrollbar-width:none] sm:-mx-3 sm:px-0",
				fill && "max-sm:*:flex-1 max-sm:*:text-center",
			)}
		>
			{children}
			<TravelUnderline indicator={indicator} />
		</nav>
	);
}

/** Muted at rest; the current tab in ink, over the lens or above the underline. */
export function PageTab({
	href,
	current,
	children,
}: {
	href: string;
	current: boolean;
	children: React.ReactNode;
}) {
	const glass = useDesign().design === "glass";
	const shown = useContext(Shown);
	if (glass) {
		// The tapped tab holds the mark until the URL catches up, so the lens leaves on the tap.
		const lit = shown ? shown === href : current;
		const tab = lensTab(lit);
		return (
			<Link
				href={href}
				prefetch
				aria-current={current ? "page" : undefined}
				className={cn(
					tab,
					"shrink-0 rounded-full px-3 py-1.5 text-sm whitespace-nowrap outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
				)}
			>
				<LensSlot lit={lit} />
				<LensLabel>{children}</LensLabel>
			</Link>
		);
	}
	return (
		<Link
			href={href}
			prefetch
			aria-current={current ? "page" : undefined}
			className={cn(
				"relative shrink-0 px-2.5 py-2.5 text-sm whitespace-nowrap text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring sm:px-3",
				current && "text-foreground",
			)}
		>
			<span>{children}</span>
		</Link>
	);
}
