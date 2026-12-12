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
	Tooltip,
	TooltipContent,
	TooltipProvider,
	TooltipTrigger,
} from "@seikatsu/ui";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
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

/** One dock slot: a name on hover, and the open one marked by a dot at the outer edge. */
function Slot({
	label,
	active,
	children,
}: {
	label: string;
	active: boolean;
	children: ReactNode;
}) {
	return (
		<Tooltip>
			<TooltipTrigger asChild>
				<li className="relative">
					{active && (
						<span
							aria-hidden
							className="-left-[9px] absolute top-1/2 size-1 -translate-y-1/2 rounded-full bg-foreground"
						/>
					)}
					{children}
				</li>
			</TooltipTrigger>
			<TooltipContent side="right" sideOffset={12}>
				{label}
			</TooltipContent>
		</Tooltip>
	);
}

/**
 * Desktop navigation: a dock floating at the left edge, centred. Calendar and Apps, then each
 * app that's on as a tile in its own colour, then the user's menu. Liquid Glass: a glass capsule
 * with round tiles; Classic: a flat ruled panel with squarer tiles. Phones use the bottom bar.
 */
export function AppDock({ user }: { user?: User | null }) {
	const pathname = usePathname();
	const { design } = useDesign();
	const glass = design === "glass";
	const on = useModules().filter(isAppHref);

	const tile = cn(
		"flex size-10 items-center justify-center transition-transform duration-150 ease-out active:scale-[0.94]",
		"focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
		glass ? "rounded-[12px]" : "rounded-[7px]",
	);

	return (
		<TooltipProvider delayDuration={150}>
			<nav
				aria-label="Dock"
				className={cn(
					"fixed top-1/2 left-3 z-40 max-h-[calc(100svh-24px)] -translate-y-1/2 overflow-y-auto overscroll-contain px-2 py-2.5 [scrollbar-width:none] max-md:hidden",
					glass
						? "glass glass-thick rounded-[26px]"
						: "rounded-group border border-border bg-sidebar shadow-[0_8px_24px_-12px_oklch(0_0_0/45%)]",
				)}
			>
				<ul className="flex flex-col items-center gap-1.5">
					{DOCK_PLACES.map(({ to, label, icon, match }) => {
						const active = match(pathname);
						return (
							<Slot key={to} label={label} active={active}>
								<Link
									href={to}
									prefetch
									aria-label={label}
									aria-current={active ? "page" : undefined}
									className={cn(
										tile,
										"text-sidebar-foreground/80 hover:bg-foreground/8 hover:text-sidebar-foreground",
										active && "bg-foreground/10 text-sidebar-foreground",
									)}
								>
									<HugeiconsIcon icon={icon} className="size-[19px]" />
								</Link>
							</Slot>
						);
					})}
				</ul>

				<div aria-hidden className="mx-auto my-2.5 h-px w-5 bg-border" />

				<ul className="flex flex-col items-center gap-1.5">
					{on.map((href) => {
						const app = APPS_CONFIG[href];
						const active = pathname === href || pathname.startsWith(`${href}/`);
						return (
							<Slot key={href} label={app.name} active={active}>
								<Link
									href={href}
									prefetch
									aria-label={app.name}
									aria-current={active ? "page" : undefined}
									className={cn(
										tile,
										app.theme,
										"bg-primary font-semibold text-[17px] text-primary-foreground leading-none",
										glass
											? "shadow-[inset_0_1px_0_oklch(1_0_0/22%),0_2px_6px_-2px_oklch(0_0_0/40%)]"
											: "shadow-[inset_0_-1px_0_oklch(0_0_0/18%)]",
									)}
								>
									<span aria-hidden>{app.kanji}</span>
								</Link>
							</Slot>
						);
					})}
				</ul>

				<div aria-hidden className="mx-auto my-2.5 h-px w-5 bg-border" />

				<DropdownMenu>
					<DropdownMenuTrigger
						aria-label="Account"
						className={cn(tile, "mx-auto hover:bg-foreground/8")}
					>
						<Avatar src={user?.image} name={user?.name} size="sm" />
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
						<DropdownMenuItem
							onSelect={() => window.dispatchEvent(new CustomEvent(SHORTCUTS_EVENT))}
						>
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
		</TooltipProvider>
	);
}
