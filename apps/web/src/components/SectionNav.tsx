"use client";

import { cn } from "@seikatsu/ui";
import Link from "next/link";
import { useRef } from "react";
import { useDesign } from "@/components/DesignProvider";
import { LensLabel, LensMark, LensTrack, lensTab } from "@/components/LensTrack";
import { TravelUnderline } from "@/components/TravelUnderline";
import { useIndicator } from "@/hooks/useIndicator";

export interface Section {
	value: string;
	label: string;
	href: string;
}

interface Props {
	label: string;
	sections: Section[];
	current: string;
	onSelect: (value: string) => void;
}

/**
 * The header's section switcher. Liquid Glass: a segmented control whose selection is the kit's
 * glass lens (LensTrack). Classic: tabs on the header's baseline with one travelling
 * underline.
 */
export function SectionNav(props: Props) {
	return useDesign().design === "glass" ? <Segmented {...props} /> : <Underlined {...props} />;
}

function Segmented({ label, sections, current, onSelect }: Props) {
	return (
		<LensTrack
			value={current}
			aria-label={label}
			className="ml-1 hidden h-9 shrink-0 rounded-full bg-black/[0.05] p-0.5 md:flex lg:ml-3 dark:bg-white/[0.08]"
		>
			{sections.map(({ value, label: text, href }) => {
				const active = current === value;
				const tab = lensTab(active);
				return (
					<Link
						key={value}
						href={href}
						prefetch
						role={tab.role}
						aria-selected={tab["aria-selected"]}
						aria-current={active ? "page" : undefined}
						onClick={() => onSelect(value)}
						className={cn(
							tab.className,
							"flex items-center justify-center rounded-full px-3 text-sm font-medium whitespace-nowrap outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring lg:px-4",
						)}
					>
						{active && <LensMark />}
						<LensLabel>{text}</LensLabel>
					</Link>
				);
			})}
		</LensTrack>
	);
}

function Underlined({ label, sections, current, onSelect }: Props) {
	const navRef = useRef<HTMLElement>(null);
	// One underline that travels between tabs, so the eye follows where you went.
	const underline = useIndicator(navRef, `[data-tab="${current}"] > span`, current);
	return (
		<nav
			ref={navRef}
			aria-label={label}
			className="relative ml-3 hidden h-full shrink-0 items-stretch md:flex lg:ml-5"
		>
			<TravelUnderline indicator={underline} />
			{sections.map(({ value, label: text, href }) => {
				const active = current === value;
				return (
					<Link
						key={value}
						href={href}
						prefetch
						data-tab={value}
						aria-current={active ? "page" : undefined}
						onClick={() => onSelect(value)}
						className={cn(
							"group relative flex items-center px-1 text-sm font-medium whitespace-nowrap outline-none transition-colors",
							active ? "text-foreground" : "text-muted-foreground hover:text-foreground",
						)}
					>
						<span className="rounded-md px-2.5 py-1.5 transition-colors group-hover:bg-surface-2 group-focus-visible:ring-2 group-focus-visible:ring-ring">
							{text}
						</span>
					</Link>
				);
			})}
		</nav>
	);
}
