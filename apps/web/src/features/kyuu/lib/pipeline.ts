import { and, db, desc, eq, isNotNull, kyuuApplications, sql } from "@seikatsu/db";
import { z } from "zod";
import { normalizeSource } from "./sources";

// What the job-search pipeline (../job-search, `scraper/lib/kyuu-sync.js`) writes into Kyuu,
// over `/api/kyuu/pipeline` with a personal token. Rows only move forward: sourced → drafted →
// applied; anything later in the funnel is never touched by the pipeline.

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const text = (max: number) => z.string().max(max).nullish();

export const postingSchema = z.object({
	kyuuApplicationId: z.string().uuid().nullish(),
	company: z.string().min(1).max(200),
	title: z.string().min(1).max(300),
	url: text(2_000),
	site: text(100),
	jdRaw: text(100_000),
	location: text(200),
	remote: z.boolean().nullish(),
	salary: text(200),
	fitVerdict: text(10_000),
	stackTags: z.array(z.string().max(100)).max(100).nullish(),
});
export type Posting = z.infer<typeof postingSchema>;

export const sourcedSchema = z.object({
	company: z.string().min(1).max(200),
	role: z.string().min(1).max(300),
	jobUrl: z.string().min(1).max(2_000),
	source: text(100),
	dateApplied: day,
	notes: text(10_000),
});

export const syncSchema = z.object({
	posting: postingSchema,
	coverLetter: text(50_000),
	resume: z
		.object({ fileUrl: z.string().url().max(2_000), fileName: z.string().max(300) })
		.nullish(),
	dateApplied: day,
	status: z.enum(["applied", "drafted"]).default("applied"),
	applyMethod: z.enum(["manual", "auto"]).default("manual"),
	notes: text(10_000),
});

/** Every tracked posting: the scraper's "seen before" check (by URL and by company + role). */
export async function knownJobs(workspaceId: string) {
	const rows = await db
		.select({
			jobUrl: kyuuApplications.jobUrl,
			company: kyuuApplications.company,
			role: kyuuApplications.role,
		})
		.from(kyuuApplications)
		.where(eq(kyuuApplications.workspaceId, workspaceId));
	return {
		urls: rows.flatMap((r) => (r.jobUrl ? [r.jobUrl] : [])),
		companyRoles: rows.map(({ company, role }) => ({ company, role })),
	};
}

/** The row for this job URL, or a new "sourced" one. */
export async function upsertSourced(workspaceId: string, input: z.infer<typeof sourcedSchema>) {
	const [existing] = await db
		.select({ id: kyuuApplications.id })
		.from(kyuuApplications)
		.where(
			and(eq(kyuuApplications.workspaceId, workspaceId), eq(kyuuApplications.jobUrl, input.jobUrl)),
		)
		.limit(1);
	if (existing) return { id: existing.id, created: false };
	const [created] = await db
		.insert(kyuuApplications)
		.values({
			workspaceId,
			company: input.company,
			role: input.role,
			jobUrl: input.jobUrl,
			source: normalizeSource(input.source),
			status: "sourced",
			dateApplied: input.dateApplied,
			notes: input.notes ?? null,
		})
		.returning({ id: kyuuApplications.id });
	return { id: created.id, created: true };
}

/** The row a posting maps to: its known id, else its URL, else the newest same company + role. */
async function findExisting(workspaceId: string, posting: Posting) {
	const pick = { id: kyuuApplications.id, status: kyuuApplications.status };
	const mine = eq(kyuuApplications.workspaceId, workspaceId);
	if (posting.kyuuApplicationId) {
		const [row] = await db
			.select(pick)
			.from(kyuuApplications)
			.where(and(mine, eq(kyuuApplications.id, posting.kyuuApplicationId)));
		if (row) return row;
	}
	if (posting.url) {
		const [row] = await db
			.select(pick)
			.from(kyuuApplications)
			.where(
				and(mine, isNotNull(kyuuApplications.jobUrl), eq(kyuuApplications.jobUrl, posting.url)),
			)
			.limit(1);
		if (row) return row;
	}
	const [row] = await db
		.select(pick)
		.from(kyuuApplications)
		.where(
			and(
				mine,
				eq(sql`lower(trim(${kyuuApplications.company}))`, posting.company.trim().toLowerCase()),
				eq(sql`lower(trim(${kyuuApplications.role}))`, posting.title.trim().toLowerCase()),
			),
		)
		.orderBy(desc(kyuuApplications.createdAt))
		.limit(1);
	return row ?? null;
}

/** Kyuu status of the row this posting maps to, or null: the applier never sends twice. */
export async function existingStatus(workspaceId: string, posting: Posting) {
	return (await findExisting(workspaceId, posting))?.status ?? null;
}

const PRE_APPLY = new Set(["sourced", "drafted"]);

/**
 * One call per tailored application: fills in the row it maps to (scraper-sourced, an earlier
 * run, or added by hand) or creates it. Drafted → applied and sourced → drafted move it on;
 * applied → drafted and anything past applied keep their status.
 */
export async function syncApplication(workspaceId: string, input: z.infer<typeof syncSchema>) {
	const { posting, status, applyMethod } = input;
	const details = {
		jobDescription: posting.jdRaw ?? null,
		coverLetter: input.coverLetter ?? null,
		location: posting.location ?? null,
		remote: posting.remote ?? null,
		salary: posting.salary ?? null,
		fitVerdict: posting.fitVerdict ?? null,
		stackTags: posting.stackTags?.length ? posting.stackTags : null,
	};
	const existing = await findExisting(workspaceId, posting);

	if (existing) {
		const promote =
			PRE_APPLY.has(existing.status) && (status === "applied" || existing.status === "sourced");
		const nextStatus = promote ? status : existing.status;
		const a = kyuuApplications;
		await db
			.update(a)
			.set({
				...details,
				jobUrl: sql`coalesce(${a.jobUrl}, ${posting.url || null})`,
				source: sql`coalesce(${a.source}, ${normalizeSource(posting.site)})`,
				resumeFileUrl: sql`coalesce(${input.resume?.fileUrl ?? null}, ${a.resumeFileUrl})`,
				resumeFileName: sql`coalesce(${input.resume?.fileName ?? null}, ${a.resumeFileName})`,
				notes: sql`coalesce(${input.notes ?? null}, ${a.notes})`,
				status: nextStatus,
				...(promote ? { applyMethod, dateApplied: input.dateApplied } : {}),
				updatedAt: new Date(),
			})
			.where(and(eq(a.id, existing.id), eq(a.workspaceId, workspaceId)));
		const auto = applyMethod === "auto" && nextStatus === "applied" ? " (auto)" : "";
		return {
			id: existing.id,
			action: promote ? `updated -> ${nextStatus}${auto}` : `updated (kept ${existing.status})`,
		};
	}

	const [created] = await db
		.insert(kyuuApplications)
		.values({
			workspaceId,
			company: posting.company,
			role: posting.title,
			jobUrl: posting.url || null,
			source: normalizeSource(posting.site),
			status,
			applyMethod,
			notes: input.notes ?? null,
			dateApplied: input.dateApplied,
			resumeFileUrl: input.resume?.fileUrl ?? null,
			resumeFileName: input.resume?.fileName ?? null,
			...details,
		})
		.returning({ id: kyuuApplications.id });
	return {
		id: created.id,
		action: `created (${status}${applyMethod === "auto" ? ", auto" : ""})`,
	};
}
