"use server";

// The connected Google accounts, from Settings and the calendar: show or hide their calendars,
// sync now, disconnect one; change or delete an event in one of their calendars (online only).

import {
	and,
	asc,
	db,
	eq,
	googleAccounts,
	googleCalendars,
	googleEvents,
	googleMirror,
} from "@seikatsu/db";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { calendarApi, revoke, tokenFor } from "@/features/calendar/google/api";
import { renewChannels, stopChannels } from "@/features/calendar/google/channels";
import { fromGoogle } from "@/features/calendar/google/map";
import { syncGoogle } from "@/features/calendar/google/sync";
import { revalidateShell } from "@/lib/revalidate";
import { unseal } from "@/lib/seal";
import { requireWorkspace } from "@/lib/session";
import { getUserTimeZone } from "@/lib/timezone";

type Result = { error: string } | { success: true };

async function accountOf(workspaceId: string, id: string) {
	const [account] = await db
		.select()
		.from(googleAccounts)
		.where(and(eq(googleAccounts.id, id), eq(googleAccounts.workspaceId, workspaceId)));
	return account ?? null;
}

function refresh() {
	revalidatePath("/settings/calendar");
	revalidatePath("/");
}

/** Reads every account's Google now (and notes the zone the user is in). */
export async function syncNow(): Promise<Result> {
	const ws = await requireWorkspace();
	const linked = await db
		.update(googleAccounts)
		.set({ timeZone: await getUserTimeZone() })
		.where(eq(googleAccounts.workspaceId, ws.id))
		.returning({ id: googleAccounts.id });
	if (linked.length === 0) return { error: "No Google account connected" };
	await syncGoogle(ws.id);
	const failed = await db
		.select({ email: googleAccounts.email, error: googleAccounts.lastError })
		.from(googleAccounts)
		.where(eq(googleAccounts.workspaceId, ws.id));
	refresh();
	const bad = failed.find((a) => a.error);
	return bad ? { error: `${bad.email}: ${bad.error}` } : { success: true };
}

const shownSchema = z.object({ id: z.uuid(), shown: z.boolean() });

export async function setCalendarShown(input: z.input<typeof shownSchema>): Promise<Result> {
	const ws = await requireWorkspace();
	const parsed = shownSchema.safeParse(input);
	if (!parsed.success) return { error: "Calendar not found" };
	const updated = await db
		.update(googleCalendars)
		.set({ shown: parsed.data.shown })
		.where(
			and(
				eq(googleCalendars.id, parsed.data.id),
				eq(googleCalendars.workspaceId, ws.id),
				eq(googleCalendars.own, false),
			),
		)
		.returning({ id: googleCalendars.id });
	if (updated.length === 0) return { error: "Calendar not found" };
	if (!parsed.data.shown)
		await db.delete(googleEvents).where(eq(googleEvents.calendarId, parsed.data.id));
	after(async () => {
		await syncGoogle(ws.id);
		await renewChannels(ws.id).catch(() => undefined);
	});
	refresh();
	return { success: true };
}

const accountSchema = z.object({ id: z.uuid() });

/**
 * Lets one account go: Google's grant revoked, everything kept from it deleted. Its
 * "seikatsu" calendar stays in Google with what's in it; when it held seikatsu's rows, the
 * oldest account left takes them over (a "seikatsu" calendar is made there on the next sync).
 */
export async function disconnectGoogle(input: z.input<typeof accountSchema>): Promise<Result> {
	const ws = await requireWorkspace();
	const parsed = accountSchema.safeParse(input);
	if (!parsed.success) return { error: "Account not found" };
	const account = await accountOf(ws.id, parsed.data.id);
	if (!account) return { success: true };
	try {
		await stopChannels(account.id, await tokenFor(account));
	} catch {
		// The grant may be gone already.
	}
	await revoke(unseal(account.refreshToken));
	const heir = await db.transaction(async (tx) => {
		await tx.delete(googleAccounts).where(eq(googleAccounts.id, account.id));
		if (!account.mirror) return null;
		await tx.delete(googleMirror).where(eq(googleMirror.workspaceId, ws.id));
		const [next] = await tx
			.select({ id: googleAccounts.id })
			.from(googleAccounts)
			.where(eq(googleAccounts.workspaceId, ws.id))
			.orderBy(asc(googleAccounts.createdAt))
			.limit(1);
		if (next)
			await tx.update(googleAccounts).set({ mirror: true }).where(eq(googleAccounts.id, next.id));
		return next ?? null;
	});
	if (heir)
		after(async () => {
			await syncGoogle(ws.id);
			await renewChannels(ws.id).catch(() => undefined);
		});
	refresh();
	revalidateShell();
	return { success: true };
}

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const googleEventSchema = z.object({
	calendarId: z.uuid(),
	googleId: z.string().min(1).max(1024),
	title: z.string().trim().min(1, "Name the event").max(500),
	date: day,
	endDate: day.nullable(),
	startTime: time.nullable(),
	endTime: time.nullable(),
	note: z.string().max(8000).nullable(),
});

