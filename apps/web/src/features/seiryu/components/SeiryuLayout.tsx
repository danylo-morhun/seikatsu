"use client";

import { Target02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { cn } from "@seikatsu/ui";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import {
	ClaudeLogo,
	type SeiryuUser,
	SeiryuUserProvider,
} from "@/features/seiryu/components/AssigneeAvatar";
import type { ProjectSummary } from "@/features/seiryu/components/ProjectDialog";
import { ProjectList } from "@/features/seiryu/components/ProjectList";
import { SeiryuNavTabs } from "@/features/seiryu/components/SeiryuNavTabs";
import type { SidebarCards } from "@/features/seiryu/lib/sidebar-counts";
import { rememberAppEntry } from "@/lib/app-entry";

type Project = ProjectSummary & { position: string };

interface Props {
	projects: Project[];
	/** Open cards, slim: the project list counts them under each board's filters. */
	sidebarCards: SidebarCards;
	/** Claude's open cards, beside its queue. */
	claudeCount: number;
	user: SeiryuUser;
	children: React.ReactNode;
}

const NAV =
	"flex h-9 items-center gap-2 rounded-md px-2 text-sm outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring";

/** Focus, Claude's queue and the projects on the left from 768px (a quiet list, no box); the board fills the rest. */
export function SeiryuLayout({ projects, sidebarCards, claudeCount, user, children }: Props) {
	const pathname = usePathname();
	const searchParams = useSearchParams();
	const onFocus = pathname === "/seiryu";
	const claudeQueue = onFocus && searchParams.get("assignee") === "claude";
	// /seiryu/<projectId>/... → second segment
	const activeProjectId = pathname.split("/")[2] || undefined;
	const activeProject = projects.find((p) => p.id === activeProjectId);

	useEffect(() => {
		if (activeProject) rememberAppEntry("/seiryu", `/seiryu/${activeProject.id}`);
	}, [activeProject]);

	return (
		<SeiryuUserProvider user={user}>
			<div className="flex h-[calc(100dvh-3.5rem-env(safe-area-inset-top))] overflow-hidden md:h-[calc(100dvh-3.5rem)]">
				<aside className="hidden w-68 shrink-0 overflow-y-auto border-r border-(--head-rule) pt-8 pr-3 pb-8 pl-8 md:block [scrollbar-width:thin]">
					<div className="mb-4 flex flex-col gap-0.5">
						<Link
							href="/seiryu"
							prefetch
							aria-current={onFocus && !claudeQueue ? "page" : undefined}
							className={cn(
								NAV,
								onFocus && !claudeQueue
									? "bg-primary/15 text-primary"
									: "text-muted-foreground hover:bg-surface hover:text-foreground",
							)}
						>
							<HugeiconsIcon icon={Target02Icon} className="h-4 w-4" />
							Focus
						</Link>
						<Link
							href="/seiryu?assignee=claude"
							prefetch
							aria-current={claudeQueue ? "page" : undefined}
							className={cn(
								NAV,
								claudeQueue
									? "bg-primary/15 text-primary"
									: "text-muted-foreground hover:bg-surface hover:text-foreground",
							)}
						>
							<ClaudeLogo />
							<span className="flex-1">Claude's queue</span>
							{claudeCount > 0 && (
								<span className="text-xs tabular-nums text-muted-foreground">
									{claudeCount}
									<span className="sr-only"> open cards</span>
								</span>
							)}
						</Link>
					</div>
					<ProjectList
						projects={projects}
						activeProjectId={activeProjectId}
						sidebarCards={sidebarCards}
					/>
				</aside>
				<div className="flex min-w-0 flex-1 flex-col overflow-hidden">{children}</div>
				<SeiryuNavTabs projects={projects} sidebarCards={sidebarCards} />
			</div>
		</SeiryuUserProvider>
	);
}
