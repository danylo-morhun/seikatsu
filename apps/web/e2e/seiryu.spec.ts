import {
	and,
	db,
	eq,
	seiryuCardLabels,
	seiryuCards,
	seiryuColumns,
	seiryuLabels,
	seiryuProjects,
} from "@seikatsu/db";
import { expect, test, workspaceId } from "./fixtures";

let projectId: string;

test.beforeEach(async () => {
	const wsId = await workspaceId();
	await db.delete(seiryuProjects).where(eq(seiryuProjects.workspaceId, wsId));
	const [project] = await db
		.insert(seiryuProjects)
		.values({ workspaceId: wsId, name: "E2E board", position: "a0" })
		.returning({ id: seiryuProjects.id });
	if (!project) throw new Error("project not created");
	projectId = project.id;
	const [todo] = await db
		.insert(seiryuColumns)
		.values([
			{ projectId, name: "Todo", position: "a0" },
			{ projectId, name: "Done", position: "a1" },
		])
		.returning({ id: seiryuColumns.id });
	if (!todo) throw new Error("columns not created");
	await db
		.insert(seiryuCards)
		.values({ projectId, columnId: todo.id, title: "Write tests", position: "a0" });
});

const lane = (page: import("@playwright/test").Page, name: string) =>
	page.getByRole("region", { name });

test("card edits save themselves, even when the sheet closes mid-typing", async ({ page }) => {
	await page.goto(`/seiryu/${projectId}`);
	await page.getByRole("button", { name: "Write tests" }).click();

	const sheet = page.getByRole("dialog");
	await sheet.getByRole("button", { name: "Add notes" }).click();
	await sheet.getByLabel("Description").fill("Cover the board");
	// Escape straight away: the draft must be committed as the sheet unmounts.
	await page.keyboard.press("Escape");
	await expect(sheet).toBeHidden();

	await expect
		.poll(async () => {
			const [card] = await db
				.select({ description: seiryuCards.description })
				.from(seiryuCards)
				.where(eq(seiryuCards.projectId, projectId));
			return card?.description;
		})
		.toBe("Cover the board");

	await page.reload();
	await page.getByRole("button", { name: "Write tests" }).click();
	await expect(page.getByRole("dialog").getByLabel("Description")).toHaveValue("Cover the board");
});

test("dragging a card to another column moves it for good", async ({ page }) => {
	await page.goto(`/seiryu/${projectId}`);
	const card = page.getByRole("button", { name: "Write tests" });
	const target = lane(page, "Done").getByRole("button", { name: "Add card" });

	const from = await card.boundingBox();
	const to = await target.boundingBox();
	if (!from || !to) throw new Error("no layout");
	await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
	await page.mouse.down();
	// Past the 5px activation distance, then over the Done lane in steps.
	await page.mouse.move(from.x + from.width / 2 + 10, from.y + from.height / 2, { steps: 3 });
	await page.mouse.move(to.x + to.width / 2, to.y - 20, { steps: 12 });
	await page.mouse.up();

	await expect(lane(page, "Done").getByRole("button", { name: "Write tests" })).toBeVisible();
	await page.reload();
	await expect(lane(page, "Done").getByRole("button", { name: "Write tests" })).toBeVisible();
});

test("N opens capture; the new card shows at once and stays", async ({ page }) => {
	await page.goto(`/seiryu/${projectId}`);
	const dialog = page.getByRole("dialog", { name: "New Card" });
	// The board is server-rendered: N only works once it has hydrated, so press until it opens.
	await expect(async () => {
		await page.keyboard.press("n");
		await expect(dialog).toBeVisible({ timeout: 500 });
	}).toPass();
	await expect(dialog.getByLabel("Title")).toBeFocused();
	await dialog.getByLabel("Title").fill("Ship it");
	await dialog.getByRole("button", { name: "Add card" }).click();

	await expect(lane(page, "Todo").getByText("Ship it")).toBeVisible();
	await page.reload();
	await expect(lane(page, "Todo").getByText("Ship it")).toBeVisible();
});