/** A calendar of the user's they can change, with the account it comes through. */
async function writableCalendar(workspaceId: string, id: string) {
	const [row] = await db
		.select({ calendar: googleCalendars, account: googleAccounts })
		.from(googleCalendars)
		.innerJoin(googleAccounts, eq(googleAccounts.id, googleCalendars.accountId))
		.where(and(eq(googleCalendars.id, id), eq(googleCalendars.workspaceId, workspaceId)));
	return row?.calendar.writable ? row : null;
}

const hourAfter = (t: string) => {
	const [h, m] = t.split(":").map(Number);
	const end = Math.min(23 * 60 + 59, h * 60 + m + 60);
	return `${String(Math.floor(end / 60)).padStart(2, "0")}:${String(end % 60).padStart(2, "0")}`;
};
const nextDay = (d: string) => {
	const x = new Date(`${d}T00:00:00Z`);
	x.setUTCDate(x.getUTCDate() + 1);
	return x.toISOString().slice(0, 10);
};

/** Changes an event in one of the user's Google calendars (a repeating one: that day only). */
export async function saveGoogleEvent(input: z.input<typeof googleEventSchema>): Promise<Result> {
	const ws = await requireWorkspace();
	const parsed = googleEventSchema.safeParse(input);
	if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Can't save that" };
	const e = parsed.data;
	const found = await writableCalendar(ws.id, e.calendarId);
	if (!found) return { error: "That calendar can't be changed from here" };
	const { calendar, account } = found;
	const last = e.endDate && e.endDate > e.date ? e.endDate : e.date;
	const tz = account.timeZone;
	try {
		const api = calendarApi(await tokenFor(account));
		const written = await api.patch(calendar.googleId, e.googleId, {
			summary: e.title,
			description: e.note ?? "",
			start: e.startTime
				? { dateTime: `${e.date}T${e.startTime}:00`, timeZone: tz }
				: { date: e.date },
			end: e.startTime
				? {
						dateTime: `${last}T${e.endTime && e.endTime > e.startTime ? e.endTime : hourAfter(e.startTime)}:00`,
						timeZone: tz,
					}
				: { date: nextDay(last) },
		});
		const row = fromGoogle(written, tz);
		if (row)
			await db
				.update(googleEvents)
				.set(row)
				.where(
					and(eq(googleEvents.calendarId, calendar.id), eq(googleEvents.googleId, e.googleId)),
				);
	} catch (err) {
		return { error: err instanceof Error ? err.message : "Google didn't take the change" };
	}
	revalidateShell();
	return { success: true };
}

const deleteSchema = z.object({ calendarId: z.uuid(), googleId: z.string().min(1).max(1024) });

export async function deleteGoogleEvent(input: z.input<typeof deleteSchema>): Promise<Result> {
	const ws = await requireWorkspace();
	const parsed = deleteSchema.safeParse(input);
	if (!parsed.success) return { error: "Event not found" };
	const found = await writableCalendar(ws.id, parsed.data.calendarId);
	if (!found) return { error: "That calendar can't be changed from here" };
	const { calendar, account } = found;
	try {
		const api = calendarApi(await tokenFor(account));
		await api.remove(calendar.googleId, parsed.data.googleId);
	} catch (err) {
		return { error: err instanceof Error ? err.message : "Google didn't delete it" };
	}
	await db
		.delete(googleEvents)
		.where(
			and(
				eq(googleEvents.calendarId, calendar.id),
				eq(googleEvents.googleId, parsed.data.googleId),
			),
		);
	revalidateShell();
	return { success: true };
}
