// Read-side queries for the home's Today view: one small summary per app. Not a "use server"
// module — import only from server components. Each summary fails alone, so one app's error
// leaves the rest of the day readable, and each tile streams in as soon as its own is ready.

import {
	aishaVehicles,
	and,
	asc,
	db,
	eq,
	hoshiiItems,
	inArray,
	isNotNull,
	isNull,
	kyuuApplications,
	lte,
	seiryuCards,
	seiryuColumns,
	seiryuProjects,
	tsundokuBooks,
} from "@seikatsu/db";
import { cache } from "react";
import { getCar as getAishaCar, getCurrentVehicle } from "@/features/aisha/actions/data";
import { getHoshii } from "@/features/hoshii/actions/data";
import { getHabits as getAllHabits } from "@/features/keizoku/actions/habits";
import { getDueToday } from "@/features/keizoku/actions/logs";
import { getBalances } from "@/features/kuroji/actions/balances";
import { hasAnyTransactions } from "@/features/kuroji/actions/data";
import { getTaxMonths, getTaxSettings } from "@/features/kuroji/actions/tax-data";
import { displayBalance, rollupRoots } from "@/features/kuroji/lib/balance";
import { getGhostDue, getViewCounts } from "@/features/kyuu/actions/applications";
import { getProjects } from "@/features/seiryu/actions/projects";
import { getBooks } from "@/features/tsundoku/actions/books";
import type { APPS_CONFIG } from "@/lib/app-themes";
import type { Workspace } from "@/lib/session";

async function safely<T>(load: () => Promise<T>): Promise<T | null> {
	try {
		return await load();
	} catch (error) {
		console.error("[home] summary failed", error);
		return null;
	}
}

export type MoneyToday = {
	currency: string;
	netWorth: number;
	spentThisMonth: number;
	spentToday: number;
};

type Balances = Awaited<ReturnType<typeof getBalances>>;

function totalOf(balances: Balances, type: string, skipOpening = false) {
	return rollupRoots(balances)
		.filter((b) => b.type === type && !b.hidden && (!skipOpening || b.name !== "Opening Balance"))
		.reduce((acc, b) => acc + Number(b.balance), 0);
}

/** Net worth today and what the month and the day have cost, as Kuroji's overview counts them. */
async function getMoney(ws: Workspace, today: string): Promise<MoneyToday> {
	const [month, day, taxSettings] = await Promise.all([
		getBalances(ws.id, `${today.slice(0, 7)}-01`, today),
		getBalances(ws.id, today, today),
		getTaxSettings(ws.id),
	]);
	// Paying tax isn't spending there either.
	const taxes = await getTaxMonths(taxSettings, `${today.slice(0, 7)}-01`, today);
	const taxesToday = taxes.length > 0 ? await getTaxMonths(taxSettings, today, today) : [];
	const paid = (months: typeof taxes) => months.reduce((s, m) => s + m.paid, 0);
	return {
		currency: ws.baseCurrency,
		netWorth:
			totalOf(month, "ASSET") - displayBalance("LIABILITY", totalOf(month, "LIABILITY", true)),
		spentThisMonth: displayBalance("EXPENSE", totalOf(month, "EXPENSE")) - paid(taxes),
		spentToday: displayBalance("EXPENSE", totalOf(day, "EXPENSE")) - paid(taxesToday),
	};
}

export type HabitToday = {
	id: string;
	name: string;
	emoji: string;
	done: boolean;
	/** Today holds a note or photo: clearing it asks first, as in Keizoku. */
	kept: boolean;
	/** Keizoku's time of day: where it sits on Today's timeline. */
	timeOfDay: "morning" | "anytime" | "evening";
};

async function getHabits(): Promise<{ today: string; habits: HabitToday[] }> {
	const due = await getDueToday();
	return {
		today: due[0]?.today ?? "",
		habits: due.map(({ habit, done, kept }) => ({
			id: habit.id,
			name: habit.name,
			emoji: habit.emoji,
			done,
			kept,
			timeOfDay: habit.timeOfDay,
		})),
	};
}

export type BookToday = {
	id: string;
	title: string;
	authors: string[];
	currentPage: number;
	pageCount: number | null;
	daysToFinish: number | null;
};