test("a malformed card link says nothing is there, inside the app", async ({ page }) => {
	await page.goto(`/seiryu/${projectId}/not-a-uuid`);
	await expect(page.getByRole("heading", { name: "Nothing here" })).toBeVisible();
	// The shell and the project list stay: it's a page, not a crash.
	await expect(page.getByRole("link", { name: /E2E board/ })).toBeVisible();
});

test("a label picked from a card's right-click menu shows on its tile and stays", async ({
	page,
}) => {
	await db.insert(seiryuLabels).values({ projectId, name: "Bug", color: "#e57580" });
	await page.goto(`/seiryu/${projectId}`);
	const card = page.getByRole("button", { name: "Write tests" });

	await card.click({ button: "right" });
	const menu = page.getByRole("menu");
	await menu.getByRole("menuitem", { name: "Labels" }).hover();
	await page.getByRole("menuitemcheckbox", { name: "Bug" }).click();
	// Picking a label keeps the menu open for the next one.
	await expect(page.getByRole("menuitemcheckbox", { name: "Bug" })).toBeChecked();
	await page.keyboard.press("Escape");
	await page.keyboard.press("Escape");

	await expect(card).toContainText("Bug");
	await expect.poll(async () => (await db.select().from(seiryuCardLabels)).length).toBe(1);
	await page.reload();
	await expect(page.getByRole("button", { name: "Write tests" })).toContainText("Bug");
});

test("card keys set priority, move between columns and archive", async ({ page }) => {
	await page.goto(`/seiryu/${projectId}`);
	const card = page.getByRole("button", { name: "Write tests" });
	await card.focus();
	const cardRow = async () => {
		const [row] = await db
			.select({
				priority: seiryuCards.priority,
				columnId: seiryuCards.columnId,
				archivedAt: seiryuCards.archivedAt,
			})
			.from(seiryuCards)
			.where(eq(seiryuCards.projectId, projectId));
		return row;
	};

	// Hydration first: press until the key lands.
	await expect(async () => {
		await card.focus();
		await page.keyboard.press("3");
		expect((await cardRow())?.priority).toBe("high");
	}).toPass();

	await page.keyboard.press("]");
	const done = lane(page, "Done").getByRole("button", { name: "Write tests" });
	await expect(done).toBeVisible();
	await expect(done).toBeFocused();

	await page.keyboard.press("a");
	await expect(page.getByRole("button", { name: "Write tests" })).toBeHidden();
	await expect.poll(async () => (await cardRow())?.archivedAt).not.toBeNull();
});

test("? lists the board's shortcuts", async ({ page }) => {
	await page.goto(`/seiryu/${projectId}`);
	const dialog = page.getByRole("dialog", { name: "Keyboard shortcuts" });
	await expect(async () => {
		await page.keyboard.press("Shift+Slash");
		await expect(dialog).toBeVisible({ timeout: 500 });
	}).toPass();
	await expect(dialog.getByText("Move to the previous or next column")).toBeVisible();
});

test("a dismissed new card keeps its title; Cancel drops it", async ({ page }) => {
	await page.goto(`/seiryu/${projectId}`);
	const dialog = page.getByRole("dialog", { name: "New Card" });
	const open = async () => {
		await expect(async () => {
			await page.keyboard.press("n");
			await expect(dialog).toBeVisible({ timeout: 500 });
		}).toPass();
	};
	await open();
	await dialog.getByLabel("Title").fill("Half a thought");
	await page.keyboard.press("Escape");
	await expect(dialog).toBeHidden();

	await open();
	await expect(dialog.getByLabel("Title")).toHaveValue("Half a thought");
	await dialog.getByRole("button", { name: "Cancel" }).click();
	await expect(dialog).toBeHidden();

	await open();
	await expect(dialog.getByLabel("Title")).toHaveValue("");
});

