import { z } from "zod";
import {
	createApplication,
	getApplication,
	getApplicationsPage,
	getStats,
	getViewCounts,
	patchApplication,
} from "@/features/kyuu/actions/applications";
import { getOwnedEvent } from "@/features/kyuu/actions/guard";
import {
	deleteEvent,
	logEvent,
	setArchived,
	setStatus,
	updateEvent,
} from "@/features/kyuu/actions/progress";
import { KYUU_VIEWS } from "@/features/kyuu/lib/kyuu-schemas";
import { EVENT_KINDS, STATUSES } from "@/features/kyuu/lib/stages";
import { day } from "./shell";
import { tool } from "./types";

const id = z.uuid();
const hhmm = z.string().regex(/^\d{2}:\d{2}$/);

export const kyuuTools = [
	tool({
		name: "kyuu_applications",
		title: "Kyuu applications",
		description:
			"Job applications, 50 per page, newest first. Views: all, queue (not sent), waiting (sent, no answer), active (screening/interview/offer), closed, archived. Filters: q (company/role), source, from/to (date applied). Each row: status, next booked call, how long it's been waiting. `counts` = rows per view.",
		input: {
			view: z.enum(KYUU_VIEWS).default("all"),
			q: z.string().max(200).optional(),
			source: z.string().max(100).optional(),
			from: day.optional(),
			to: day.optional(),
			sort: z.enum(["date", "company", "status"]).default("date"),
			page: z.number().int().min(0).default(0),
		},
		run: async ({ sort, page, ...filters }) => {
			const [res, counts] = await Promise.all([
				getApplicationsPage(filters, { sort, dir: sort === "date" ? "desc" : "asc", page }),
				getViewCounts(),
			]);
			return {
				counts,
				total: res.total,
				page,
				rows: res.rows.map(({ notes, jobUrl, applyMethod, ...r }) => ({
					...r,
					notes: notes && notes.length > 200 ? `${notes.slice(0, 200)}…` : notes,
				})),
			};
		},
	}),
	tool({
		name: "kyuu_application",
		title: "Kyuu application",
		description:
			"One application with its event timeline (screenings, interviews, follow-ups, answers), contact, salary, fit verdict. `full` adds the job description and cover letter (long).",
		input: { applicationId: id, full: z.boolean().default(false) },
		run: async ({ applicationId, full }) => {
			const res = await getApplication(applicationId);
			if ("error" in res) return res;
			const { jobDescription, coverLetter, resumeFileUrl, ...rest } = res.data;
			return full ? { ...rest, jobDescription, coverLetter } : rest;
		},
	}),
	tool({
		name: "kyuu_stats",
		title: "Kyuu stats",
		description:
			"Funnel and response stats for the job search (optionally a date range of applying).",
		input: { from: day.optional(), to: day.optional() },
		run: ({ from, to }) => getStats({ view: "all", from, to }),
	}),
	tool({
		name: "kyuu_set_status",
		title: "Set an application's status",
		description: `Move an application to a status (${STATUSES.join(", ")}). Reaching a stage logs it as an event dated today, as in the app.`,
		input: { applicationId: id, status: z.enum(STATUSES) },
		write: true,
		idempotent: true,
		run: ({ applicationId, status }) => setStatus(applicationId, status),
	}),
	tool({
		name: "kyuu_log_event",
		title: "Log an application event",
		description: `Add an event to an application's timeline: ${EVENT_KINDS.join(", ")}. A booked call gets its date (and HH:MM time); the status follows, as in the app. Pass a fresh requestId (uuid) so a retry lands once.`,
		input: {
			applicationId: id,
			kind: z.enum(EVENT_KINDS),
			date: day.nullable().default(null),
			time: hhmm.nullable().default(null),
			note: z.string().max(2000).nullable().default(null),
			requestId: id.optional(),
		},
		write: true,
		idempotent: true,
		run: ({ applicationId, requestId, ...event }) =>
			logEvent(applicationId, { id: requestId, ...event }),
	}),
	tool({
		name: "kyuu_archive",
		title: "Archive an application",
		description: "Archive (or unarchive) an application.",
		input: { applicationId: id, archived: z.boolean().default(true) },
		write: true,
		idempotent: true,
		run: ({ applicationId, archived }) => setArchived(applicationId, archived),
	}),
	tool({
		name: "kyuu_create_application",
		title: "Add an application",
		description: `Adds a job application (one the user sent, or a new role at a company already listed: a separate row per role). Status defaults to applied; a later stage (${STATUSES.join(", ")}) is logged on its timeline. dateApplied defaults to today. Look for it with kyuu_applications first: a second call makes a second row.`,
		input: {
			company: z.string().min(1).max(200),
			role: z.string().min(1).max(300),
			status: z.enum(STATUSES).default("applied"),
			dateApplied: day.optional(),
			jobUrl: z.url().optional(),
			source: z.string().max(100).optional(),
			contact: z.string().max(500).optional(),
			salary: z.string().max(200).optional(),
			location: z.string().max(200).optional(),
			notes: z.string().max(10_000).optional(),
		},
		write: true,
		run: ({ dateApplied, ...data }, { today }) =>
			createApplication({ ...data, dateApplied: dateApplied ?? today }),
	}),
	tool({
		name: "kyuu_update_application",
		title: "Change an application",
		description:
			"Changes an application's fields by id. Only the fields given change; null clears an optional one. Status: kyuu_set_status.",
		input: {
			applicationId: id,
			company: z.string().min(1).max(200).optional(),
			role: z.string().min(1).max(300).optional(),
			jobUrl: z.url().nullable().optional(),
			source: z.string().max(100).nullable().optional(),
			dateApplied: day.optional(),
			contact: z.string().max(500).nullable().optional(),
			location: z.string().max(200).nullable().optional(),
			country: z.string().length(2).nullable().optional(),
			salary: z.string().max(200).nullable().optional(),
			notes: z.string().max(10_000).nullable().optional(),
		},
		write: true,
		idempotent: true,
		run: ({ applicationId, ...patch }) =>
			patchApplication(
				applicationId,
				Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)),
			),
	}),
	tool({
		name: "kyuu_update_event",
		title: "Change an application event",
		description:
			"Moves an event (id from kyuu_application) to another day or time, or changes its note. Only the fields given change; null clears. Its kind stays: delete it and log another to change that.",
		input: {
			eventId: id,
			date: day.nullable().optional(),
			time: hhmm.nullable().optional(),
			note: z.string().max(2000).nullable().optional(),
		},
		write: true,
		idempotent: true,
		run: async ({ eventId, ...patch }) => {
			const event = await getOwnedEvent(eventId);
			if (!event) return { error: "Event not found" };
			const date = patch.date === undefined ? event.date : patch.date;
			const time = patch.time === undefined ? (event.time?.slice(0, 5) ?? null) : patch.time;
			return updateEvent(eventId, {
				date,
				time: date ? time : null,
				note: patch.note === undefined ? event.note : patch.note,
			});
		},
	}),
	tool({
		name: "kyuu_delete_event",
		title: "Delete an application event",
		description:
			"Removes an event (id from kyuu_application) from its timeline, e.g. one the mail sync put on the wrong application. The status stays: set it with kyuu_set_status if it should change.",
		input: { eventId: id },
		write: true,
		idempotent: true,
		run: ({ eventId }) => deleteEvent(eventId),
	}),
];
