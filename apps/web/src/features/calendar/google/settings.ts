// Server-only: what Settings → Calendar shows about the connected Google accounts.

import { asc, db, eq, googleAccounts, googleCalendars } from "@seikatsu/db";

export type GoogleCalendarRow = {
	id: string;
	name: string;
	color: string | null;
	shown: boolean;
	own: boolean;
	writable: boolean;
};

export type GoogleAccountRow = {
	id: string;
	email: string;
	/** Holds seikatsu's own calendar. */
	mirror: boolean;
	lastSyncedAt: Date | null;
	lastError: string | null;
	calendars: GoogleCalendarRow[];
};

/** Every connected account, oldest first, each with its calendars. */
export async function readGoogleSettings(workspaceId: string): Promise<GoogleAccountRow[]> {
	const [accounts, calendars] = await Promise.all([
		db
			.select()
			.from(googleAccounts)
			.where(eq(googleAccounts.workspaceId, workspaceId))
			.orderBy(asc(googleAccounts.createdAt)),
		db
			.select({
				accountId: googleCalendars.accountId,
				id: googleCalendars.id,
				name: googleCalendars.name,
				color: googleCalendars.color,
				shown: googleCalendars.shown,
				own: googleCalendars.own,
				writable: googleCalendars.writable,
			})
			.from(googleCalendars)
			.where(eq(googleCalendars.workspaceId, workspaceId))
			.orderBy(asc(googleCalendars.own), asc(googleCalendars.name)),
	]);
	return accounts.map((a) => ({
		id: a.id,
		email: a.email,
		mirror: a.mirror,
		lastSyncedAt: a.lastSyncedAt,
		lastError: a.lastError,
		calendars: calendars.filter((c) => c.accountId === a.id).map(({ accountId: _, ...c }) => c),
	}));
}
