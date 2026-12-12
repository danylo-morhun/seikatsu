import { cn } from "@seikatsu/ui";

const SIZE = {
	/** Rows, Capture, To do. */
	md: "size-7 text-sm",
	/** Menus and the settings list. */
	sm: "size-6 text-xs",
	/** In an icon's place (the phone tab bar): the caller gives the box. */
	icon: "text-xs",
};

/**
 * An app's kanji on a tile of its own pigment: the one seal for rows, menus and tabs, so the same
 * thing always looks the same. `theme` is the app's theme class (it sets the pigment).
 */
export function Seal({
	kanji,
	theme,
	size = "md",
	active = false,
	className,
	style,
}: {
	kanji: string;
	theme?: string;
	size?: keyof typeof SIZE;
	/** The current app: filled pigment instead of a tint. */
	active?: boolean;
	className?: string;
	style?: React.CSSProperties;
}) {
	return (
		<span
			aria-hidden
			className={cn(
				theme,
				"flex shrink-0 items-center justify-center rounded-md font-semibold",
				SIZE[size],
				active ? "bg-primary text-primary-foreground" : "bg-primary/10 text-primary",
				className,
			)}
			style={style}
		>
			{kanji}
		</span>
	);
}
