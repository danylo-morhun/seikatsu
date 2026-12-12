import { expect, test } from "./fixtures";

// Hydration errors fail the test through the consoleErrors fixture.
test("Kuroji tabs switch content", async ({ page }) => {
	await page.goto("/kuroji");
	const tabs = page.getByRole("navigation").filter({ hasText: "Transactions" });

	await tabs.getByRole("link", { name: "Accounts" }).click();
	await expect(page).toHaveURL(/tab=accounts/);
	await expect(page.getByText("Savings").first()).toBeVisible();

	await tabs.getByRole("link", { name: "Transactions" }).click();
	await expect(page).toHaveURL(/tab=transactions/);
	await expect(page.getByRole("heading", { name: "Transactions", level: 1 })).toBeVisible();

	await tabs.getByRole("link", { name: "Expenses" }).click();
	await expect(page).not.toHaveURL(/tab=/);
});

test("the dock lists the calendar, Apps and every app that's on", async ({ page }) => {
	await page.goto("/");
	const sidebar = page.getByRole("navigation", { name: "Dock" });
	for (const name of ["Calendar", "Apps"])
		await expect(sidebar.getByRole("link", { name, exact: true })).toBeVisible();
	for (const name of ["Home", "Week", "Goals"])
		await expect(sidebar.getByRole("link", { name, exact: true })).toHaveCount(0);

	for (const [name, path] of [
		["Seiryu", "/seiryu"],
		["Tsundoku", "/tsundoku"],
		["Keizoku", "/keizoku"],
		["Kyuu", "/kyuu"],
		["Aisha", "/aisha"],
		["Kuroji", "/kuroji"],
	]) {
		const link = sidebar.getByRole("link", { name, exact: true });
		await link.click();
		await expect(page).toHaveURL(new RegExp(path));
		await expect(link).toHaveAttribute("aria-current", "page");
	}
});

test("a phone's bar holds Calendar, Apps, Settings and Capture", async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto("/");
	const bar = page.getByRole("navigation", { name: "seikatsu" });
	await expect(bar.getByRole("link")).toHaveText(["Calendar", "Apps", "Settings"]);

	await bar.getByRole("link", { name: "Apps" }).click();
	await expect(page).toHaveURL(/\/apps$/);
	await expect(page.getByRole("region", { name: "Dashboard" })).toBeVisible();

	// Into an app and back to where it was opened from.
	await page
		.getByRole("region", { name: "Dashboard" })
		.getByRole("link", { name: /^Kuroji/ })
		.first()
		.click();
	await expect(page).toHaveURL(/\/kuroji/);
	await page.getByRole("button", { name: "Back to Apps" }).click();
	await expect(page).toHaveURL(/\/apps$/);

	await page
		.getByRole("navigation", { name: "seikatsu" })
		.getByRole("button", { name: "Capture" })
		.click();
	await expect(page.getByRole("dialog", { name: "Capture" })).toBeVisible();
});

test("the header's switcher moves between apps", async ({ page }) => {
	await page.goto("/kuroji");
	await expect(async () => {
		await page.getByRole("button", { name: "Kuroji: switch app" }).click();
		await expect(page.getByRole("menuitem", { name: /Hoshii/ })).toBeVisible({ timeout: 500 });
	}).toPass();
	await page.getByRole("menuitem", { name: /Hoshii/ }).click();
	await expect(page).toHaveURL(/\/hoshii/);
});
