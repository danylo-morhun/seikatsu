import { Tick02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import { cn } from "@seikatsu/ui";

/**
 * A row's one action, the same in every app: a 22px round check as in Reminders (40px to tap
 * through ::before). Open: a ring that takes the pigment and shows its icon on hover. Done: the
 * pigment, the tick drawn in. `ready` rings it in the pigment at rest (a want the piggy covers).
 */
export function CheckCircle({
	label,
	onClick,
	done = false,
	toggle = false,
	ready = false,
	icon = Tick02Icon,
	shortcut = "X",
	disabled,
	className,
}: {
	label: string;
	onClick: () => void;
	done?: boolean;
	/** It switches on and off (a habit's day), so it reports pressed; otherwise it's an action. */
	toggle?: boolean;
	ready?: boolean;
	/** What the action does when it isn't a plain "done" (renew: a refresh arrow). */
	icon?: IconSvgElement;
	shortcut?: string;
	disabled?: boolean;
	className?: string;
}) {
	return (
		<button
			type="button"
			aria-pressed={toggle ? done : undefined}
			aria-label={label}
			aria-keyshortcuts={shortcut}
			onClick={onClick}
			disabled={disabled}
			className={cn(
				"group/check relative flex size-[22px] shrink-0 items-center justify-center rounded-full outline-none before:absolute before:-inset-[9px] before:content-[''] focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40",
				className,
			)}
		>
			<span
				aria-hidden
				className={cn(
					"flex size-[22px] items-center justify-center rounded-full transition-[background-color,box-shadow,color,transform] duration-150 ease-out group-active/check:scale-[0.94]",
					done
						? "bg-primary text-primary-foreground"
						: cn(
								"group-hover/check:bg-primary/10 group-hover/check:text-primary group-hover/check:shadow-[inset_0_0_0_1.5px_var(--primary)]",
								ready
									? "text-primary shadow-[inset_0_0_0_1.5px_var(--primary)]"
									: "text-transparent shadow-[inset_0_0_0_1.5px_color-mix(in_oklch,var(--muted-foreground)_60%,transparent)]",
							),
				)}
			>
				{done ? (
					<svg
						viewBox="0 0 12 12"
						className="size-3"
						fill="none"
						stroke="currentColor"
						strokeWidth="1.75"
						strokeLinecap="round"
						strokeLinejoin="round"
					>
						<path
							d="M2 6l3 3 5-5"
							pathLength={1}
							className="[stroke-dasharray:1] animate-[check-draw_240ms_var(--ease-out)_backwards] motion-reduce:animate-none"
						/>
					</svg>
				) : (
					<HugeiconsIcon icon={icon} className="size-3" strokeWidth={2} />
				)}
			</span>
		</button>
	);
}