/** Books being read, the one read most recently started first. */
function readingNow(books: Awaited<ReturnType<typeof getBooks>>): BookToday[] {
	return books
		.filter((b) => b.status === "reading")
		.sort((a, b) => (b.startedAt ?? "").localeCompare(a.startedAt ?? ""))
		.map((b) => ({
			id: b.id,
			title: b.title,
			authors: b.authors ?? [],
			currentPage: b.currentPage,
			pageCount: b.pageCount,
			daysToFinish: b.daysToFinish,
		}));
}

export type JobsToday = {
	toSend: number;
	waiting: number;
	ghostDue: number;
	/** The applications quiet long enough to close as ghosted. */
	ghostIds: string[];
	active: number;
	total: number;
};

async function getJobs(): Promise<JobsToday> {
	const [counts, ghost] = await Promise.all([getViewCounts(), getGhostDue()]);
	return {
		toSend: counts.queue,
		waiting: counts.waiting,
		ghostDue: ghost.length,
		ghostIds: ghost,
		active: counts.active,
		total: counts.all + counts.archived,
	};
}

export type CardToday = {
	id: string;
	title: string;
	dueDate: string;
	/** "HH:MM" when it's due at a time. */
	dueTime: string | null;
	projectId: string;
	projectName: string;
	/** Where it is now, so Done can be undone. */
	columnId: string;
	position: string;
	/** Where "done" moves it: the project's finish column, if it has one. */
	doneColumnId: string | null;
};

/** Each project's first finish column. */
async function doneColumns(projectIds: string[]): Promise<Map<string, string>> {
	if (projectIds.length === 0) return new Map();
	const rows = await db
		.select({ id: seiryuColumns.id, projectId: seiryuColumns.projectId })
		.from(seiryuColumns)
		.where(and(inArray(seiryuColumns.projectId, projectIds), eq(seiryuColumns.isDone, true)))
		.orderBy(asc(seiryuColumns.position));
	const first = new Map<string, string>();
	for (const c of rows) if (!first.has(c.projectId)) first.set(c.projectId, c.id);
	return first;
}

/** Open cards due today or earlier, oldest deadline first. */
export async function getCardsDue(ws: Workspace, today: string): Promise<CardToday[]> {
	const cards = await db
		.select({
			id: seiryuCards.id,
			title: seiryuCards.title,
			dueDate: seiryuCards.dueDate,
			dueTime: seiryuCards.dueTime,
			columnId: seiryuCards.columnId,
			position: seiryuCards.position,
			projectId: seiryuProjects.id,
			projectName: seiryuProjects.name,
		})
		.from(seiryuCards)
		.innerJoin(seiryuColumns, eq(seiryuCards.columnId, seiryuColumns.id))
		.innerJoin(seiryuProjects, eq(seiryuCards.projectId, seiryuProjects.id))
		.where(
			and(
				eq(seiryuProjects.workspaceId, ws.id),
				isNull(seiryuProjects.archivedAt),
				isNull(seiryuCards.archivedAt),
				eq(seiryuColumns.isDone, false),
				isNotNull(seiryuCards.dueDate),
				lte(seiryuCards.dueDate, today),
				// Claude's cards are picked up through MCP, never the user's day.
				eq(seiryuCards.assignee, "me"),
			),
		)
		.orderBy(asc(seiryuCards.dueDate), asc(seiryuCards.dueTime));
	const done = await doneColumns([...new Set(cards.map((c) => c.projectId))]);
	return cards.map((c) => ({
		...c,
		dueDate: c.dueDate ?? today,
		dueTime: c.dueTime?.slice(0, 5) ?? null,
		doneColumnId: done.get(c.projectId) ?? null,
	}));
}

type CarEntry = {
	name: string;
	status: "ok" | "soon" | "overdue" | "unknown";
	kmLeft: number | null;
	daysLeft: number | null;
	/** Its estimated day (maintenance) or expiry (document), when known. */
	when: string | null;
};

export type CarToday = {
	vehicleId: string;
	name: string;
	currentKm: number;
	/** The head of Aisha's queue, for the Now line. */
	next: CarEntry | null;
	/** Everything overdue or soon, most urgent first — Aisha's own Due group. */
	due: CarEntry[];
};

