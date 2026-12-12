"use client";

import {
	type CollisionDetection,
	closestCenter,
	closestCorners,
	DndContext,
	type DragEndEvent,
	type DragOverEvent,
	DragOverlay,
	type DragStartEvent,
	type DropAnimation,
	defaultDropAnimationSideEffects,
	KeyboardSensor,
	MouseSensor,
	pointerWithin,
	TouchSensor,
	type UniqueIdentifier,
	useSensor,
	useSensors,
} from "@dnd-kit/core";
import {
	arrayMove,
	horizontalListSortingStrategy,
	SortableContext,
	sortableKeyboardCoordinates,
} from "@dnd-kit/sortable";
import { Archive01Icon, KanbanIcon, ListViewIcon, Moon02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import {
	Button,
	cn,
	Sheet,
	SheetContent,
	SheetDescription,
	SheetHeader,
	SheetTitle,
} from "@seikatsu/ui";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useId, useMemo, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { ConfirmDelete } from "@/components/ConfirmDelete";
import { ContextArea, openContextMenu } from "@/components/ContextArea";
import { startNavigationProgress } from "@/components/NavigationProgress";
import { NOTE_LINK } from "@/components/SettingsSection";
import { formatShortDate } from "@/features/kuroji/lib/dates";
import { usePendingOps } from "@/features/pwa/lib/use-outbox";
import { deleteCard, restoreCard } from "@/features/seiryu/actions/cards";
import { deleteColumn, reorderColumns, updateColumn } from "@/features/seiryu/actions/columns";
import { createGroup, deleteGroup, updateGroup } from "@/features/seiryu/actions/groups";
import { setCardLabels } from "@/features/seiryu/actions/labels";
import { AddColumnButton } from "@/features/seiryu/components/AddColumnButton";
import { CardList } from "@/features/seiryu/components/CardList";
import { type CardActions, CardMenuItems } from "@/features/seiryu/components/CardMenu";
import { CardSheet } from "@/features/seiryu/components/CardSheet";
import { CopyGroupDialog } from "@/features/seiryu/components/CopyGroupDialog";
import { FilterChips, FilterMenu } from "@/features/seiryu/components/FilterMenu";
import { type GroupProgress, GroupStrip } from "@/features/seiryu/components/GroupStrip";
import { freshCards, KanbanCardOverlay } from "@/features/seiryu/components/KanbanCard";
import { KanbanColumn, KanbanColumnOverlay } from "@/features/seiryu/components/KanbanColumn";
import { NewCardDialog } from "@/features/seiryu/components/NewCardDialog";
import { SelectionBar } from "@/features/seiryu/components/SelectionBar";
import { SettingsArchive } from "@/features/seiryu/components/SettingsArchive";
import { WhoTabs } from "@/features/seiryu/components/WhoTabs";
import type { ArchivedCardRow } from "@/features/seiryu/lib/archive";
import { PRIORITIES } from "@/features/seiryu/lib/constants";
import { NEW_CARD_EVENT, OPEN_ARCHIVE_EVENT } from "@/features/seiryu/lib/events";
import {
	addDays,
	applyFilters,
	type Filters,
	hasFilterParams,
	isLater,
	nextMonday,
	readFilters,
	savedQueryFor,
	writeFilters,
} from "@/features/seiryu/lib/filters";
import { finishCard } from "@/features/seiryu/lib/finish";
import { addCard, placeCard, saveCard, shelveCard } from "@/features/seiryu/lib/offline";
import { overlayCards } from "@/features/seiryu/lib/overlay";
import { type ParsedDue, parseDue } from "@/features/seiryu/lib/parse-due";
import { parseTitle } from "@/features/seiryu/lib/parse-title";
import { type Due, newCardDue, nextDue } from "@/features/seiryu/lib/reminder";
import { readSavedFilters, saveFilters } from "@/features/seiryu/lib/saved-filters";
import { useServerState } from "@/features/seiryu/lib/server-state";
import {
	type CardData,
	type CardFieldUpdates,
	type ColumnData,
	type ColumnUpdates,
	type GroupData,
	isTempId,
	type LabelData,
	withCardUpdates,
} from "@/features/seiryu/lib/types";
import { pageKey } from "@/lib/capture-shortcut";
import { SPRING_SNAP } from "@/lib/motion";
import { generateKeyBetween, generateNKeysBetween } from "@/lib/position";

interface Props {
	project: { id: string; name: string };
	columns: ColumnData[];
	cards: CardData[];
	projectLabels: LabelData[];
	groups: GroupData[];
	/** The user's calendar day (tz cookie), so "overdue" matches on server and client. */
	today: string;
	archived: ArchivedCardRow[];
	/** All archived cards; `archived` holds the newest of them. */
	archivedTotal: number;
}

const byPosition = (a: { position: string }, b: { position: string }) =>
	a.position < b.position ? -1 : 1;

/** Position for a card placed at `index` among `others` (the column without that card). */
function positionAt(others: CardData[], index: number) {
	return generateKeyBetween(others[index - 1]?.position ?? null, others[index]?.position ?? null);
}

// The dropped card springs into its slot; the slot holds until it lands.
const DROP_ANIMATION: DropAnimation = {
	duration: 400,
	easing: SPRING_SNAP,
	sideEffects: defaultDropAnimationSideEffects({ styles: { active: { opacity: "0" } } }),
};

export function KanbanBoard({
	project,
	columns: serverColumns,
	cards: serverCards,
	projectLabels: serverLabels,
	groups: serverGroups,
	today,
	archived,
	archivedTotal,
}: Props) {
	const projectId = project.id;
	// Changes queued offline show until the server has them (lib/overlay.ts).
	const pending = usePendingOps("seiryu.");
	const boardCards = useMemo(
		() => overlayCards(serverCards, pending, projectId),
		[serverCards, pending, projectId],
	);
	// Local copies change optimistically; fresh props from each action's re-render replace
	// them once nothing is in flight (see useServerState).
	const {
		state: columns,
		setState: setColumns,
		track: trackColumns,
		reset: resetColumns,
	} = useServerState(serverColumns);
	const {
		state: cards,
		setState: setCards,
		hold: holdCards,
		track: trackCards,
		reset: resetCards,
	} = useServerState(boardCards);
	const { state: projectLabels, setState: setProjectLabels } = useServerState(serverLabels);
	const {
		state: groups,
		setState: setGroups,
		track: trackGroups,
		reset: resetGroups,
	} = useServerState(serverGroups);
	const sortedGroups = useMemo(() => [...groups].sort(byPosition), [groups]);
	const groupNames = useMemo(() => new Map(groups.map((g) => [g.id, g.name])), [groups]);
	// Latest groups and labels for the add handler, which the memoized columns hold on to.
	const sortingRef = useRef({ groups, labels: projectLabels });
	sortingRef.current = { groups, labels: projectLabels };

	const [activeId, setActiveId] = useState<string | null>(null);
	const [activeType, setActiveType] = useState<"column" | "card" | null>(null);
	const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
	const [sheetOpen, setSheetOpen] = useState(false);
	const [archiveOpen, setArchiveOpen] = useState(false);
	const [filterOpen, setFilterOpen] = useState(false);
	// The card a right-click (or ".") opened the menu for, and the one awaiting delete.
	const [menuCardId, setMenuCardId] = useState<string | null>(null);
	const [deletingCardId, setDeletingCardId] = useState<string | null>(null);
	const [copyingGroupId, setCopyingGroupId] = useState<string | null>(null);
	// Shift- or ⌘-clicked cards: the selection bar acts on them all.
	const [selected, setSelected] = useState<Set<string>>(() => new Set());
	const handleCardSelect = useCallback((cardId: string) => {
		setSelected((prev) => {
			const next = new Set(prev);
			if (next.has(cardId)) next.delete(cardId);
			else next.add(cardId);
			return next;
		});
	}, []);
	const [capture, setCapture] = useState<{ open: boolean }>({
		open: false,
	});

	// Card drag state: where it started, and the hold that keeps fresh props out meanwhile.
	const dragStart = useRef<{
		cards: CardData[];
		columnId: string;
		release: (sync?: boolean) => void;
	} | null>(null);
	// Latest cards for event handlers, so callbacks stay stable for the memoized columns.
	const cardsRef = useRef(cards);
	cardsRef.current = cards;

	// A stable id keeps dnd-kit's aria ids equal on server and client (no hydration mismatch).
	const dndId = useId();
	const router = useRouter();
	const pathname = usePathname();
	const searchParams = useSearchParams();
	const [isFiltering, startFilter] = useTransition();
	const urlFilters = useMemo(() => readFilters(searchParams), [searchParams]);
	// The menu stays open for several quick picks; each builds on the last one, not on a URL
	// that hasn't caught up yet. The URL takes over again once no replace is pending.
	const [filters, setLocalFilters] = useState(urlFilters);
	useEffect(() => {
		if (!isFiltering) setLocalFilters(urlFilters);
	}, [urlFilters, isFiltering]);
	// Arriving on a board with no filters in the link (a cached page, a link from elsewhere):
	// the saved ones come back first. Saving the empty link instead would wipe them. After
	// that, whatever the link shows is what the board reopens with next time.
	const restoredFor = useRef<string | null>(null);
	useEffect(() => {
		if (restoredFor.current !== projectId) {
			restoredFor.current = projectId;
			if (!hasFilterParams(searchParams)) {
				const saved = savedQueryFor(readSavedFilters(), projectId);
				if (saved) {
					const next = new URLSearchParams(saved);
					for (const [key, value] of searchParams) next.append(key, value);
					startFilter(() => router.replace(`${pathname}?${next.toString()}`, { scroll: false }));
					return;
				}
			}
		}
		saveFilters(projectId, urlFilters);
	}, [projectId, urlFilters, searchParams, pathname, router]);
	const filtersRef = useRef(filters);
	filtersRef.current = filters;

	// Board or list, kept in the URL beside the filters (V switches).
	const view = searchParams.get("view") === "list" ? "list" : "board";
	function setView(next: "board" | "list") {
		const params = new URLSearchParams(searchParams.toString());
		if (next === "list") params.set("view", "list");
		else params.delete("view");
		const query = params.toString();
		startFilter(() => router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false }));
	}

	const toggleViewRef = useRef(() => {});
	toggleViewRef.current = () => setView(view === "list" ? "board" : "list");

	function setFilters(next: Filters) {
		setLocalFilters(next);
		const query = writeFilters(searchParams, next).toString();
		startFilter(() => router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false }));
	}

	const filteredCards = useMemo(() => applyFilters(cards, filters, today), [cards, filters, today]);
	const laterCount = useMemo(() => cards.filter((c) => isLater(c, today)).length, [cards, today]);
	// The tabs count under every other filter, so a tab says what it will show.
	const whoCounts = useMemo(() => {
		const rest = applyFilters(cards, { ...filters, assignee: "" }, today);
		const mine = rest.filter((c) => c.assignee === "me").length;
		return { "": rest.length, me: mine, claude: rest.length - mine };
	}, [cards, filters, today]);

	const cardsByColumn = useMemo(() => groupByColumn(filteredCards), [filteredCards]);
	const totalsByColumn = useMemo(() => {
		const totals = new Map<string, number>();
		for (const card of cards) {
			// Cards hidden till later aren't on the board, so they don't count as filtered out.
			if (!filters.later && isLater(card, today)) continue;
			totals.set(card.columnId, (totals.get(card.columnId) ?? 0) + 1);
		}
		return totals;
	}, [cards, filters.later, today]);

	const sortedColumns = useMemo(() => [...columns].sort(byPosition), [columns]);
	const columnIds = useMemo(() => sortedColumns.map((c) => c.id), [sortedColumns]);

	const selectedCard = useMemo(
		() => cards.find((c) => c.id === selectedCardId) ?? null,
		[cards, selectedCardId],
	);

	// N captures (as does the header's New Card button), F opens the filter, V switches board
	// and list, A the archive
	// (or archives the card in focus), "," the settings.
	// A card in focus, or else under the pointer, takes the card keys (the "?" sheet lists them).
	useEffect(() => {
		function onKeyDown(e: KeyboardEvent) {
			const k = pageKey(e);
			if (!k) return;
			if (selectionKeyRef.current(k)) {
				e.preventDefault();
				return;
			}
			if (k === "n") setCapture({ open: true });
			else if (k === "f") setFilterOpen(true);
			else if (k === "v") toggleViewRef.current();
			// A archives the card in focus or under the pointer; with none, opens the archive.
			else if (k === "a") {
				if (!cardKeyRef.current(k)) setArchiveOpen(true);
			} else if (k === ",") {
				startNavigationProgress();
				router.push("/settings/seiryu");
			} else if (!cardKeyRef.current(k)) return;
			e.preventDefault();
		}
		function onRequest() {
			setCapture({ open: true });
		}
		const onArchive = () => setArchiveOpen(true);
		window.addEventListener("keydown", onKeyDown);
		window.addEventListener(NEW_CARD_EVENT, onRequest);
		window.addEventListener(OPEN_ARCHIVE_EVENT, onArchive);
		return () => {
			window.removeEventListener("keydown", onKeyDown);
			window.removeEventListener(NEW_CARD_EVENT, onRequest);
			window.removeEventListener(OPEN_ARCHIVE_EVENT, onArchive);
		};
	}, [router]);

	// Arrows walk a focused tile through the board: up and down its lane, left and right to the
	// nearest tile in the next lane. Off while a card is lifted (the arrows then move it).
	useEffect(() => {
		if (activeId) return;
		function onKeyDown(e: KeyboardEvent) {
			if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
			if (!(e.target instanceof HTMLElement) || !e.target.matches("[data-card-id]")) return;
			const next = neighbourTile(e.target, e.key);
			if (!next) return;
			e.preventDefault();
			next.focus();
			next.scrollIntoView({ block: "nearest", inline: "nearest" });
		}
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [activeId]);

	// Arriving from the bottom nav's add button on another page: open capture, drop the flag.
	const wantsNew = searchParams.get("new") === "1";
	useEffect(() => {
		if (!wantsNew) return;
		setCapture({ open: true });
		const rest = new URLSearchParams(searchParams.toString());
		rest.delete("new");
		const query = rest.toString();
		router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
	}, [wantsNew, searchParams, pathname, router]);

	const handleCardOpen = useCallback((cardId: string) => {
		setSelectedCardId(cardId);
		setSheetOpen(true);
	}, []);

	// A day and time typed into the title go on the card ("Call the garage tomorrow 15:00").
	// `due` comes from the new-card dialog, which shows what it read; undefined: read it here.
	const handleAddCard = useCallback(
		(columnId: string, text: string, due?: ParsedDue | null, groupId?: string | null) => {
			const parsed = due === undefined ? parseDue(text, today) : due;
			// "BW: …", "#label", "!4" sort the card; the board's group takes the rest.
			const sort = parseTitle(parsed?.title ?? text, sortingRef.current);
			const shown = filtersRef.current.group;
			sort.groupId ??= groupId === undefined ? (shown && shown !== "none" ? shown : null) : groupId;
			const title = sort.title;
			const last = cardsRef.current
				.filter((c) => c.columnId === columnId)
				.sort(byPosition)
				.at(-1);
			// The id is made here: a card queued offline is real (openable) at once.
			const id = crypto.randomUUID();
			const tempId = `temp-${id}`;
			freshCards.add(tempId);
			const temp: CardData = {
				id: tempId,
				clientKey: tempId,
				columnId,
				projectId,
				groupId: sort.groupId,
				startOn: null,
				blockedById: null,
				title,
				description: null,
				hasDescription: false,
				priority: sort.priority,
				assignee: sort.assignee ?? "me",
				...(parsed
					? newCardDue(parsed.dueDate, parsed.dueTime)
					: { dueDate: null, dueTime: null, remindMinutes: null }),
				repeatEvery: null,
				repeatUnit: null,
				repeatFromDone: false,
				movedAt: new Date().toISOString(),
				position: generateKeyBetween(last?.position ?? null, null),
				checklistItems: [],
				labels: sortingRef.current.labels.filter((l) => sort.labelIds.includes(l.id)),
			};
			setCards((prev) => [...prev, temp]);

			trackCards(addCard(id, columnId, projectId, title, parsed, sort)).then((result) => {
				if ("error" in result) {
					toast.error(result.error);
					setCards((prev) => prev.filter((c) => c.id !== tempId));
					return;
				}
				setCards((prev) => prev.map((c) => (c.id === tempId ? { ...c, id } : c)));
			});
		},
		[projectId, setCards, trackCards, today],
	);

	const handleUpdateColumn = useCallback(
		(columnId: string, updates: ColumnUpdates) => {
			setColumns((prev) => prev.map((c) => (c.id === columnId ? { ...c, ...updates } : c)));
			trackColumns(updateColumn({ columnId, ...updates })).then((result) => {
				if ("error" in result) {
					toast.error(result.error);
					resetColumns();
				}
			});
		},
		[setColumns, trackColumns, resetColumns],
	);

	const handleDeleteColumn = useCallback(
		async (columnId: string, moveTo?: string) => {
			const result = await trackColumns(trackCards(deleteColumn({ columnId, moveTo })));
			if ("error" in result) {
				toast.error(result.error);
				return;
			}
			setColumns((prev) => prev.filter((c) => c.id !== columnId));
			setCards((prev) => {
				if (!moveTo) return prev.filter((c) => c.columnId !== columnId);
				// Moved cards follow the target's own, in their order, as the server places them.
				const moving = prev.filter((c) => c.columnId === columnId).sort(byPosition);
				const last = prev
					.filter((c) => c.columnId === moveTo)
					.sort(byPosition)
					.at(-1);
				const keys = generateNKeysBetween(last?.position ?? null, null, moving.length);
				const placed = new Map(moving.map((c, i) => [c.id, keys[i] as string]));
				return prev.map((c) => {
					const position = placed.get(c.id);
					return position ? { ...c, columnId: moveTo, position } : c;
				});
			});
		},
		[setColumns, setCards, trackColumns, trackCards],
	);

	function handleCardSave(cardId: string, updates: CardFieldUpdates) {
		const title = cardsRef.current.find((c) => c.id === cardId)?.title ?? "card";
		setCards((prev) => prev.map((c) => (c.id === cardId ? withCardUpdates(c, updates) : c)));
		trackCards(saveCard(cardId, updates.title ?? title, updates)).then((result) => {
			if ("error" in result) {
				toast.error(result.error);
				resetCards();
			}
		});
	}

	// Date, time and reminder hang together (no date: no time), so they save as one.
	function handleCardDue(cardId: string, edit: Partial<Due>) {
		const card = cardsRef.current.find((c) => c.id === cardId);
		if (card) handleCardSave(cardId, nextDue(card, edit));
	}

	// From the sheet's Column picker: to the end of that column.
	function handleCardMove(cardId: string, columnId: string) {
		const last = cardsRef.current
			.filter((c) => c.columnId === columnId && c.id !== cardId)
			.sort(byPosition)
			.at(-1);
		const newPosition = generateKeyBetween(last?.position ?? null, null);
		setCards((prev) =>
			prev.map((c) =>
				c.id === cardId
					? {
							...c,
							columnId,
							position: newPosition,
							...(c.columnId !== columnId && { movedAt: new Date().toISOString() }),
						}
					: c,
			),
		);
		const title = cardsRef.current.find((c) => c.id === cardId)?.title ?? "card";
		trackCards(placeCard(cardId, title, { columnId, position: newPosition })).then((result) => {
			if ("error" in result) {
				toast.error(result.error);
				resetCards();
			}
		});
	}

	async function handleCardDelete(cardId: string) {
		const result = await trackCards(deleteCard({ cardId }));
		if ("error" in result) {
			toast.error(result.error);
			return;
		}
		setSheetOpen(false);
		setCards((prev) => prev.filter((c) => c.id !== cardId));
	}

	// Checklist and label edits save themselves; this only mirrors them on the board.
	function handleCardChange(cardId: string, updates: Partial<CardData>) {
		setCards((prev) => prev.map((c) => (c.id === cardId ? { ...c, ...updates } : c)));
	}

	function handleCardArchive(cardId: string) {
		const card = cardsRef.current.find((c) => c.id === cardId);
		setCards((prev) => prev.filter((c) => c.id !== cardId));
		setSheetOpen(false);
		trackCards(shelveCard(cardId, card?.title ?? "card")).then((result) => {
			if ("error" in result) {
				toast.error(result.error);
				resetCards();
				return;
			}
			// Archiving is one tap away from a slip of the finger: offer the way back.
			toast("Card archived", {
				description: card?.title,
				action: {
					label: "Undo",
					onClick: () => {
						trackCards(restoreCard({ cardId })).then((restored) => {
							if ("error" in restored) toast.error(restored.error);
							else if (card)
								setCards((prev) => [
									...prev,
									{ ...card, columnId: restored.data.columnId, position: restored.data.position },
								]);
						});
					},
				},
			});
		});
	}

	// X, or Done in the menu: to the first finish column, with Undo — the same act as Today's Done.
	const doneColumn = sortedColumns.find((c) => c.isDone);
	function handleCardFinish(cardId: string) {
		const card = cardsRef.current.find((c) => c.id === cardId);
		if (!card || !doneColumn || card.columnId === doneColumn.id) return;
		const from = { columnId: card.columnId, position: card.position };
		const last = cardsRef.current
			.filter((c) => c.columnId === doneColumn.id && c.id !== cardId)
			.sort(byPosition)
			.at(-1);
		const position = generateKeyBetween(last?.position ?? null, null);
		setCards((prev) =>
			prev.map((c) => (c.id === cardId ? { ...c, columnId: doneColumn.id, position } : c)),
		);
		void trackCards(
			finishCard(card, doneColumn.id, from, {
				onFail: resetCards,
				onUndo: (spot) =>
					setCards((prev) => prev.map((c) => (c.id === cardId ? { ...c, ...spot } : c))),
			}),
		);
	}

	function handleColumnAdded(column: ColumnData) {
		setColumns((prev) => [...prev, column]);
	}

	function handleCardLabels(cardId: string, labels: LabelData[]) {
		setCards((prev) => prev.map((c) => (c.id === cardId ? { ...c, labels } : c)));
		trackCards(setCardLabels({ cardId, labelIds: labels.map((l) => l.id) })).then((result) => {
			if ("error" in result) {
				toast.error(result.error);
				resetCards();
			}
		});
	}

	function handleCopyLink(cardId: string) {
		navigator.clipboard.writeText(`${window.location.origin}/seiryu/${projectId}/${cardId}`).then(
			() => toast("Link copied"),
			() => toast.error("Couldn't copy the link"),
		);
	}

	// Groups change at once and save behind; a failure puts the server's back.
	function handleGroupCreate(name: string) {
		if (groups.some((g) => g.name.toLowerCase() === name.toLowerCase())) return;
		const id = crypto.randomUUID();
		const position = generateKeyBetween(sortedGroups.at(-1)?.position ?? null, null);
		setGroups((prev) => [...prev, { id, name, position }]);
		trackGroups(createGroup({ id, projectId, name })).then((result) => {
			if ("error" in result) {
				toast.error(result.error);
				resetGroups();
			}
		});
	}

	function handleGroupRename(groupId: string, name: string) {
		setGroups((prev) => prev.map((g) => (g.id === groupId ? { ...g, name } : g)));
		trackGroups(updateGroup({ groupId, name })).then((result) => {
			if ("error" in result) {
				toast.error(result.error);
				resetGroups();
			}
		});
	}

	function handleGroupDelete(groupId: string) {
		const group = groups.find((g) => g.id === groupId);
		setGroups((prev) => prev.filter((g) => g.id !== groupId));
		setCards((prev) => prev.map((c) => (c.groupId === groupId ? { ...c, groupId: null } : c)));
		if (filters.group === groupId) setFilters({ ...filters, group: "" });
		trackCards(trackGroups(deleteGroup({ groupId }))).then((result) => {
			if ("error" in result) {
				toast.error(result.error);
				resetGroups();
				resetCards();
			} else toast("Group deleted", { description: `${group?.name}: its cards stay on the board` });
		});
	}

	const openCards = useMemo(() => {
		const done = new Set(columns.filter((c) => c.isDone).map((c) => c.id));
		return cards.filter((c) => !done.has(c.columnId) && !isTempId(c.id));
	}, [cards, columns]);

	// Cards still waiting: on a card of this board that isn't finished, or one elsewhere (the
	// server's word for it).
	const waiting = useMemo(() => {
		const done = new Set(columns.filter((c) => c.isDone).map((c) => c.id));
		const byId = new Map(cards.map((c) => [c.id, c]));
		const map = new Map<string, string>();
		for (const card of cards) {
			if (!card.blockedById) continue;
			const local = byId.get(card.blockedById);
			if (local) {
				if (!done.has(local.columnId)) map.set(card.id, local.title);
			} else if (card.blockedBy && !card.blockedBy.done) map.set(card.id, card.blockedBy.title);
		}
		return map;
	}, [cards, columns]);

	// How far along each group is: its cards in a finish column, of all its live cards.
	const groupProgress = useMemo(() => {
		const done = new Set(columns.filter((c) => c.isDone).map((c) => c.id));
		const map = new Map<string, GroupProgress>();
		for (const card of cards) {
			if (!card.groupId) continue;
			const p = map.get(card.groupId) ?? { done: 0, total: 0 };
			p.total += 1;
			if (done.has(card.columnId)) p.done += 1;
			map.set(card.groupId, p);
		}
		return map;
	}, [cards, columns]);

	// "Later": off the board until that day, with Undo; null brings it back.
	function handleCardLater(cardId: string, startOn: string | null) {
		const card = cardsRef.current.find((c) => c.id === cardId);
		if (!card) return;
		const before = card.startOn;
		handleCardSave(cardId, { startOn });
		if (!startOn) return;
		toast("Hidden till later", {
			description: `${card.title} · back ${formatShortDate(startOn, today)}`,
			action: { label: "Undo", onClick: () => handleCardSave(cardId, { startOn: before }) },
		});
	}

	// ── The selection, all at once: one change each, one toast, one Undo where it matters.
	const selectedCards = useMemo(
		() => cards.filter((c) => selected.has(c.id) && !isTempId(c.id)),
		[cards, selected],
	);
	// Cards that left the board (archived, deleted) leave the selection too.
	useEffect(() => {
		if (selectedCards.length !== selected.size)
			setSelected(new Set(selectedCards.map((c) => c.id)));
	}, [selectedCards, selected.size]);
	const clearSelection = () => setSelected(new Set());

	function bulkSave(updates: (card: CardData) => CardFieldUpdates, note: string) {
		const picked = selectedCards;
		for (const card of picked) handleCardSave(card.id, updates(card));
		toast(`${picked.length === 1 ? "1 card" : `${picked.length} cards`} ${note}`);
	}

	function bulkMove(columnId: string) {
		for (const card of selectedCards) handleCardMove(card.id, columnId);
		clearSelection();
	}

	function bulkFinish() {
		if (!doneColumn) return;
		const picked = selectedCards.filter((c) => c.columnId !== doneColumn.id);
		const spots = new Map(
			picked.map((c) => [c.id, { columnId: c.columnId, position: c.position }]),
		);
		for (const card of picked) handleCardMove(card.id, doneColumn.id);
		clearSelection();
		toast(`${picked.length === 1 ? "1 card" : `${picked.length} cards`} done`, {
			action: {
				label: "Undo",
				onClick: () => {
					for (const card of picked) {
						const spot = spots.get(card.id);
						if (!spot) continue;
						setCards((prev) => prev.map((c) => (c.id === card.id ? { ...c, ...spot } : c)));
						void trackCards(placeCard(card.id, card.title, spot));
					}
				},
			},
		});
	}

	function bulkArchive() {
		const picked = selectedCards;
		const ids = new Set(picked.map((c) => c.id));
		setCards((prev) => prev.filter((c) => !ids.has(c.id)));
		clearSelection();
		Promise.all(picked.map((c) => trackCards(shelveCard(c.id, c.title)))).then((results) => {
			const failed = results.find((r) => "error" in r);
			if (failed && "error" in failed) {
				toast.error(failed.error);
				resetCards();
				return;
			}
			toast(`${picked.length === 1 ? "1 card" : `${picked.length} cards`} archived`, {
				action: {
					label: "Undo",
					onClick: () =>
						void Promise.all(picked.map((c) => trackCards(restoreCard({ cardId: c.id })))).then(
							() => setCards((prev) => [...prev, ...picked]),
						),
				},
			});
		});
	}

	const selectionActions = {
		finish: doneColumn ? bulkFinish : undefined,
		move: bulkMove,
		setGroup: (groupId: string | null) =>
			bulkSave(() => ({ groupId }), groupId ? `in ${groupNames.get(groupId)}` : "out of groups"),
		setDue: (when: "today" | "tomorrow" | "week" | null) => {
			const dueDate =
				when === "today"
					? today
					: when === "tomorrow"
						? addDays(today, 1)
						: when === "week"
							? addDays(today, 7)
							: null;
			bulkSave(
				(card) => nextDue(card, { dueDate }),
				dueDate ? `due ${formatShortDate(dueDate, today)}` : "without a date",
			);
		},
		later: () => {
			bulkSave(() => ({ startOn: nextMonday(today) }), "hidden till next week");
			clearSelection();
		},
		archive: bulkArchive,
		clear: clearSelection,
	};

	// X, A and L act on the selection while there is one; Escape drops it.
	const selectionKeyRef = useRef<(key: string) => boolean>(() => false);
	selectionKeyRef.current = (key) => {
		if (selected.size === 0) return false;
		if (key === "x" && doneColumn) bulkFinish();
		else if (key === "a") bulkArchive();
		else if (key === "l") selectionActions.later();
		else return false;
		return true;
	};
	useEffect(() => {
		if (selected.size === 0) return;
		function onKeyDown(e: KeyboardEvent) {
			if (e.key !== "Escape" || document.querySelector("[role=dialog],[role=menu]")) return;
			setSelected(new Set());
		}
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [selected.size]);

	const cardActions: CardActions = {
		open: handleCardOpen,
		copyLink: handleCopyLink,
		move: handleCardMove,
		setPriority: (cardId, priority) => handleCardSave(cardId, { priority }),
		setDueDate: (cardId, dueDate) => handleCardDue(cardId, { dueDate }),
		setLabels: handleCardLabels,
		setGroup: (cardId, groupId) => handleCardSave(cardId, { groupId }),
		setStartOn: handleCardLater,
		finish: doneColumn ? handleCardFinish : undefined,
		archive: handleCardArchive,
		delete: setDeletingCardId,
	};
	const menuCard = menuCardId ? cards.find((c) => c.id === menuCardId) : undefined;
	const deletingCard = deletingCardId ? cards.find((c) => c.id === deletingCardId) : undefined;

	// The card keys, for the tile in focus or else under the pointer; true when one acted.
	// Off while a card is lifted: the keyboard is moving it then.
	const cardKeyRef = useRef<(key: string) => boolean>(() => false);
	cardKeyRef.current = (key) => {
		if (activeId) return false;
		const tile = targetTile();
		const card = tile ? cards.find((c) => c.id === tile.dataset.cardId) : undefined;
		if (!tile || !card || isTempId(card.id)) return false;
		const focused = document.activeElement === tile;

		if (key === "e") handleCardOpen(card.id);
		else if (key === "a") {
			// Focus stays in the lane: on the next card, or the one above.
			const after = focused
				? (neighbourTile(tile, "ArrowDown") ?? neighbourTile(tile, "ArrowUp"))
				: null;
			handleCardArchive(card.id);
			after?.focus();
		} else if (key === "x") handleCardFinish(card.id);
		else if (key === "l") {
			const after = focused
				? (neighbourTile(tile, "ArrowDown") ?? neighbourTile(tile, "ArrowUp"))
				: null;
			handleCardLater(card.id, isLater(card, today) ? null : nextMonday(today));
			after?.focus();
		} else if (key === "t") handleCardDue(card.id, { dueDate: today });
		else if (key === "d") {
			// A day later than it was due, or than today when it's late or has no date.
			const from = card.dueDate && card.dueDate > today ? card.dueDate : today;
			handleCardDue(card.id, { dueDate: addDays(from, 1) });
		} else if (key === "delete") setDeletingCardId(card.id);
		else if (key === ".") openContextMenu(tile);
		else if (key === "0") handleCardSave(card.id, { priority: null });
		else if (/^[1-4]$/.test(key)) {
			handleCardSave(card.id, { priority: PRIORITIES[Number(key) - 1] ?? null });
		} else if (key === "[" || key === "]") {
			const i = sortedColumns.findIndex((c) => c.id === card.columnId);
			const next = sortedColumns[i + (key === "]" ? 1 : -1)];
			if (!next) return true;
			handleCardMove(card.id, next.id);
			// The tile remounts in its new lane (committed by now: keydown renders synchronously).
			if (focused)
				requestAnimationFrame(() => {
					const moved = document.querySelector<HTMLElement>(`[data-card-id="${card.id}"]`);
					moved?.focus();
					moved?.scrollIntoView({ block: "nearest", inline: "nearest" });
				});
		} else return false;
		return true;
	};

	// What a screen reader hears while moving: names and places, not ids.
	const columnsRef = useRef(columns);
	columnsRef.current = columns;
	const accessibility = useMemo(() => {
		const card = (id: UniqueIdentifier) => cardsRef.current.find((c) => c.id === id);
		const column = (id: UniqueIdentifier) => columnsRef.current.find((c) => c.id === id);
		const nameOf = (id: UniqueIdentifier) => {
			const c = card(id);
			if (c) return `card "${c.title}"`;
			const col = column(id);
			return col ? `column "${col.name}"` : "item";
		};
		// A card over a card: that card's column and slot; over a column: that column.
		const placeOf = (activeId: UniqueIdentifier, overId: UniqueIdentifier) => {
			const over = card(overId);
			const columnId = over?.columnId ?? (column(overId) ? (overId as string) : null);
			const col = columnId ? column(columnId) : null;
			if (!col) return "";
			if (!card(activeId)) return `position ${byPositionIndex(columnsRef.current, col.id) + 1}`;
			const lane = cardsRef.current.filter((c) => c.columnId === col.id).sort(byPosition);
			const index = lane.findIndex((c) => c.id === (over ? overId : activeId));
			const slot = index === -1 ? lane.length : index + 1;
			return `"${col.name}", position ${slot} of ${Math.max(lane.length, slot)}`;
		};
		return {
			screenReaderInstructions: {
				draggable:
					"Press Enter to open a card. Press Space to pick it up, the arrow keys to move it, Space again to drop it, or Escape to cancel.",
			},
			announcements: {
				onDragStart: ({ active }: DragStartEvent) => `Picked up ${nameOf(active.id)}.`,
				onDragOver: ({ active, over }: DragOverEvent) =>
					over
						? `${nameOf(active.id)} is over ${placeOf(active.id, over.id)}.`
						: `${nameOf(active.id)} is no longer over a place to drop.`,
				onDragEnd: ({ active, over }: DragEndEvent) =>
					over
						? `Dropped ${nameOf(active.id)} at ${placeOf(active.id, over.id)}.`
						: `Dropped ${nameOf(active.id)} where it was.`,
				onDragCancel: ({ active }: { active: { id: UniqueIdentifier } }) =>
					`Cancelled. ${nameOf(active.id)} is back where it was.`,
			},
		};
	}, []);

	// Mouse drags after 5 px. Touch needs a 250 ms press first, so swipes over cards scroll
	// the column and the board (PointerSensor + touch-action: none blocked scrolling on phones).
	// Space lifts a focused card for the keyboard; arrows move it, Space drops it.
	const sensors = useSensors(
		useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
		useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
		// Enter opens a focused card, so only Space picks it up.
		useSensor(KeyboardSensor, {
			coordinateGetter: sortableKeyboardCoordinates,
			keyboardCodes: { start: ["Space"], cancel: ["Escape"], end: ["Space"] },
		}),
	);

	const activeColumn = activeType === "column" ? columns.find((c) => c.id === activeId) : null;
	const activeCard = activeType === "card" ? cards.find((c) => c.id === activeId) : null;

	// Cards target the column under the pointer, then the nearest card in it. Comparing the
	// dragged card's corners instead flips between two columns near their border.
	const lastOverId = useRef<UniqueIdentifier | null>(null);
	const collisionDetection: CollisionDetection = useCallback((args) => {
		const { active, droppableContainers } = args;
		if (active.data.current?.type === "column") {
			return closestCorners({
				...args,
				droppableContainers: droppableContainers.filter((c) => c.data.current?.type === "column"),
			});
		}
		// The keyboard has no pointer: nearest target wins.
		if (!args.pointerCoordinates) return closestCorners(args);

		const hits = pointerWithin(args);
		const typeOf = (id: UniqueIdentifier) =>
			droppableContainers.find((c) => c.id === id)?.data.current?.type;
		const cardHit = hits.find((h) => typeOf(h.id) === "card");
		const columnHit = hits.find((h) => typeOf(h.id) === "column");

		let overId: UniqueIdentifier | null = cardHit?.id ?? null;
		if (!overId && columnHit) {
			const inColumn = droppableContainers.filter(
				(c) => c.data.current?.type === "card" && c.data.current?.columnId === columnHit.id,
			);
			overId =
				inColumn.length > 0
					? (closestCenter({ ...args, droppableContainers: inColumn })[0]?.id ?? columnHit.id)
					: columnHit.id;
		}
		// Between columns: keep the last target so dropping there doesn't cancel the move.
		if (overId) lastOverId.current = overId;
		return lastOverId.current ? [{ id: lastOverId.current }] : [];
	}, []);

	function handleDragStart(event: DragStartEvent) {
		lastOverId.current = null;
		const type = event.active.data.current?.type ?? null;
		setActiveId(event.active.id as string);
		setActiveType(type);
		if (type === "card") {
			const card = cards.find((c) => c.id === event.active.id);
			if (card) dragStart.current = { cards, columnId: card.columnId, release: holdCards() };
		}
	}

	// Move the card into the column it hovers, so that column opens a gap for it while dragging.
	function handleDragOver({ active, over }: DragOverEvent) {
		if (!over || over.id === active.id || active.data.current?.type !== "card") return;
		const card = cards.find((c) => c.id === active.id);
		if (!card) return;

		const overIsColumn = over.data.current?.type === "column";
		const overColumnId = overIsColumn ? (over.id as string) : over.data.current?.columnId;
		if (!overColumnId || overColumnId === card.columnId) return;

		const target = cards.filter((c) => c.columnId === overColumnId).sort(byPosition);
		let index = target.length;
		if (!overIsColumn) {
			const overIndex = target.findIndex((c) => c.id === over.id);
			const translated = active.rect.current.translated;
			const below = translated && translated.top > over.rect.top + over.rect.height / 2;
			if (overIndex !== -1) index = overIndex + (below ? 1 : 0);
		}
		const position = positionAt(target, index);

		setCards((prev) =>
			prev.map((c) => (c.id === card.id ? { ...c, columnId: overColumnId, position } : c)),
		);
	}

	function handleDragCancel() {
		const start = dragStart.current;
		dragStart.current = null;
		setActiveId(null);
		setActiveType(null);
		if (start) {
			setCards(start.cards);
			start.release(true);
		}
	}

	function handleDragEnd(event: DragEndEvent) {
		const { active, over } = event;
		setActiveId(null);
		setActiveType(null);

		if (active.data.current?.type === "column") {
			if (!over || active.id === over.id) return;
			const oldIdx = sortedColumns.findIndex((c) => c.id === active.id);
			const newIdx = sortedColumns.findIndex((c) => c.id === over.id);
			if (oldIdx === -1 || newIdx === -1 || oldIdx === newIdx) return;

			const reordered = arrayMove(sortedColumns, oldIdx, newIdx);
			const newPosition = generateKeyBetween(
				reordered[newIdx - 1]?.position ?? null,
				reordered[newIdx + 1]?.position ?? null,
			);

			setColumns((prev) =>
				prev.map((c) => (c.id === active.id ? { ...c, position: newPosition } : c)),
			);
			trackColumns(reorderColumns({ columnId: active.id as string, newPosition })).then(
				(result) => {
					if ("error" in result) {
						toast.error(result.error);
						resetColumns();
					}
				},
			);
			return;
		}

		const start = dragStart.current;
		dragStart.current = null;
		if (!start) return;

		const card = cards.find((c) => c.id === active.id);
		if (!card || !over) {
			setCards(start.cards);
			start.release(true);
			return;
		}

		// handleDragOver already put the card in its final column; settle the order inside it.
		let position = card.position;
		const column = cards.filter((c) => c.columnId === card.columnId).sort(byPosition);
		const oldIdx = column.findIndex((c) => c.id === card.id);
		const newIdx = column.findIndex((c) => c.id === over.id);
		if (newIdx !== -1 && newIdx !== oldIdx) {
			const reordered = arrayMove(column, oldIdx, newIdx);
			position = generateKeyBetween(
				reordered[newIdx - 1]?.position ?? null,
				reordered[newIdx + 1]?.position ?? null,
			);
			setCards((prev) => prev.map((c) => (c.id === card.id ? { ...c, position } : c)));
		}

		const original = start.cards.find((c) => c.id === card.id);
		const moved = card.columnId !== start.columnId;
		if (!moved && position === original?.position) {
			start.release(true);
			return;
		}

		const save = placeCard(card.id, card.title, {
			columnId: card.columnId,
			position,
			sameColumn: !moved,
		});
		trackCards(save).then((result) => {
			if ("error" in result) {
				toast.error(result.error);
				resetCards();
			}
		});
		start.release();
	}

	// More lanes past an edge: fade that edge, so the board doesn't look like it ends there.
	const scrollerRef = useRef<HTMLDivElement>(null);
	const [edges, setEdges] = useState({ start: false, end: false });
	const updateEdges = useCallback(() => {
		const el = scrollerRef.current;
		if (!el) return;
		const start = el.scrollLeft > 1;
		const end = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
		setEdges((prev) => (prev.start === start && prev.end === end ? prev : { start, end }));
	}, []);
	useEffect(() => {
		const el = scrollerRef.current;
		if (!el) return;
		updateEdges();
		const observer = new ResizeObserver(updateEdges);
		observer.observe(el);
		for (const child of el.children) observer.observe(child);
		return () => observer.disconnect();
	}, [updateEdges, columns.length]);

	return (
		<div className="flex h-full flex-col">
			<div className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 pt-5 pb-4 sm:px-8">
				<h1 className="min-w-0 max-w-full truncate title-large">{project.name}</h1>
				<div className="flex items-center gap-1.5">
					<div
						role="group"
						aria-label="View"
						className="flex items-center rounded-button border border-(--head-rule) p-0.5"
					>
						{(
							[
								["board", "Board", KanbanIcon],
								["list", "List", ListViewIcon],
							] as const
						).map(([value, label, icon]) => (
							<button
								key={value}
								type="button"
								aria-pressed={view === value}
								aria-keyshortcuts="V"
								onClick={() => setView(value)}
								className={cn(
									"inline-flex h-9 items-center gap-1.5 rounded-button px-2.5 text-xs outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring md:h-7",
									view === value
										? "bg-surface-2 text-foreground"
										: "text-muted-foreground hover:text-foreground",
								)}
							>
								<HugeiconsIcon icon={icon} className="size-3.5" />
								{label}
							</button>
						))}
					</div>
					<FilterMenu
						filters={filters}
						labels={projectLabels}
						groups={sortedGroups}
						today={today}
						onChange={setFilters}
						open={filterOpen}
						onOpenChange={setFilterOpen}
					/>
					<Button
						variant="ghost"
						className="gap-1.5 text-muted-foreground md:h-8 md:px-3"
						aria-keyshortcuts="A"
						onClick={() => setArchiveOpen(true)}
					>
						<HugeiconsIcon icon={Archive01Icon} className="h-4 w-4" />
						Archived
						{archivedTotal > 0 && (
							<span className="font-figures text-xs tabular-nums">{archivedTotal}</span>
						)}
					</Button>
					{(laterCount > 0 || filters.later) && (
						<Button
							variant="ghost"
							aria-pressed={!!filters.later}
							className={cn(
								"gap-1.5 md:h-8 md:px-3",
								filters.later ? "text-primary" : "text-muted-foreground",
							)}
							onClick={() => setFilters({ ...filters, later: !filters.later })}
						>
							<HugeiconsIcon icon={Moon02Icon} className="h-4 w-4" />
							Later
							<span className="font-figures text-xs tabular-nums">{laterCount}</span>
						</Button>
					)}
				</div>
				<div className="flex basis-full flex-wrap items-center gap-x-3 gap-y-2">
					<WhoTabs
						value={filters.assignee ?? ""}
						counts={whoCounts}
						onChange={(assignee) => setFilters({ ...filters, assignee })}
					/>
					<FilterChips
						filters={filters}
						labels={projectLabels}
						groups={sortedGroups}
						today={today}
						onChange={setFilters}
					/>
				</div>
				<div className="basis-full">
					<GroupStrip
						groups={sortedGroups}
						progress={groupProgress}
						active={filters.group}
						onPick={(group) => setFilters({ ...filters, group })}
						onCreate={handleGroupCreate}
						onRename={handleGroupRename}
						onDelete={handleGroupDelete}
						onCopy={setCopyingGroupId}
					/>
				</div>
			</div>

			{view === "list" && sortedColumns.length > 0 ? (
				<CardList
					columns={sortedColumns}
					cardsByColumn={cardsByColumn}
					groupNames={groupNames}
					today={today}
					onOpen={handleCardOpen}
				/>
			) : sortedColumns.length === 0 ? (
				<div className="flex flex-col items-start gap-4 px-4 py-16 sm:px-8">
					<div>
						<p className="font-medium">No columns yet</p>
						<p className="mt-1 text-sm text-muted-foreground">
							Columns are the stages a card moves through, like Todo, Doing and Done.
						</p>
					</div>
					<AddColumnButton projectId={projectId} onColumnAdded={handleColumnAdded} />
				</div>
			) : (
				<DndContext
					id={dndId}
					accessibility={accessibility}
					sensors={sensors}
					collisionDetection={collisionDetection}
					onDragStart={handleDragStart}
					onDragOver={handleDragOver}
					onDragEnd={handleDragEnd}
					onDragCancel={handleDragCancel}
				>
					<SortableContext items={columnIds} strategy={horizontalListSortingStrategy}>
						<div className="relative min-h-0 flex-1">
							<ContextArea
								attr="data-card-id"
								onTarget={(cardId) => {
									if (isTempId(cardId)) return false;
									setMenuCardId(cardId);
									return true;
								}}
								menu={
									menuCard && (
										<CardMenuItems
											card={menuCard}
											columns={sortedColumns}
											projectLabels={projectLabels}
											groups={sortedGroups}
											today={today}
											actions={cardActions}
										/>
									)
								}
							>
								<div
									ref={scrollerRef}
									onScroll={updateEdges}
									className={cn(
										"absolute inset-0 flex snap-x snap-mandatory scroll-px-4 gap-6 overflow-x-auto px-4 pb-28 sm:scroll-px-8 sm:px-8 md:snap-none md:pb-8 [scrollbar-width:thin]",
										EDGE_FADE[`${edges.start ? "s" : ""}${edges.end ? "e" : ""}`],
									)}
								>
									{sortedColumns.map((col, i) => (
										<KanbanColumn
											key={col.id}
											column={col}
											index={i}
											columns={sortedColumns}
											today={today}
											groupNames={groupNames}
											waiting={waiting}
											selected={selected}
											onCardSelect={handleCardSelect}
											cards={cardsByColumn.get(col.id) ?? NO_CARDS}
											total={totalsByColumn.get(col.id) ?? 0}
											onCardOpen={handleCardOpen}
											onAddCard={handleAddCard}
											onUpdate={handleUpdateColumn}
											onDelete={handleDeleteColumn}
										/>
									))}
									<AddColumnButton
										projectId={projectId}
										onColumnAdded={handleColumnAdded}
										className="animate-rise pr-4 sm:pr-8"
									/>
								</div>
							</ContextArea>
						</div>
					</SortableContext>

					<DragOverlay dropAnimation={DROP_ANIMATION}>
						{activeColumn && (
							<KanbanColumnOverlay
								column={activeColumn}
								cardCount={cardsByColumn.get(activeColumn.id)?.length ?? 0}
							/>
						)}
						{activeCard && (
							<KanbanCardOverlay
								card={activeCard}
								today={today}
								group={activeCard.groupId ? groupNames.get(activeCard.groupId) : undefined}
							/>
						)}
					</DragOverlay>
				</DndContext>
			)}

			{selectedCards.length > 0 && (
				<SelectionBar
					count={selectedCards.length}
					columns={sortedColumns}
					groups={sortedGroups}
					actions={selectionActions}
				/>
			)}

			<CopyGroupDialog
				group={groups.find((g) => g.id === copyingGroupId) ?? null}
				firstDue={
					cards
						.filter((c) => c.groupId === copyingGroupId && c.dueDate)
						.map((c) => c.dueDate as string)
						.sort()[0] ?? null
				}
				onOpenChange={(open) => !open && setCopyingGroupId(null)}
				onCopied={(groupId) => setFilters({ ...filters, group: groupId })}
			/>

			<CardSheet
				card={selectedCard}
				open={sheetOpen}
				onOpenChange={setSheetOpen}
				columns={sortedColumns}
				projectLabels={projectLabels}
				groups={sortedGroups}
				candidates={openCards}
				onSave={handleCardSave}
				onMove={handleCardMove}
				onChange={handleCardChange}
				onArchive={handleCardArchive}
				onDelete={handleCardDelete}
				onProjectLabelsChange={setProjectLabels}
				today={today}
			/>

			<Sheet open={archiveOpen} onOpenChange={setArchiveOpen}>
				<SheetContent
					side="right"
					className="w-full gap-0 data-[side=right]:w-full sm:max-w-lg data-[side=right]:sm:max-w-lg"
				>
					<SheetHeader className="px-4 pt-5 sm:px-6">
						<SheetTitle>Archived</SheetTitle>
						<SheetDescription>
							Cards cleared off {project.name}. Restore one to put it back at the end of its column.
						</SheetDescription>
					</SheetHeader>
					<div className="flex-1 overflow-y-auto px-4 pt-2 pb-10 [scrollbar-width:thin] sm:px-6">
						<SettingsArchive cards={archived} today={today} grouped={false} />
						{archivedTotal > archived.length && (
							<p className="mt-4 text-sm text-muted-foreground">
								{archivedTotal - archived.length} older in{" "}
								<Link href="/settings/seiryu" prefetch className={NOTE_LINK}>
									Settings
								</Link>
								.
							</p>
						)}
					</div>
				</SheetContent>
			</Sheet>

			<ConfirmDelete
				open={!!deletingCard}
				onOpenChange={(open) => !open && setDeletingCardId(null)}
				title={`Delete "${deletingCard?.title ?? ""}"?`}
				description="The card, its checklist and labels go for good. This can't be undone."
				onConfirm={() => (deletingCard ? handleCardDelete(deletingCard.id) : undefined)}
			/>

			<NewCardDialog
				open={capture.open}
				onOpenChange={(open) => setCapture((c) => ({ ...c, open }))}
				columns={sortedColumns}
				onAdd={handleAddCard}
				groups={sortedGroups}
				labels={projectLabels}
				defaultGroupId={filters.group && filters.group !== "none" ? filters.group : null}
				today={today}
			/>
		</div>
	);
}

const NO_CARDS: CardData[] = [];

function byPositionIndex(columns: ColumnData[], id: string) {
	return [...columns].sort(byPosition).findIndex((c) => c.id === id);
}

const EDGE_FADE: Record<string, string> = {
	"": "",
	s: "md:[mask-image:linear-gradient(to_right,transparent,#000_3rem)]",
	e: "md:[mask-image:linear-gradient(to_right,#000_calc(100%-3rem),transparent)]",
	se: "md:[mask-image:linear-gradient(to_right,transparent,#000_3rem,#000_calc(100%-3rem),transparent)]",
};

function groupByColumn(cards: CardData[]) {
	const map = new Map<string, CardData[]>();
	for (const card of cards) {
		const list = map.get(card.columnId);
		if (list) list.push(card);
		else map.set(card.columnId, [card]);
	}
	return map;
}

/** The tile the card keys act on: the focused one, else the one under the pointer. */
function targetTile() {
	const focused = document.activeElement;
	if (focused instanceof HTMLElement && focused.matches("[data-card-id]")) return focused;
	return document.querySelector<HTMLElement>("[data-card-id]:hover");
}

/** The tile an arrow key leads to from `tile`, or null at the board's edge. */
function neighbourTile(tile: HTMLElement, key: string): HTMLElement | null {
	const lane = tile.closest<HTMLElement>("[data-lane]");
	if (!lane) return null;
	const tilesOf = (el: Element) => [...el.querySelectorAll<HTMLElement>("[data-card-id]")];
	const own = tilesOf(lane);
	const i = own.indexOf(tile);
	if (key === "ArrowUp") return own[i - 1] ?? null;
	if (key === "ArrowDown") return own[i + 1] ?? null;
	if (key !== "ArrowLeft" && key !== "ArrowRight") return null;

	const lanes = [...document.querySelectorAll<HTMLElement>("[data-lane]")];
	const step = key === "ArrowLeft" ? -1 : 1;
	const top = tile.getBoundingClientRect().top;
	// Skip empty lanes; land on the tile nearest in height.
	for (let j = lanes.indexOf(lane) + step; j >= 0 && j < lanes.length; j += step) {
		const tiles = tilesOf(lanes[j] as HTMLElement);
		if (tiles.length === 0) continue;
		return tiles.reduce((best, t) =>
			Math.abs(t.getBoundingClientRect().top - top) <
			Math.abs(best.getBoundingClientRect().top - top)
				? t
				: best,
		);
	}
	return null;
}
