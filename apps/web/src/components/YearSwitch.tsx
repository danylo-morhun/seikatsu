import { cn } from "@seikatsu/ui";
import Link from "next/link";

/**
 * The years with any activity, newest first; one chip slides under the year shown. With `all`,
 * an All chip leads (the bare path, `year` null) and every year is `?year=`.
 */
export function YearSwitch({
	years,
	year,
	base,
	all = false,
}: {
	years: number[];
	year: number | null;
	/** The page's path: the newest year, or All when there is one. */
	base: string;
	all?: boolean;
}) {
	const chips: (number | null)[] = all ? [null, ...years] : years;
	const index = Math.max(0, chips.indexOf(year));
	return (
		<nav
			aria-label="Year"
			className="relative inline-flex max-w-full overflow-x-auto rounded-button bg-surface p-0.5"
		>
			<span
				aria-hidden
				className="absolute inset-y-0.5 left-0.5 w-14 rounded-button-inset bg-surface-2 shadow-sm transition-transform duration-400 ease-spring-snap motion-reduce:transition-none"
				style={{ transform: `translateX(${index * 100}%)` }}
			/>
			{chips.map((y, i) => (
				<Link
					key={y ?? "all"}
					href={i === 0 ? base : `${base}?year=${y}`}
					prefetch
					aria-current={y === year ? "page" : undefined}
					className={cn(
						"relative w-14 shrink-0 rounded-button-inset py-1 text-center font-figures text-xs font-medium transition-colors",
						y === year ? "text-foreground" : "text-muted-foreground hover:text-foreground",
					)}
				>
					{y ?? "All"}
				</Link>
			))}
		</nav>
	);
}