/** What the car needs: Aisha's queue for the workspace's first car. No session. */
export async function readCar(workspaceId: string, today: string): Promise<CarToday | null> {
	const [vehicle] = await db
		.select()
		.from(aishaVehicles)
		.where(eq(aishaVehicles.workspaceId, workspaceId))
		.orderBy(asc(aishaVehicles.createdAt))
		.limit(1);
	if (!vehicle) return null;
	const car = await getAishaCar(vehicle, today);
	const entry = (q: (typeof car.queue.due)[number]): CarEntry =>
		q.entry.kind === "item"
			? {
					name: q.entry.item.name,
					status: q.status,
					kmLeft: q.entry.item.due.kmLeft,
					daysLeft: q.entry.item.due.daysLeft,
					when: q.when,
				}
			: {
					name: q.entry.doc.name,
					status: q.status,
					kmLeft: null,
					daysLeft: q.entry.doc.daysLeft,
					when: q.when,
				};
	const head = car.queue.due[0] ?? car.queue.later[0];
	return {
		vehicleId: vehicle.id,
		name: `${vehicle.make} ${vehicle.model}`,
		currentKm: car.currentKm,
		next: head ? entry(head) : null,
		due: car.queue.due.map(entry),
	};
}

async function getCar(today: string): Promise<CarToday | null> {
	const vehicle = await getCurrentVehicle();
	return vehicle ? readCar(vehicle.workspaceId, today) : null;
}

export type WantsToday = {
	decide: number;
	/** The cooled wants, oldest first; `base` is the price in `currency` (null if unknown). */
	toDecide: { id: string; title: string; base: number | null }[];
	currency: string;
	canBuy: number;
	/** The first want in the Plan the piggy fully covers. */
	nextBuy: string | null;
	plan: number;
	cooling: number;
	total: number;
};

/** What Hoshii waits on: cooled wants to decide, and what the piggy can already buy. */
export async function getWants(ws: Workspace, today: string): Promise<WantsToday> {
	const { queue, items, piggy } = await getHoshii(ws, today);
	const ready = piggy ? queue.plan.filter((p) => p.share != null && p.share >= 1) : [];
	return {
		decide: queue.decide.length,
		toDecide: queue.decide.map(({ id, title, base }) => ({ id, title, base })),
		currency: ws.baseCurrency,
		canBuy: ready.length,
		nextBuy: ready[0]?.item.title ?? null,
		plan: queue.plan.length,
		cooling: queue.cooling.length,
		total: items.length,
	};
}

/** Whether each app holds anything yet; null when that couldn't be read. An empty app waits
 * on the home's start list instead of showing a tile of dashes. Cheap existence checks, so the
 * page knows its tiles before any summary is ready. */
export type Started = Record<keyof typeof APPS_CONFIG, boolean | null>;

/** Whether the workspace has a row in this table. */
function hasRows(table: typeof tsundokuBooks | typeof kyuuApplications | typeof hoshiiItems) {
	return (ws: Workspace) =>
		db
			.select({ id: table.id })
			.from(table)
			.where(eq(table.workspaceId, ws.id))
			.limit(1)
			.then((rows) => rows.length > 0);
}

export async function getStarted(ws: Workspace): Promise<Started> {
	const [kuroji, seiryu, tsundoku, keizoku, kyuu, aisha, hoshii] = await Promise.all([
		safely(() => hasAnyTransactions(ws.id)),
		safely(() => getProjects().then((list) => list.length > 0)),
		safely(() => hasRows(tsundokuBooks)(ws)),
		safely(() => getAllHabits().then((list) => list.length > 0)),
		safely(() => hasRows(kyuuApplications)(ws)),
		safely(() => getCurrentVehicle().then(Boolean)),
		safely(() => hasRows(hoshiiItems)(ws)),
	]);
	return {
		"/kuroji": kuroji,
		"/seiryu": seiryu,
		"/tsundoku": tsundoku,
		"/keizoku": keizoku,
		"/kyuu": kyuu,
		"/aisha": aisha,
		"/hoshii": hoshii,
	};
}

// One load per request: a tile and the header's "what's waiting" line share each summary.
export const loadMoney = cache((ws: Workspace, today: string) => safely(() => getMoney(ws, today)));
export const loadHabits = cache(() => safely(getHabits));
export const loadReading = cache(() => safely(() => getBooks().then(readingNow)));
export const loadJobs = cache(() => safely(getJobs));
export const loadCards = cache((ws: Workspace, today: string) =>
	safely(() => getCardsDue(ws, today)),
);
export const loadCar = cache((today: string) => safely(() => getCar(today)));
export const loadWants = cache((ws: Workspace, today: string) => safely(() => getWants(ws, today)));
