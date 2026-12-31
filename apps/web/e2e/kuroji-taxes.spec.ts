import { accounts, and, db, eq, transactionEntries, transactions, workspaces } from "@seikatsu/db";
import { expect, test, uid, workspaceId } from "./fixtures";

test("a taxed income shows after tax, until the tax is paid", async ({ page }) => {
	const wsId = await workspaceId();
	const today = new Date().toISOString().slice(0, 10);
	const [ws] = await db.select().from(workspaces).where(eq(workspaces.id, wsId));
	const [job, taxes, wallet] = await db
		.insert(accounts)
		.values(
			(["INCOME", "EXPENSE", "ASSET"] as const).map((type) => ({
				workspaceId: wsId,
				name: `Tax ${type.toLowerCase()} ${uid()}`,
				type,
				currency: ws.baseCurrency,
				// Something planned, or the Plan tab shows its empty state.
				budget: type === "EXPENSE" ? "100" : null,
			})),
		)
		.returning();
	const move = async (from: string, to: string, amount: number) => {
		const [t] = await db
			.insert(transactions)
			.values({ workspaceId: wsId, date: today, description: "E2E tax" })
			.returning();
		const line = (accountId: string, n: number) => ({
			transactionId: t.id,
			accountId,
			currency: ws.baseCurrency,
			amount: String(n),
			baseAmount: String(n),
		});
		await db.insert(transactionEntries).values([line(from, -amount), line(to, amount)]);
	};
	await move(job.id, wallet.id, 5000);

	try {
		await page.goto("/settings/kuroji?section=taxes");
		await page.getByLabel(job.name).fill("10");
		await page.getByLabel(/^Contributions per month/).fill("300");
		await page.getByLabel("Categories that pay it").click();
		await page.getByRole("menuitemcheckbox", { name: taxes.name }).click();
		await page.keyboard.press("Escape");
		await page.getByRole("button", { name: "Save changes" }).click();
		await expect(page.getByText("Taxes saved")).toBeVisible();

		await page.goto("/kuroji");
		const summary = page.getByRole("region", { name: "Summary" });
		await expect(summary).toContainText(/800,00.* to set aside for taxes/);
		await expect(summary).toContainText("before tax");

		// The plan has no income yet, so there is nothing to take the tax from.
		await page.goto("/kuroji?tab=plan");
		await expect(page.getByText("Income after tax").locator("..")).toContainText(
			/^Income after tax0,00/,
		);

		await move(wallet.id, taxes.id, 790);
		await page.goto("/kuroji");
		await expect(summary).toContainText(/790,00.* taxes/);
		await expect(summary).not.toContainText("to set aside");
	} finally {
		await db
			.update(accounts)
			.set({ taxRate: null, paysTax: false })
			.where(and(eq(accounts.workspaceId, wsId)));
		await db
			.delete(transactions)
			.where(and(eq(transactions.workspaceId, wsId), eq(transactions.description, "E2E tax")));
		for (const a of [job, taxes, wallet]) await db.delete(accounts).where(eq(accounts.id, a.id));
	}
});
