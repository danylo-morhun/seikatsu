"use client";

import {
	Calendar03Icon,
	DashboardSquare01Icon,
	KeyboardIcon,
	Logout01Icon,
	Settings02Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import {
	Avatar,
	cn,
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuShortcut,
	DropdownMenuTrigger,
} from "@seikatsu/ui";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, useState } from "react";
import { useDesign } from "@/components/DesignProvider";
import { useModules } from "@/components/ModulesProvider";
import { signOutAction } from "@/features/auth/actions/auth";
import { APPS_CONFIG } from "@/lib/app-themes";
import type { AppHref } from "@/lib/modules";
import { SHORTCUTS_EVENT } from "@/lib/shortcuts";

const isAppHref = (m: string): m is AppHref => m in APPS_CONFIG;

interface User {
	id: string;
	name?: string | null;
	email?: string | null;
	image?: string | null;
}

/**
 * The shell's own places, in the order of the phone's bar: the calendar (the home), every app's
 * widgets, settings. Each app is reached from Apps (and the dock); none has a place here.
 */
export const SHELL = [
	{
		to: "/",
		label: "Calendar",
		icon: Calendar03Icon,
		match: (p: string) => p === "/",
	},
	{
		to: "/apps",
		label: "Apps",
		icon: DashboardSquare01Icon,
		match: (p: string) => p === "/apps",
	},
	{
		to: "/settings",
		label: "Settings",
		icon: Settings02Icon,
		match: (p: string) => p === "/settings" || p.startsWith("/settings/"),
	},
] as const;

/** The dock keeps Settings in its user menu, at the foot. */
const DOCK_PLACES = SHELL.filter((s) => s.to !== "/settings");

/** Room the page leaves at its left edge for the dock (md and up). */
export const DOCK_ROOM = "md:pl-[84px]";

/** Labels appear once the dock has opened, and go at once when it closes. */
const LABEL = cn(
	"min-w-0 truncate whitespace-nowrap text-[13px] opacity-0 -translate-x-1.5",
	"transition-[opacity,transform] duration-100 ease-out motion-reduce:transition-none",
	"group-hover/dock:translate-x-0 group-hover/dock:opacity-100 group-hover/dock:delay-[110ms] group-hover/dock:duration-300",
	"group-has-focus-visible/dock:translate-x-0 group-has-focus-visible/dock:opacity-100",
	"group-data-[open]/dock:translate-x-0 group-data-[open]/dock:opacity-100",
);

/**
 * One dock row: its icon or tile, then its name (shown when the dock opens). The open place is a
 * soft pill in its own colour: around the tile while the dock is closed, across the row when open.
 */
function Row({
	href,
	label,
	active,
	theme,
	children,
}: {
	href: string;
	label: string;
	active: boolean;
	theme?: string;
	children: ReactNode;
}) {
	return (
		<li className={theme}>
			<Link
				href={href}
				prefetch
				aria-label={label}
				aria-current={active ? "page" : undefined}
				className={cn(
					"flex w-full items-center gap-3 rounded-[var(--row-r)] p-1 outline-none transition-colors duration-150",
					"focus-visible:ring-2 focus-visible:ring-ring",
					active
						? theme
							? "bg-primary/18 text-foreground"
							: "bg-foreground/10 text-foreground"
						: "text-sidebar-foreground/75 hover:bg-foreground/6 hover:text-sidebar-foreground",
				)}
			>
				{children}
				<span aria-hidden className={cn(LABEL, active && "font-semibold")}>
					{label}
				</span>
			</Link>
		</li>
	);
}

/**
 * Desktop navigation: a dock floating at the left edge, centred. Calendar and Apps, then each
 * app that's on as a tile in its own colour, then the user's menu. Under the pointer (or keyboard
 * focus) it opens on a spring to show the names. Liquid Glass: a glass capsule with round tiles;
 * Classic: a flat ruled panel with squarer tiles. Phones use the bottom bar.
 *
 * It animates `width`: the dock is fixed and out of the page's flow, so only it lays out again,
 * and a clip would hide the spring's overshoot and the panel's shadow.
 */