test("a due time turns a reminder on; T and D set the day", async ({ page }) => {
	const cardRow = async () => {
		const [row] = await db
			.select({
				dueDate: seiryuCards.dueDate,
				dueTime: seiryuCards.dueTime,
				remindMinutes: seiryuCards.remindMinutes,
				remindAt: seiryuCards.remindAt,
			})
			.from(seiryuCards)
			.where(eq(seiryuCards.projectId, projectId));
		return row;
	};
	await page.goto(`/seiryu/${projectId}`);
	const card = page.getByRole("button", { name: "Write tests" });

	// Hydration first: press until the key lands.
	await expect(async () => {
		await card.focus();
		await page.keyboard.press("t");
		expect((await cardRow())?.dueDate).not.toBeNull();
	}).toPass();
	const today = (await cardRow())?.dueDate as string;
	await page.keyboard.press("d");
	await expect.poll(async () => (await cardRow())?.dueDate).not.toBe(today);

	await card.click();
	const sheet = page.getByRole("dialog");
	await sheet.getByLabel("Due time").fill("15:30");
	await sheet.getByLabel("Due time").blur();
	await expect
		.poll(async () => {
			const row = await cardRow();
			return [row?.dueTime, row?.remindMinutes, row?.remindAt != null];
		})
		.toEqual(["15:30:00", 0, true]);
	await page.keyboard.press("Escape");
	await expect(card).toContainText("15:30");
});

test("a repeating card, finished, comes back due a step later; Undo takes it back", async ({
	page,
}) => {
	await db.update(seiryuColumns).set({ isDone: true }).where(eq(seiryuColumns.name, "Done"));
	await page.goto(`/seiryu/${projectId}`);
	await page.getByRole("button", { name: "Write tests" }).click();
	const sheet = page.getByRole("dialog");
	await sheet.getByLabel("Due date").fill("2030-11-06");
	await sheet.getByLabel("Repeat").click();
	await page.getByRole("option", { name: "Every month" }).click();
	await expect
		.poll(
			async () =>
				(await db.select().from(seiryuCards).where(eq(seiryuCards.projectId, projectId)))[0]
					?.repeatUnit,
		)
		.toBe("month");
	await sheet.getByRole("button", { name: "Close" }).click();
	await expect(sheet).toBeHidden();

	const card = lane(page, "Todo").getByRole("button", { name: "Write tests" });
	await card.focus();
	await page.keyboard.press("x");
	await expect(lane(page, "Done").getByRole("button", { name: "Write tests" })).toBeVisible();
	await expect(lane(page, "Todo").getByRole("button", { name: "Write tests" })).toContainText(
		"Dec 6",
	);

	await page.getByRole("button", { name: "Undo" }).click();
	await expect(lane(page, "Done").getByRole("button", { name: "Write tests" })).toBeHidden();
	await expect
		.poll(
			async () =>
				(await db.select().from(seiryuCards).where(eq(seiryuCards.projectId, projectId))).length,
		)
		.toBe(1);
});

test("a day and time typed into a new card's title become its due", async ({ page }) => {
	await page.goto(`/seiryu/${projectId}`);
	const dialog = page.getByRole("dialog", { name: "New Card" });
	await expect(async () => {
		await page.keyboard.press("n");
		await expect(dialog).toBeVisible({ timeout: 500 });
	}).toPass();
	await dialog.getByLabel("Title").fill("Call the garage tomorrow 15:00");
	await expect(dialog.getByText("Tomorrow 15:00")).toBeVisible();
	await dialog.getByRole("button", { name: "Add card" }).click();

	await expect(lane(page, "Todo").getByRole("button", { name: "Call the garage" })).toContainText(
		"15:00",
	);
	await expect
		.poll(async () => {
			const [row] = await db
				.select()
				.from(seiryuCards)
				.where(eq(seiryuCards.title, "Call the garage"));
			return [row?.dueTime, row?.remindMinutes];
		})
		.toEqual(["15:00:00", 0]);

	// "Keep as text": the title stays as typed, no date.
	await page.keyboard.press("n");
	await dialog.getByLabel("Title").fill("Read Tomorrow by Taylor");
	await dialog.getByRole("button", { name: "Keep as text" }).click();
	await dialog.getByRole("button", { name: "Add card" }).click();
	await expect(lane(page, "Todo").getByText("Read Tomorrow by Taylor")).toBeVisible();
});

