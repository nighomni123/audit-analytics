import path from "node:path";
import { expect, test } from "@playwright/test";

const demoLedger = path.resolve(process.cwd(), "../examples/demo-journal-entries.csv");

test("complete persisted workbench workflow at desktop and mobile", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Engagement" })).toBeVisible();

  await page.getByLabel("Client name").fill("Synthetic Browser Client");
  await page.getByLabel("Audit period").fill("2025-04-01:2026-03-31");
  await page.getByLabel("Local owner").fill("manager");
  await page.getByRole("button", { name: "Create engagement" }).click();
  await expect(page.getByRole("heading", { name: "Population", exact: true })).toBeVisible();

  await page.getByLabel("CSV or bounded XLSX source").setInputFiles(demoLedger);
  await page.getByRole("button", { name: "Preview source" }).click();
  await expect(page.getByText(/Required fields detected/)).toBeVisible();
  await page.getByLabel("Expected rows").fill("400");
  await page.getByLabel("Expected debits").fill("3496407.62");
  await page.getByLabel("Expected credits").fill("0");
  await page.getByRole("button", { name: "Import ledger" }).click();
  await expect(page.getByText(/stored 400 accepted/)).toBeVisible();

  await page.getByLabel("Acknowledgement note").fill("Synthetic browser verification; control totals match.");
  await page.getByRole("button", { name: "Acknowledge population" }).click();
  await expect(page.getByText(/analysis is unlocked/)).toBeVisible();

  await page.goto("/#/methodology");
  await expect(page.getByRole("heading", { name: "Audit setup" })).toBeVisible();
  await page.getByLabel("Overall materiality").fill("500000");
  await page.getByLabel("Performance materiality").fill("350000");
  await page.getByRole("button", { name: "Save audit setup" }).click();
  await expect(page.getByText(/Engagement parameters saved/)).toBeVisible();
  await page.getByLabel("Add a period end").fill("2026-03-31");
  await page.getByRole("button", { name: "Add date" }).click();
  await expect(page.getByText(/Fiscal calendar saved/)).toBeVisible();

  await page.goto("/#/analysis");
  await expect(page.getByRole("heading", { name: "Analysis", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Run analysis" }).click();
  await expect(page.getByRole("heading", { name: "Risk Dashboard" })).toBeVisible();
  await expect(page.locator("tbody tr").first()).toBeVisible();

  const firstInvestigate = page.getByRole("button", { name: /^Investigate / }).first();
  const entryButtonText = await firstInvestigate.textContent();
  await firstInvestigate.click();
  await expect(page.getByRole("heading", { name: "Investigation & Review" })).toBeVisible();
  await expect(page.getByText(entryButtonText?.replace("Investigate ", "") ?? "", { exact: true }).first()).toBeVisible();

  await page.getByText("Follow up", { exact: true }).click();
  await page.getByLabel("Audit rationale / evidence requested").fill("Browser workflow persisted this follow-up note.");
  await page.getByRole("button", { name: "Save disposition" }).click();
  await expect(page.getByText(/Disposition appended/)).toBeVisible();
  await expect(page.locator(".review-timeline .timeline-list").getByText("Browser workflow persisted this follow-up note.")).toBeVisible();
  await page.reload();
  await expect(page.getByText("follow up", { exact: true }).first()).toBeVisible();
  await expect(page.locator(".review-timeline .timeline-list").getByText("Browser workflow persisted this follow-up note.")).toBeVisible();

  await page.getByLabel("Assignee").selectOption("manager");
  await page.getByRole("button", { name: "Save assignment" }).click();
  await expect(page.getByText(/Assignment recorded/)).toBeVisible();

  await page.getByLabel("Reason").fill("Synthetic browser review set complete.");
  await page.getByRole("button", { name: "Lock review set" }).click();
  await expect(page.getByText("Review set locked.")).toBeVisible();
  await expect(page.getByText(/The review set is locked/)).toBeVisible();
  await page.screenshot({ path: "test-results/workbench-desktop.png", fullPage: true });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#/dashboard");
  await expect(page.getByRole("heading", { name: "Risk Dashboard" })).toBeVisible();
  const fitsViewport = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  expect(fitsViewport).toBe(true);
  await page.screenshot({ path: "test-results/workbench-mobile.png", fullPage: true });

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/#/sample");
  await expect(page.getByRole("heading", { name: "Testing sample" })).toBeVisible();
  await page.getByLabel("Sample name").fill("Browser testing sample");
  await page.getByLabel("Risk-directed entries").fill("2");
  await page.getByLabel("Random coverage count").fill("1");
  await page.getByRole("button", { name: "Create sample" }).click();
  await expect(page.getByText("Browser testing sample").first()).toBeVisible();
  await expect(page.getByText(/selected/).first()).toBeVisible();

  await page.goto("/#/workpapers");
  await expect(page.getByRole("heading", { name: "Workpapers" })).toBeVisible();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Generate final package" }).click();
  await downloadPromise;

  await page.goto("/#/activity");
  await expect(page.getByRole("heading", { name: "Audit trail" })).toBeVisible();
  await expect(page.getByText("Import Gl")).toBeVisible();
  await page.keyboard.press("Control+K");
  await expect(page.getByRole("dialog", { name: "Quick find" })).toBeVisible();
  await page.keyboard.press("Escape");

  expect(pageErrors).toEqual([]);
});
