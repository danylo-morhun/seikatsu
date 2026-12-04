"use client";

import {
	AiChat02Icon,
	ArrowRight01Icon,
	Calendar03Icon,
	DashboardSquare02Icon,
	Notification03Icon,
	PaintBoardIcon,
	UserCircleIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import { Avatar, cn } from "@seikatsu/ui";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { useModules } from "@/components/ModulesProvider";
import { APPS_CONFIG } from "@/lib/app-themes";
import type { AppHref } from "@/lib/modules";

type Item = {
	href: string;
	label: string;
	/** A shell page's icon; an app's page shows its kanji instead. */
	icon?: IconSvgElement;
	app?: AppHref;
	/** One line on what's inside, on the phone's list. */
	hint?: string;
};

/** The shell's own pages, in groups; the apps that are on follow as their own group. */
const GROUPS: { label: string; items: Item[] }[] = [
	{
		label: "You",
		items: [
			{
				href: "/settings/account",
				label: "Account",
				icon: UserCircleIcon,
				hint: "Profile, email, password, sign-in",
			},
			{
				href: "/settings/appearance",
				label: "Appearance",
				icon: PaintBoardIcon,
				hint: "Liquid Glass or Classic, on this device",
			},
			{
				href: "/settings/notifications",
				label: "Notifications",
				icon: Notification03Icon,
				hint: "What to send, when, and where",
			},
		],
	},
	{
		label: "seikatsu",
		items: [
			{
				href: "/settings/apps",
				label: "Apps and rhythm",
				icon: DashboardSquare02Icon,
				hint: "Which apps and planning features are on",
			},
			{
				href: "/settings/calendar",
				label: "Calendar",
				icon: Calendar03Icon,
				hint: "Google accounts and their calendars",
			},
			{
				href: "/settings/claude",
				label: "Claude",
				icon: AiChat02Icon,
				hint: "Let Claude read and change seikatsu",
			},
		],
	},
];

// Only apps that have a settings page (app/(apps)/settings/<app>); others would 404.
const APPS_WITH_SETTINGS: readonly AppHref[] = [
	"/kuroji",
	"/seiryu",
	"/tsundoku",
	"/keizoku",
	"/kyuu",
	"/aisha",
	"/hoshii",
];

/** Every group, the apps that are on last. */
function useGroups(): { label: string; items: Item[] }[] {
	const on = useModules();
	const apps: Item[] = APPS_WITH_SETTINGS.filter((a) => on.includes(a)).map((a) => ({
		href: `/settings${a}`,
		label: APPS_CONFIG[a].name,
		app: a,
	}));
	return apps.length > 0 ? [...GROUPS, { label: "Apps", items: apps }] : GROUPS;
}

/** The small tile before a page's name: its icon, or the app's kanji in its pigment. */
function Tile({ item, active = false }: { item: Item; active?: boolean }) {
	if (item.app) {
		const app = APPS_CONFIG[item.app];
		return (
			<span
				aria-hidden
				className={cn(
					app.theme,
					"flex size-6 shrink-0 items-center justify-center rounded-[7px] text-xs font-semibold",
					active ? "bg-primary text-primary-foreground" : "bg-primary/12 text-primary",
				)}
			>
				{app.kanji}
			</span>
		);
	}
	return (
		<span
			aria-hidden
			className={cn(
				"flex size-6 shrink-0 items-center justify-center rounded-[7px]",
				active ? "bg-primary text-primary-foreground" : "bg-foreground/8 text-muted-foreground",
			)}
		>
			{item.icon && <HugeiconsIcon icon={item.icon} className="size-3.5" strokeWidth={2} />}
		</span>
	);
}

const isAt = (pathname: string, href: string) =>
	pathname === href || pathname.startsWith(`${href}/`);

/** Desktop: the settings' own column of pages beside the open one, as in System Settings. */
export function SettingsNav({ className }: { className?: string }) {
	const pathname = usePathname();
	const groups = useGroups();
	return (
		<nav aria-label="Settings" className={cn("space-y-5", className)}>
			{groups.map((g) => (
				<div key={g.label}>
					<p className="px-2.5 pb-1.5 text-[11px] font-medium text-muted-foreground">{g.label}</p>
					<ul className="space-y-0.5">
						{g.items.map((item) => {
							const active = isAt(pathname, item.href);
							return (
								<li key={item.href}>
									<Link
										href={item.href}
										prefetch
										aria-current={active ? "page" : undefined}
										className={cn(
											"flex h-9 items-center gap-2.5 rounded-button px-2.5 text-sm outline-none transition-colors duration-150 ease-out focus-visible:ring-2 focus-visible:ring-ring",
											active
												? "bg-foreground/8 font-medium text-foreground"
												: "text-muted-foreground hover:bg-foreground/5 hover:text-foreground",
										)}
									>
										<Tile item={item} active={active} />
										<span className="truncate">{item.label}</span>
									</Link>
								</li>
							);
						})}
					</ul>
				</div>
			))}
		</nav>
	);
}

/**
 * Phones: Settings opens on this list, the way iOS does — who's signed in at the top, then each
 * group of pages; a page opens on its own and the header's "Settings" leads back. A desktop has
 * the list beside every page, so it goes straight to the first one.
 */
export function SettingsIndex({
	user,
}: {
	user: { name: string | null; email: string | null; image: string | null };
}) {
	const groups = useGroups();
	const router = useRouter();
	useEffect(() => {
		const wide = window.matchMedia("(min-width: 768px)");
		if (wide.matches) router.replace("/settings/account");
	}, [router]);

	return (
		<div className="space-y-6 md:hidden">
			<Link
				href="/settings/account"
				prefetch
				className="group-card flex items-center gap-3 py-3! outline-none focus-visible:ring-2 focus-visible:ring-ring"
			>
				<Avatar src={user.image} name={user.name} size="lg" />
				<span className="min-w-0 flex-1">
					<span className="block truncate font-semibold">{user.name ?? "You"}</span>
					<span className="block truncate text-sm text-muted-foreground">{user.email}</span>
				</span>
				<HugeiconsIcon icon={ArrowRight01Icon} className="size-4 text-muted-foreground" />
			</Link>
			{groups.map((g) => (
				<section key={g.label} aria-label={g.label}>
					<h2 className="px-(--head-inset) pb-1.5 text-[11px] font-medium text-muted-foreground">
						{g.label}
					</h2>
					<ul className="group-card inset-group py-0!">
						{g.items.map((item) => (
							<li key={item.href}>
								<Link
									href={item.href}
									prefetch
									className="flex min-h-12 items-center gap-3 py-2.5 outline-none focus-visible:ring-2 focus-visible:ring-ring"
								>
									<Tile item={item} />
									<span className="min-w-0 flex-1">
										<span className="block truncate text-sm">{item.label}</span>
										{item.hint && (
											<span className="block truncate text-xs text-muted-foreground">
												{item.hint}
											</span>
										)}
									</span>
									<HugeiconsIcon
										icon={ArrowRight01Icon}
										className="size-4 shrink-0 text-muted-foreground"
									/>
								</Link>
							</li>
						))}
					</ul>
				</section>
			))}
		</div>
	);
}
