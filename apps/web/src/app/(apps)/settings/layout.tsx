import { cn } from "@seikatsu/ui";
import { PAGE_WIDTH } from "@/components/Page";
import { SettingsNav } from "@/components/SettingsNav";

/**
 * Settings, as in System Settings: on a desktop its pages in a column at left, the open one
 * beside it; on a phone the list is its own page (/settings) and each page opens full width.
 */
export default function SettingsLayout({ children }: { children: React.ReactNode }) {
	return (
		<div className="h-full overflow-y-auto [scrollbar-gutter:stable]">
			<div className={cn("flex gap-10 px-4 sm:px-8 lg:gap-14", PAGE_WIDTH.reading)}>
				<SettingsNav className="sticky top-0 w-52 shrink-0 self-start pt-8 pb-8 max-md:hidden" />
				{/* The page's entrance (PageEnter) slides up 8px; clip it so the shift never
				    makes the column scrollable for a moment. */}
				<div className="min-w-0 flex-1 overflow-y-clip">{children}</div>
			</div>
		</div>
	);
}
