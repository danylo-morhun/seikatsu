// One look for every menu: dropdown, context menu, select, and the app's own lists that act
// as menus (searchable pickers). It is macOS's menu: rows highlight in the accent with white
// text, checkmarks sit at the left for anything picked (a radio's too, no dot), a submenu row
// ends in a chevron and opens on hover, section headers are small grey text, separators are
// inset hairlines. Change a menu's look here, never in one menu.

/** The pane: glass (or Classic's solid) with a fade only — no growth from a corner. */
export const MENU_PANE =
	"z-50 min-w-[8rem] overflow-hidden rounded-menu p-1.5 text-popover-foreground data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0 data-[state=open]:duration-150 data-[state=closed]:duration-100 data-[state=open]:ease-out data-[state=closed]:ease-out";

/** A row, without its highlight (for lists that highlight by their own state). */
export const MENU_ROW =
	"relative flex min-h-8 cursor-pointer select-none items-center gap-2 rounded-md px-2 py-1.5 text-sm outline-none data-[disabled]:pointer-events-none data-[disabled]:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 [&>svg:first-child]:mr-0";

/**
 * The highlight: accent fill, white text, and anything quiet inside turns white too (a
 * shortcut, a hint, an icon). For a row whose highlight is its own state, add it as a class.
 */
export const MENU_ROW_ON = "bg-primary text-primary-foreground **:text-primary-foreground";

/** A Radix row: highlighted while the pointer or keys are on it, and a submenu row while its submenu is open (as macOS keeps it). */
export const MENU_ITEM = `${MENU_ROW} data-[highlighted]:bg-primary data-[highlighted]:text-primary-foreground data-[highlighted]:**:text-primary-foreground data-[state=open]:bg-primary data-[state=open]:text-primary-foreground data-[state=open]:**:text-primary-foreground`;

/** A row that can be picked: room at the left for its checkmark. */
export const MENU_ITEM_PICK = `${MENU_ITEM} pl-8`;

/** Where the checkmark sits in a pickable row. */
export const MENU_CHECK = "absolute left-2 flex size-4 items-center justify-center";

/** A section's name: small grey text, as macOS heads a menu's group. */
export const MENU_LABEL = "px-2 pt-2 pb-1 text-xs font-medium text-muted-foreground";

/** Between groups: a hairline inset from the pane's edges. */
export const MENU_SEPARATOR = "mx-2 my-1 h-px bg-border";

/** A key at a row's end. */
export const MENU_SHORTCUT = "ml-auto pl-4 text-xs tracking-widest text-muted-foreground";
