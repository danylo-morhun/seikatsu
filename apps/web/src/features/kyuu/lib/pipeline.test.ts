import * as schema from "@seikatsu/db/schema";
import { createTestDb } from "@seikatsu/db/test-utils";
import * as ops from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

let testDb: Awaited<ReturnType<typeof createTestDb>>;

vi.mock("@seikatsu/db", async () => ({
	...schema,
	...ops,
	get db() {
		return testDb;
	},
}));

const { existingStatus, knownJobs, syncApplication, syncSchema, upsertSourced } = await import(
	"./pipeline"
);

let workspaceId: string;

beforeEach(async () => {
	testDb = await createTestDb();
	const [ws] = await testDb
		.insert(schema.workspaces)
		.values({ userId: "user-1", name: "Test", baseCurrency: "USD" })
		.returning();
	workspaceId = ws.id;
});

const rowOf = async (id: string) =>
	(
		await testDb
			.select()
			.from(schema.kyuuApplications)
			.where(ops.eq(schema.kyuuApplications.id, id))
	)[0];

const sync = (input: Record<string, unknown>) =>
	syncApplication(workspaceId, syncSchema.parse(input));

describe("pipeline", () => {
	it("sources a URL once and lists it as known", async () => {
		const input = {
			company: "Acme",
			role: "Frontend",
			jobUrl: "https://jobs.example/1",
			source: "djinni",
			dateApplied: "2026-12-01",
		};
		const first = await upsertSourced(workspaceId, input);
		const again = await upsertSourced(workspaceId, input);
		expect(again).toEqual({ id: first.id, created: false });
		expect((await rowOf(first.id)).source).toBe("Djinni");
		expect(await knownJobs(workspaceId)).toEqual({
			urls: ["https://jobs.example/1"],
			companyRoles: [{ company: "Acme", role: "Frontend" }],
		});
	});

	it("moves a sourced row on and fills its details", async () => {
		const { id } = await upsertSourced(workspaceId, {
			company: "Acme",
			role: "Frontend",
			jobUrl: "https://jobs.example/1",
			dateApplied: "2026-12-01",
		});
		const posting = {
			company: "Acme",
			title: "Frontend",
			url: "https://jobs.example/1",
			stackTags: ["react"],
		};
		expect(await sync({ posting, dateApplied: "2026-12-02", status: "drafted" })).toEqual({
			id,
			action: "updated -> drafted",
		});
		expect(
			await sync({ posting, dateApplied: "2026-12-03", applyMethod: "auto", coverLetter: "Hi" }),
		).toEqual({ id, action: "updated -> applied (auto)" });
		const row = await rowOf(id);
		expect(row).toMatchObject({
			status: "applied",
			applyMethod: "auto",
			dateApplied: "2026-12-03",
			coverLetter: "Hi",
			stackTags: ["react"],
		});
		expect(await existingStatus(workspaceId, posting)).toBe("applied");
	});

	it("never moves a row back or past applied", async () => {
		const [row] = await testDb
			.insert(schema.kyuuApplications)
			.values({
				workspaceId,
				company: "Globex",
				role: "React Dev",
				status: "hr_screening",
				dateApplied: "2026-11-01",
			})
			.returning();
		const result = await sync({
			posting: { company: " globex ", title: "react dev" },
			dateApplied: "2026-12-03",
			status: "drafted",
		});
		expect(result).toEqual({ id: row.id, action: "updated (kept hr_screening)" });
		expect(await rowOf(row.id)).toMatchObject({
			status: "hr_screening",
			dateApplied: "2026-11-01",
		});
	});

	it("creates a row it can't match, in its own workspace only", async () => {
		const [other] = await testDb
			.insert(schema.workspaces)
			.values({ userId: "user-2", name: "Other", baseCurrency: "USD" })
			.returning();
		await testDb.insert(schema.kyuuApplications).values({
			workspaceId: other.id,
			company: "Acme",
			role: "Frontend",
			dateApplied: "2026-11-01",
		});
		const result = await sync({
			posting: { company: "Acme", title: "Frontend", site: "linkedin" },
			dateApplied: "2026-12-03",
		});
		expect(result.action).toBe("created (applied)");
		expect(await rowOf(result.id)).toMatchObject({ workspaceId, source: "LinkedIn" });
	});
});
