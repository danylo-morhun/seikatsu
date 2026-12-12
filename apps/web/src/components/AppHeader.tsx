"use client";

import { Add01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button, cn, GlassFill, useIsMobile } from "@seikatsu/ui";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { AppSwitcher, BackToShell } from "@/components/AppSwitcher";
import { useDesign } from "@/components/DesignProvider";
import { ShortcutsButton } from "@/components/KeyboardShortcuts";
import { SectionNav } from "@/components/SectionNav";
import { isShellPage } from "@/components/ShellNav";
import { ThemeToggle } from "@/components/ThemeToggle";
import { requestLogService } from "@/features/aisha/lib/events";
import { CaptureButton } from "@/features/capture/components/CaptureButton";
import { requestAdd } from "@/features/hoshii/lib/events";
import { requestNewHabit } from "@/features/keizoku/lib/events";
import { LazyAddTransactionModal } from "@/features/kuroji/components/LazyAddTransactionModal";
import { buildTabHref, type KurojiTab } from "@/features/kuroji/lib/tabs";
import { CARRY_PARAMS } from "@/features/kyuu/lib/carry-params";
import { requestNewApplication } from "@/features/kyuu/lib/events";
import { OfflinePill } from "@/features/pwa/components/OfflinePill";
import { requestNewCard } from "@/features/seiryu/lib/events";
import { requestNewBook } from "@/features/tsundoku/lib/events";
import { type APPS_CONFIG, getAppForPath } from "@/lib/app-themes";
import { AISHA_TABS, HOSHII_TABS, KEIZOKU_TABS, KYUU_TABS, TSUNDOKU_TABS } from "@/lib/places";

// Kuroji-only controls load on demand so the other apps' shells don't ship the
// form/date-picker code (zod, react-hook-form, react-day-picker).
const DateRangePicker = dynamic(
	() => import("@/features/kuroji/components/DateRangePicker").then((m) => m.DateRangePicker),
	{ loading: () => <div className="h-9 w-32" /> },
);

const KUROJI_TABS: { value: KurojiTab; label: string }[] = [
	{ value: "expense", label: "Expenses" },
	{ value: "accounts", label: "Accounts" },
	{ value: "transactions", label: "Transactions" },
	{ value: "plan", label: "Plan" },
];

// The app's capture: a labelled button on wide screens. Liquid Glass puts it on phones too, an
// accent glyph in the header's glass capsule like iOS Mail's compose (the tab bar holds only
// tabs); Classic leaves it to the phone tab bar's centre button.
const CAPTURE_GLASS =
	"xl:w-auto xl:gap-2 xl:px-3 max-md:bg-transparent max-md:text-primary max-md:shadow-none max-md:hover:bg-surface-2 max-md:active:bg-surface-2 max-md:[&_svg]:size-5 max-md:[&_svg]:stroke-[2]";
const CAPTURE_CLASSIC = "xl:w-auto xl:gap-2 xl:px-3 max-md:hidden";

interface Props {
	workspaceId?: string;
	baseCurrency?: string;
	/** Apps set aside: the switcher leaves them out (unless one is open). */
}