export function AppDock({ user }: { user?: User | null }) {
	const pathname = usePathname();
	const { design } = useDesign();
	const glass = design === "glass";
	const on = useModules().filter(isAppHref);
	const [menuOpen, setMenuOpen] = useState(false);

	const tile = cn("flex size-10 shrink-0 items-center justify-center", "rounded-[var(--tile-r)]");
	const rule = <div aria-hidden className="my-2 ml-[22px] h-px w-5 bg-border" />;

	return (
		<nav
			aria-label="Dock"
			data-look={design}
			data-open={menuOpen || undefined}
			className={cn(
				// Concentric corners, from the tile out: each inset (4 px, then 6 px) adds its width.
				"[--row-r:calc(var(--tile-r)+4px)] [--dock-r:calc(var(--tile-r)+10px)] rounded-[var(--dock-r)]",
				"group/dock fixed top-1/2 left-3 z-40 max-h-[calc(100svh-24px)] -translate-y-1/2 overflow-x-hidden overflow-y-auto overscroll-contain p-1.5 [scrollbar-width:none] max-md:hidden",
				// Closing: quick and plain. Opening: a spring, after a beat so passing by doesn't open it.
				"w-[62px] transition-[width] delay-[120ms] duration-300 ease-out motion-reduce:transition-none",
				"hover:w-[204px] hover:delay-[60ms] hover:duration-[600ms] hover:ease-spring",
				"has-focus-visible:w-[204px] data-[open]:w-[204px]",
				glass
					? "glass glass-thick [--tile-r:16px]"
					: "border border-border bg-sidebar shadow-[0_8px_24px_-12px_oklch(0_0_0/45%)] [--tile-r:var(--radius-button)]",
			)}
		>
			<ul className="flex flex-col gap-0.5">
				{DOCK_PLACES.map(({ to, label, icon, match }) => (
					<Row key={to} href={to} label={label} active={match(pathname)}>
						<span className={tile}>
							<HugeiconsIcon icon={icon} className="size-[19px]" />
						</span>
					</Row>
				))}
			</ul>

			{rule}

			<ul className="flex flex-col gap-0.5">
				{on.map((href) => {
					const app = APPS_CONFIG[href];
					return (
						<Row
							key={href}
							href={href}
							label={app.name}
							theme={app.theme}
							active={pathname === href || pathname.startsWith(`${href}/`)}
						>
							<span
								aria-hidden
								className={cn(
									tile,
									"bg-primary font-semibold text-[17px] text-primary-foreground leading-none",
									glass
										? "shadow-[inset_0_1px_0_oklch(1_0_0/22%),0_2px_6px_-2px_oklch(0_0_0/40%)]"
										: "shadow-[inset_0_-1px_0_oklch(0_0_0/18%)]",
								)}
							>
								{app.kanji}
							</span>
						</Row>
					);
				})}
			</ul>

			{rule}

			<DropdownMenu onOpenChange={setMenuOpen}>
				<DropdownMenuTrigger
					aria-label="Account"
					className="flex w-full items-center gap-3 rounded-[var(--row-r)] p-1 text-sidebar-foreground/75 outline-none transition-colors duration-150 hover:bg-foreground/6 hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:bg-foreground/10"
				>
					<span className={tile}>
						<Avatar src={user?.image} name={user?.name} size="sm" />
					</span>
					<span aria-hidden className={LABEL}>
						{user?.name ?? "Account"}
					</span>
				</DropdownMenuTrigger>
				<DropdownMenuContent className="w-60" side="right" align="end" sideOffset={14}>
					<DropdownMenuLabel className="flex items-center gap-2">
						<Avatar src={user?.image} name={user?.name} size="sm" />
						<div className="flex min-w-0 flex-col leading-none">
							<span className="truncate font-medium">{user?.name ?? "User"}</span>
							<span className="truncate font-normal text-muted-foreground text-xs">
								{user?.email ?? ""}
							</span>
						</div>
					</DropdownMenuLabel>
					<DropdownMenuSeparator />
					<DropdownMenuItem asChild>
						<Link href="/settings">
							<HugeiconsIcon icon={Settings02Icon} className="h-4 w-4" />
							Settings
						</Link>
					</DropdownMenuItem>
					<DropdownMenuItem onSelect={() => window.dispatchEvent(new CustomEvent(SHORTCUTS_EVENT))}>
						<HugeiconsIcon icon={KeyboardIcon} className="h-4 w-4" />
						Keyboard shortcuts
						<DropdownMenuShortcut>?</DropdownMenuShortcut>
					</DropdownMenuItem>
					<DropdownMenuSeparator />
					<DropdownMenuItem asChild>
						<form action={signOutAction} className="w-full">
							<button type="submit" className="flex w-full items-center gap-2 text-destructive">
								<HugeiconsIcon icon={Logout01Icon} className="h-4 w-4" />
								Sign out
							</button>
						</form>
					</DropdownMenuItem>
				</DropdownMenuContent>
			</DropdownMenu>
		</nav>
	);
}
