import type { Page } from "@playwright/test";
import { db, eq, kurojiLockedAccounts, kurojiLocks } from "@seikatsu/db";
import { expect, test, workspaceId } from "./fixtures";

const PIN = "280461";

/** Holds the figure until the dialog opens; the page may not be listening yet the first time. */
async function hold(page: Page) {
	const figure = page.getByText("Net flow", { exact: true });
	await expect(async () => {
		await figure.hover();
		await page.mouse.down();
		await page.waitForTimeout(1700);
		await page.mouse.up();
		await expect(page.getByRole("dialog")).toBeVisible({ timeout: 1000 });
	}).toPass();
}

test("locked accounts open with the PIN only and stay out of the page", async ({ page }) => {
	const wsId = await workspaceId();
	await db.delete(kurojiLocks).where(eq(kurojiLocks.workspaceId, wsId));
	await db.delete(kurojiLockedAccounts).where(eq(kurojiLockedAccounts.workspaceId, wsId));

	await page.goto("/kuroji");
	await hold(page);
	const dialog = page.getByRole("dialog");
	await expect(dialog).toContainText("Choose a PIN");
	await dialog.getByLabel("PIN").fill(PIN);
	await expect(dialog).toContainText("Repeat the PIN");
	await dialog.getByLabel("PIN").fill(PIN);

	await dialog.getByRole("button", { name: "Add credit" }).click();
	await dialog.getByLabel("Name").fill("E2E locked");
	await dialog.getByLabel("Balance").fill("-1 000");
	await dialog.getByRole("button", { name: "Save" }).click();
	await dialog.getByRole("button", { name: "Add payment" }).click();
	await dialog.getByLabel(/^Amount/).fill("250");
	await dialog.getByRole("button", { name: "Save" }).click();
	await expect(dialog.getByRole("region", { name: "E2E locked" })).toContainText("-750,00");

	await dialog.getByRole("button", { name: "Add debt" }).click();
	await dialog.getByLabel("Name").fill("E2E debt");
	await dialog.getByLabel("Left to pay").fill("600");
	await dialog.getByLabel("Monthly payment").fill("100");
	await dialog.getByRole("button", { name: "Save" }).click();
	await expect(dialog.getByRole("region", { name: "E2E debt" })).toContainText("Paid off around");

	// Closed, it is locked again.
	await page.keyboard.press("Escape");
	await expect(dialog).toBeHidden();
	await expect(page.getByText("E2E locked")).toHaveCount(0);
	await hold(page);
	await expect(dialog).toContainText("Enter PIN");
	await dialog.getByLabel("PIN").fill("111222");
	await expect(page.getByText("Wrong PIN")).toBeVisible();
	await expect(dialog.getByLabel("PIN")).toHaveValue("");
	await dialog.getByLabel("PIN").fill(PIN);
	await expect(dialog).toContainText("E2E locked");

	await page.keyboard.press("Escape");
	await page.goto("/kuroji?tab=accounts");
	expect(await page.content()).not.toContain("E2E locked");
});
