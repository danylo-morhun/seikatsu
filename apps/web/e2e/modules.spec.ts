import { db, eq, workspaces } from "@seikatsu/db";
import { expect, test, workspaceId } from "./fixtures";

// Apps can be switched off in Settings → Apps; off means gone from the menus, Apps and ⌘K, and
// its pages send you back here.

const setOff = async (off: string[]) =>
	db
		.update(workspaces)
		.set({ modulesOff: off, dashboard: null })
		.where(eq(workspaces.id, await workspaceId()));

test.afterEach(async () => {
	await setOff([]);
});

test("an app switched off leaves the menus and Apps", async ({ page }) => {
	await setOff([]);
	await page.goto("/settings/apps");
	const kyuu = page.getByRole("checkbox", { name: /Kyuu/ });
	await expect(kyuu).toBeChecked();
	await kyuu.click();
	await expect(kyuu).not.toBeChecked();

	await page.goto("/apps");
	await expect(page.getByRole("region", { name: "Dashboard" })).toBeVisible();
	await expect(page.getByRole("region", { name: "Kyuu" })).toHaveCount(0);
	await expect(
		page.getByRole("navigation", { name: "Dock" }).getByRole("link", { name: "Kyuu" }),
	).toHaveCount(0);
	await expect(
		page.getByRole("navigation", { name: "Dock" }).getByRole("link", { name: "Kuroji" }),
	).toBeVisible();

	// Its pages send you to where it's switched on.
	await page.goto("/kyuu");
	await expect(page).toHaveURL(/\/settings\/apps\?off=%2Fkyuu/);
	await expect(page.getByText("Kyuu is off. Turn it on below to open it.")).toBeVisible();
});
