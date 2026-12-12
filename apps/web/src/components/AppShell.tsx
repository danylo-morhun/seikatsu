"use client";

import { cn, SidebarProvider } from "@seikatsu/ui";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { AppDock, DOCK_ROOM } from "@/components/AppDock";
import { AppHeader } from "@/components/AppHeader";
import { DesignProvider } from "@/components/DesignProvider";
import { KeyboardShortcuts } from "@/components/KeyboardShortcuts";
import { ModulesProvider } from "@/components/ModulesProvider";
import { ShellNav } from "@/components/ShellNav";
import { LaunchTiming } from "@/features/pwa/components/LaunchTiming";
import { OfflineWarmup } from "@/features/pwa/components/OfflineWarmup";
import { APP_THEMES, getThemeForPath } from "@/lib/app-themes";
import type { Design } from "@/lib/design";
import type { ModuleHref } from "@/lib/modules";

const ALL_THEMES = Object.values(APP_THEMES);

interface User {
	id: string;
	name?: string | null;
	email?: string | null;
	image?: string | null;
}

interface Props {
	modules: ModuleHref[];
	workspaceId?: string;
	baseCurrency?: string;
	sidebarDefaultOpen?: boolean;
	design: Design;
	user?: User | null;
	children: React.ReactNode;
}

export function AppShell({
	modules,
	workspaceId,
	baseCurrency,
	sidebarDefaultOpen = true,
	design,
	user,
	children,
}: Props) {
	const pathname = usePathname();
	const theme = getThemeForPath(pathname);

	// Apply theme to body so portaled elements (Dialog, Popover etc.) get themed
	useEffect(() => {
		document.body.classList.remove(...ALL_THEMES);
		if (theme) document.body.classList.add(theme);
		return () => {
			document.body.classList.remove(...ALL_THEMES);
		};
	}, [theme]);

	// A Radix menu or sheet closed by navigating away can unmount without handing the page back:
	// body keeps `pointer-events: none` and nothing on the new page takes a tap. Once the route
	// has settled (closing layers finish their exit) with no layer open, give it back.
	useEffect(() => {
		const timer = setTimeout(() => {
			const layerOpen = document.querySelector(
				'[data-state="open"]:is([role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"])',
			);
			if (!layerOpen && document.body.style.pointerEvents === "none") {
				document.body.style.pointerEvents = "";
			}
		}, 500);
		return () => clearTimeout(timer);
	}, [pathname]);

	return (
		<DesignProvider initial={design}>
			<ModulesProvider on={modules}>
				<SidebarProvider defaultOpen={sidebarDefaultOpen} className={theme}>
					<AppDock user={user} />
					<main
						className={cn(
							"relative flex min-h-svh w-full min-w-0 flex-1 flex-col overflow-x-clip bg-background",
							DOCK_ROOM,
						)}
					>
						<AppHeader workspaceId={workspaceId} baseCurrency={baseCurrency} />
						{children}
					</main>
					<ShellNav />
					<KeyboardShortcuts />
					<OfflineWarmup />
					<LaunchTiming />
				</SidebarProvider>
			</ModulesProvider>
		</DesignProvider>
	);
}