export function AppHeader({ workspaceId, baseCurrency }: Props) {
	const pathname = usePathname();
	const shellPage = isShellPage(pathname);
	const searchParams = useSearchParams();
	const app = getAppForPath(pathname);

	const isSettings = pathname.startsWith("/settings");
	const isKurojiHome = pathname === "/kuroji";
	const isKuroji = pathname.startsWith("/kuroji");
	// A Seiryu board (not a card page): its capture action sits where Kuroji's does.
	const isSeiryuBoard = /^\/seiryu\/[^/]+$/.test(pathname);
	// Tsundoku's library and year carry their tabs, and capture, like Kuroji's overview.
	const isTsundokuHome = TSUNDOKU_TABS.some((t) => t.value === pathname);
	const isTsundoku = pathname === "/tsundoku" || pathname.startsWith("/tsundoku/");
	// Keizoku's three pages carry their tabs; New Habit sits in the header on every Keizoku page.
	const isKeizokuHome = KEIZOKU_TABS.some((t) => t.value === pathname);
	const isKeizoku = pathname === "/keizoku" || pathname.startsWith("/keizoku/");
	// Kyuu's table and stats carry their tabs; New Application sits on every Kyuu page.
	const isKyuuHome = KYUU_TABS.some((t) => t.value === pathname);
	const isKyuu = pathname === "/kyuu" || pathname.startsWith("/kyuu/");
	// Aisha's three pages carry their tabs; Log Service sits on every Aisha page.
	const isAishaHome = AISHA_TABS.some((t) => t.value === pathname);
	const isAisha = pathname === "/aisha" || pathname.startsWith("/aisha/");
	// Hoshii's three pages carry their tabs; Add a Want sits on every Hoshii page.
	const isHoshiiHome = HOSHII_TABS.some((t) => t.value === pathname);
	const isHoshii = pathname === "/hoshii" || pathname.startsWith("/hoshii/");
	const isSectionHome =
		isTsundokuHome || isKeizokuHome || isKyuuHome || isAishaHome || isHoshiiHome;
	// Seiryu's project list names what's open; "· Projects" beside it says nothing new.
	const showPurpose = !isKurojiHome && !isSectionHome && !pathname.startsWith("/seiryu");
	const activeTab = isSectionHome ? pathname : (searchParams.get("tab") as KurojiTab) || "expense";
	// Highlight the clicked tab immediately; the URL catches up when navigation commits.
	const [pendingTab, setPendingTab] = useState<string | null>(null);
	const displayTab = pendingTab ?? activeTab;

	// The page has scrolled under the header (it only sticks with a mouse; see below).
	const [scrolled, setScrolled] = useState(false);
	useEffect(() => {
		const onScroll = () => setScrolled(window.scrollY > 4);
		onScroll();
		window.addEventListener("scroll", onScroll, { passive: true });
		return () => window.removeEventListener("scroll", onScroll);
	}, []);

	useEffect(() => {
		setPendingTab(null);
	}, [activeTab, pathname]);

	const tabs = isKurojiHome
		? KUROJI_TABS.map(({ value, label }) => ({
				value,
				label,
				href: buildTabHref(value, searchParams.toString()),
			}))
		: isTsundokuHome
			? TSUNDOKU_TABS.map(({ value, label }) => ({ value, label, href: value }))
			: isKeizokuHome
				? KEIZOKU_TABS.map(({ value, label }) => ({ value, label, href: value }))
				: isKyuuHome
					? KYUU_TABS.map(({ value, label }) => ({ value, label, href: kyuuTabHref(value) }))
					: isAishaHome
						? AISHA_TABS.map(({ value, label }) => ({ value, label, href: value }))
						: isHoshiiHome
							? HOSHII_TABS.map(({ value, label }) => ({ value, label, href: value }))
							: [];
	const glass = useDesign().design === "glass";
	// Which capsule is drawn: the phone one holds capture too, the wide one only the quiet buttons.
	const isMobile = useIsMobile();

	// The table and Stats share their filters.
	function kyuuTabHref(href: string) {
		const params = new URLSearchParams();
		for (const key of CARRY_PARAMS) {
			const value = searchParams.get(key);
			if (value) params.set(key, value);
		}
		const qs = params.toString();
		return qs ? `${href}?${qs}` : href;
	}

	const CAPTURE = glass ? CAPTURE_GLASS : CAPTURE_CLASSIC;

	return (
		// Solid fill: iOS 26 tints the status bar from it. Not sticky on touch — in the Home
		// Screen app a sticky header under the status bar swallowed every tap on the page below
		// it. Liquid Glass: no hairline on phones; with a mouse it sticks and turns to glass once
		// the page scrolls under it, like a macOS toolbar. Classic: a ruled bar that scrolls away.
		<header
			data-scrolled={scrolled || undefined}
			className={cn(
				"box-content flex h-14 shrink-0 items-center gap-1 bg-background px-2 pt-[env(safe-area-inset-top)] pr-3.5 sm:px-6.5 sm:pr-7.5",
				glass
					? "md:top-0 md:z-30 md:transition-[background-color,box-shadow] md:duration-200 md:pointer-fine:sticky md:data-scrolled:bg-background/70 md:data-scrolled:shadow-[0_1px_0_var(--rule)] md:data-scrolled:backdrop-blur-xl md:data-scrolled:backdrop-saturate-150"
					: "border-b border-border",
			)}
		>
			<div className={cn("flex min-w-0 items-center", glass ? "gap-3" : "gap-1")}>
				{/* Phones: the shell's own pages have its bar below; anywhere else, back to it. */}
				{!shellPage && <BackToShell className="md:hidden max-md:-ml-2" />}
				{app ? (
					<AppSwitcher
						current={app.href as keyof typeof APPS_CONFIG}
						showPurpose={showPurpose}
						className={cn(tabs.length > 0 && "md:max-lg:hidden")}
					/>
				) : (
					<Link
						href={isSettings ? "/settings" : "/"}
						className="flex min-w-0 items-center gap-1.5 px-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
					>
						<span className="truncate">{isSettings ? "Settings" : "seikatsu"}</span>
					</Link>
				)}
			</div>

			{tabs.length > 0 && (
				<SectionNav
					label={`${app?.name ?? ""} sections`}
					sections={tabs}
					current={displayTab}
					onSelect={setPendingTab}
				/>
			)}

			{(app || shellPage) && (
				<div className="ml-auto flex min-w-0 items-center gap-1.5">
					<OfflinePill />
					{/* The plan picks its own month. */}
					{isKuroji && workspaceId && baseCurrency && !(isKurojiHome && activeTab === "plan") && (
						<DateRangePicker />
					)}
					{/* Liquid Glass phones: capture and theme share one glass capsule, like iOS 26 bar buttons. */}
					<div
						data-glass-host={glass ? "" : undefined}
						className={cn(
							"flex items-center",
							glass
								? "max-md:glass max-md:rounded-full max-md:p-0.5 max-md:[&_button]:size-9 max-md:[&_button]:rounded-full md:contents"
								: "contents",
						)}
					>
						{/* The capsule is one body of the kit's glass; its buttons are plain (a button group). */}
						{glass && isMobile && <GlassFill />}
						{isKuroji && workspaceId && baseCurrency && (
							<LazyAddTransactionModal
								workspaceId={workspaceId}
								baseCurrency={baseCurrency}
								shortcut
								trigger={
									<Button size="icon" className={CAPTURE} aria-label="New transaction">
										<HugeiconsIcon icon={Add01Icon} className="h-4 w-4 shrink-0" />
										<span className="hidden xl:inline">New Transaction</span>
									</Button>
								}
							/>
						)}
						{isSeiryuBoard && (
							<Button
								size="icon"
								className={CAPTURE}
								aria-label="New card"
								onClick={requestNewCard}
							>
								<HugeiconsIcon icon={Add01Icon} className="h-4 w-4 shrink-0" />
								<span className="hidden xl:inline">New Card</span>
							</Button>
						)}
						{isTsundoku && (
							<Button
								size="icon"
								className={CAPTURE}
								aria-label="Add book"
								aria-keyshortcuts="N"
								onClick={requestNewBook}
							>
								<HugeiconsIcon icon={Add01Icon} className="h-4 w-4 shrink-0" />
								<span className="hidden xl:inline">Add Book</span>
							</Button>
						)}
						{isKeizoku && (
							<Button
								size="icon"
								className={CAPTURE}
								aria-label="New habit"
								aria-keyshortcuts="N"
								onClick={requestNewHabit}
							>
								<HugeiconsIcon icon={Add01Icon} className="h-4 w-4 shrink-0" />
								<span className="hidden xl:inline">New Habit</span>
							</Button>
						)}
						{isKyuu && (
							<Button
								size="icon"
								className={CAPTURE}
								aria-label="New application"
								aria-keyshortcuts="N"
								onClick={requestNewApplication}
							>
								<HugeiconsIcon icon={Add01Icon} className="h-4 w-4 shrink-0" />
								<span className="hidden xl:inline">New Application</span>
							</Button>
						)}
						{isAisha && (
							<Button
								size="icon"
								className={CAPTURE}
								aria-label="Log service"
								aria-keyshortcuts="N"
								onClick={() => requestLogService()}
							>
								<HugeiconsIcon icon={Add01Icon} className="h-4 w-4 shrink-0" />
								<span className="hidden xl:inline">Log Service</span>
							</Button>
						)}
						{isHoshii && (
							<Button
								size="icon"
								className={CAPTURE}
								aria-label="Add a want"
								aria-keyshortcuts="N"
								onClick={() => requestAdd()}
							>
								<HugeiconsIcon icon={Add01Icon} className="h-4 w-4 shrink-0" />
								<span className="hidden xl:inline">Add a Want</span>
							</Button>
						)}
						{/* Wide screens: the quiet buttons share a capsule; capture stands beside it. */}
						<div
							data-glass-host={glass ? "" : undefined}
							className={cn(
								glass
									? "max-md:contents md:glass md:flex md:items-center md:rounded-full md:p-0.5 md:[&_button]:rounded-full"
									: "contents",
							)}
						>
							{glass && !isMobile && <GlassFill />}
							{/* Phones: the shell's bar carries capture on its own pages. */}
							<CaptureButton className={cn(shellPage && "max-md:hidden")} />
							<ShortcutsButton />
							<ThemeToggle />
						</div>
					</div>
				</div>
			)}
		</header>
	);
}
