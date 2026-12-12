import { expect, test, uid } from "./fixtures";

test("New Transaction adds an expense", async ({ page }) => {
	const description = `E2E groceries ${uid()}`;
	await page.goto("/kuroji?tab=transactions");

	const dialog = page.getByRole("dialog", { name: "New Transaction" });
	// A click before the page hydrates does nothing: click until the dialog opens.
	await expect(async () => {
		await page.locator("header").getByRole("button", { name: "New Transaction" }).click();
		await expect(dialog).toBeVisible({ timeout: 1000 });
	}).toPass();
	await dialog.getByRole("combobox").filter({ hasText: "Select account" }).click();
	await page.getByRole("option", { name: "Wallet" }).click();
	await dialog.getByRole("button", { name: "More…" }).click();
	await page.getByPlaceholder("Find a category").fill("Groc");
	await page.getByRole("option", { name: "Groceries" }).click();
	await expect(dialog.getByRole("radio", { name: "Groceries" })).toBeChecked();
	await dialog.getByLabel("Amount").fill("12,34");
	await dialog.getByLabel("Description").fill(description);
	await dialog.getByRole("button", { name: "Save" }).click();

	await expect(dialog).toBeHidden();
	await expect(page.getByRole("listitem").filter({ hasText: description })).toBeVisible();
	await expect(
		page.locator("header").getByRole("button", { name: "New Transaction" }),
	).toBeEnabled();
});

test("a dismissed transaction keeps its draft; Cancel drops it", async ({ page }) => {
	await page.goto("/kuroji?tab=transactions");
	const trigger = page.locator("header").getByRole("button", { name: "New Transaction" });
	const dialog = page.getByRole("dialog", { name: "New Transaction" });

	// A click before the page hydrates does nothing: click until the dialog opens.
	await expect(async () => {
		await trigger.click();
		await expect(dialog).toBeVisible({ timeout: 1000 });
	}).toPass();
	await dialog.getByLabel("Amount").fill("7,50");
	await dialog.getByLabel("Description").fill("Coffee");
	await page.keyboard.press("Escape");
	await expect(dialog).toBeHidden();

	await trigger.click();
	await expect(dialog.getByLabel("Amount")).toHaveValue("7,50");
	await expect(dialog.getByLabel("Description")).toHaveValue("Coffee");
	await dialog.getByRole("button", { name: "Cancel" }).click();
	await expect(dialog).toBeHidden();

	await trigger.click();
	await expect(dialog.getByLabel("Amount")).toHaveValue("");
	await expect(dialog.getByLabel("Description")).toHaveValue("");
});