test("the calendar link serves due cards as iCalendar, and stops when turned off", async ({
	page,
}) => {
	await db
		.update(seiryuCards)
		.set({ dueDate: "2026-11-10", dueTime: "15:00" })
		.where(eq(seiryuCards.projectId, projectId));
	await page.goto("/settings/seiryu?section=calendar");
	await page.getByRole("button", { name: "Make a link" }).click();
	const url = await page.locator("code").filter({ hasText: ".ics" }).textContent();
	expect(url).toMatch(/\/api\/seiryu\/calendar\/cal_.+\.ics$/);

	const res = await page.request.get(url ?? "");
	expect(res.headers()["content-type"]).toContain("text/calendar");
	const ics = await res.text();
	expect(ics).toContain("SUMMARY:Write tests");
	expect(ics).toMatch(/DTSTART:20261110T\d{6}Z/);

	await page.getByRole("button", { name: "Turn off" }).click();
	await page.getByRole("alertdialog").getByRole("button", { name: "Turn off" }).click();
	await expect.poll(async () => (await page.request.get(url ?? "")).status()).toBe(404);
});

test("a card a week or more in an in-progress column shows how long", async ({ page }) => {
	const [doing] = await db
		.insert(seiryuColumns)
		.values({ projectId, name: "Doing", position: "a0V" })
		.returning({ id: seiryuColumns.id });
	await db
		.update(seiryuCards)
		.set({ columnId: doing?.id, movedAt: new Date(Date.now() - 10 * 86_400_000) })
		.where(eq(seiryuCards.projectId, projectId));
	await page.goto(`/seiryu/${projectId}`);
	const card = lane(page, "Doing").getByRole("button", { name: "Write tests" });
	await expect(card).toContainText("10d");

	// Moved since: no marker.
	await db
		.update(seiryuCards)
		.set({ movedAt: new Date() })
		.where(eq(seiryuCards.projectId, projectId));
	await page.reload();
	await expect(card).toBeVisible();
	await expect(card).not.toContainText("10d");
});

test("a group sorts the board; a title names the group and priority", async ({ page }) => {
	await page.goto(`/seiryu/${projectId}`);
	await page.getByRole("button", { name: "Group", exact: true }).click();
	await page.getByLabel("New group").fill("Launch");
	await page.keyboard.press("Enter");
	await expect(page.getByRole("button", { name: /^Launch 0\/0/ })).toBeVisible();

	await page.keyboard.press("n");
	const dialog = page.getByRole("dialog");
	await dialog.getByLabel("Title").fill("Launch: unpause orders !4");
	await expect(dialog.getByText("In Launch · Urgent")).toBeVisible();
	await dialog.getByRole("button", { name: "Add card" }).click();

	await expect
		.poll(async () => {
			const [card] = await db
				.select({ priority: seiryuCards.priority, groupId: seiryuCards.groupId })
				.from(seiryuCards)
				.where(eq(seiryuCards.title, "unpause orders"));
			return card ? [card.priority, card.groupId !== null] : null;
		})
		.toEqual(["urgent", true]);

	// The chip filters the board to its cards.
	await page.getByRole("button", { name: /^Launch 0\/1/ }).click();
	await expect(page).toHaveURL(/group=/);
	await expect(page.getByRole("button", { name: "Write tests" })).toBeHidden();
	await expect(page.getByRole("button", { name: /unpause orders/ })).toBeVisible();
});

test("Focus lists what's due across projects and finishes it in place", async ({ page }) => {
	const today = new Date().toISOString().slice(0, 10);
	await db
		.update(seiryuColumns)
		.set({ isDone: true })
		.where(and(eq(seiryuColumns.projectId, projectId), eq(seiryuColumns.name, "Done")));
	await db.update(seiryuCards).set({ dueDate: today }).where(eq(seiryuCards.projectId, projectId));

	await page.goto("/seiryu");
	const todaySection = page.getByRole("region", { name: /Today/ });
	await expect(todaySection.getByText("Write tests")).toBeVisible();
	await todaySection.getByRole("button", { name: "Done: Write tests" }).click();
	await expect(todaySection).toBeHidden();
	await expect
		.poll(async () => {
			const [card] = await db
				.select({ doneOn: seiryuCards.doneOn })
				.from(seiryuCards)
				.where(eq(seiryuCards.projectId, projectId));
			return card?.doneOn;
		})
		.not.toBeNull();
});

test("filters follow the user to another board; the sidebar counts under them", async ({
	page,
}) => {
	const wsId = await workspaceId();
	const [todo] = await db
		.select({ id: seiryuColumns.id })
		.from(seiryuColumns)
		.where(and(eq(seiryuColumns.projectId, projectId), eq(seiryuColumns.name, "Todo")));
	if (!todo) throw new Error("no Todo column");
	await db
		.insert(seiryuCards)
		.values({ projectId, columnId: todo.id, title: "Ship it", priority: "high", position: "a1" });
	const [other] = await db
		.insert(seiryuProjects)
		.values({ workspaceId: wsId, name: "E2E other", position: "a1" })
		.returning({ id: seiryuProjects.id });
	if (!other) throw new Error("project not created");
	const [otherTodo] = await db
		.insert(seiryuColumns)
		.values({ projectId: other.id, name: "Todo", position: "a0" })
		.returning({ id: seiryuColumns.id });
	if (!otherTodo) throw new Error("column not created");
	await db.insert(seiryuCards).values([
		{
			projectId: other.id,
			columnId: otherTodo.id,
			title: "Fix the leak",
			priority: "high",
			position: "a0",
		},
		{ projectId: other.id, columnId: otherTodo.id, title: "Tidy up", position: "a1" },
		// Hidden till later: not on the board, so not in its count.
		{
			projectId: other.id,
			columnId: otherTodo.id,
			title: "Next year",
			position: "a2",
			startOn: "2099-01-01",
		},
	]);

	const sidebar = page.getByRole("complementary");
	const row = (name: string) => sidebar.getByRole("link", { name: new RegExp(name) });

	// Unfiltered, each board counts what it shows.
	await page.goto(`/seiryu/${projectId}`);
	await expect(row("E2E other")).toContainText("2");
	await expect(row("E2E other")).not.toContainText("/");

	// A priority filter on one board…
	await page.goto(`/seiryu/${projectId}?priority=high`);
	await expect(page.getByRole("button", { name: "Write tests" })).toBeHidden();
	await expect(row("E2E other")).toContainText("1 / 2");

	// …goes along to the other board through the sidebar, and comes back.
	await row("E2E other").click();
	await expect(page).toHaveURL(new RegExp(`/seiryu/${other.id}\\?priority=high`));
	await expect(page.getByRole("button", { name: "Fix the leak" })).toBeVisible();
	await expect(page.getByRole("button", { name: "Tidy up" })).toBeHidden();

	await row("E2E board").click();
	await expect(page).toHaveURL(new RegExp(`/seiryu/${projectId}\\?priority=high`));

	// A bare link (another page, a bookmark) reopens with the saved filters too.
	await page.goto(`/seiryu/${other.id}`);
	await expect(page).toHaveURL(/priority=high/);
	await expect(page.getByRole("button", { name: "Tidy up" })).toBeHidden();
});
