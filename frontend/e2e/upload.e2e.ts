import { test, expect, type Page } from "@playwright/test";

async function signInAsGuest(page: Page) {
  await page.goto("/#/signin");
  await page.getByRole("button", { name: "Continue as guest", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Business overview", exact: true })
  ).toBeVisible();
}

/** A small transaction export in the raw UCI format (US dates, C-invoices). */
function uciStyleCsv() {
  const lines = ["Invoice,StockCode,Description,Quantity,InvoiceDate,Price,Customer ID,Country"];
  const start = Date.UTC(2011, 5, 1);
  let invoice = 540000;
  for (let day = 0; day < 120; day++) {
    const date = new Date(start + day * 86_400_000);
    const stamp = `${date.getUTCMonth() + 1}/${date.getUTCDate()}/${date.getUTCFullYear()} 10:15`;
    lines.push(`${invoice++},85123A,WHITE HANGING HEART T-LIGHT HOLDER,${6 + (day % 5) * 3},${stamp},2.55,17850,United Kingdom`);
    lines.push(`${invoice++},22423,"REGENCY CAKESTAND 3 TIER",${1 + (day % 3)},${stamp},12.75,13047,United Kingdom`);
    lines.push(`${invoice++},POST,POSTAGE,1,${stamp},18.00,12583,France`);
    if (day % 17 === 0) lines.push(`C${invoice++},85123A,WHITE HANGING HEART T-LIGHT HOLDER,-2,${stamp},2.55,17850,United Kingdom`);
  }
  return lines.join("\n");
}

test("upload a UCI-style CSV, run the analysis and open it in the dashboard", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));

  await signInAsGuest(page);
  await page.getByRole("link", { name: "Upload data" }).click();
  await expect(page.getByRole("heading", { name: "Analyse your sales data" })).toBeVisible();

  await page.getByTestId("file-input").setInputFiles({
    name: "online-retail-extract.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(uciStyleCsv()),
  });

  // Columns are detected automatically.
  await expect(page.getByLabel("Date column")).toHaveValue("4");
  await expect(page.getByLabel("Product ID column")).toHaveValue("1");
  await expect(page.getByLabel("Quantity column")).toHaveValue("3");
  await expect(page.getByLabel("Unit price column")).toHaveValue("5");
  await page.getByRole("button", { name: "Continue" }).click();

  await page.getByRole("button", { name: "Run analysis" }).click();
  await expect(page.getByText("Analysis complete")).toBeVisible({ timeout: 30000 });

  const table = page.locator(".results-table tbody tr");
  await expect(table).toHaveCount(2);
  await expect(page.locator(".results-table")).not.toContainText("POSTAGE");
  await expect(page.getByText("Postage, fees and adjustments")).toBeVisible();

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download results" }).click();
  expect((await download).suggestedFilename()).toBe("online-retail-extract-results.csv");

  await page.getByRole("button", { name: "Open in dashboard" }).first().click();
  await expect(page).toHaveURL(/#\/app$/);
  await expect(page.getByText("uploaded dataset").first()).toBeVisible();
  await expect(page.locator("#product-select option")).toHaveCount(2);
  await expect(page.getByLabel("Dataset")).toContainText("online retail extract");

  // Switch back to the bundled sample.
  await page.getByLabel("Dataset").selectOption("sample");
  await expect(page.locator("#product-select option")).toHaveCount(20);

  expect(errors).toEqual([]);
});

test("sample data runs end to end and is listed as a saved analysis", async ({ page }) => {
  await signInAsGuest(page);
  await page.goto("/#/upload");

  await page.getByRole("button", { name: "Try with sample data" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Dataset name").fill("Demo store");
  await page.getByRole("button", { name: "Run analysis" }).click();

  await expect(page.getByRole("heading", { name: "Demo store" })).toBeVisible({ timeout: 30000 });
  await expect(page.locator(".results-table tbody tr")).toHaveCount(6);

  await page.getByRole("button", { name: "Analyse another file" }).click();
  await expect(page.getByText("Saved analyses")).toBeVisible();
  await expect(page.locator(".saved-item")).toContainText("Demo store");
});

test("explains files that cannot be analysed", async ({ page }) => {
  await signInAsGuest(page);
  await page.goto("/#/upload");

  await page.getByTestId("file-input").setInputFiles({
    name: "too-short.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("date,sku,qty,price\n2026-01-01,A,3,2\n2026-01-02,A,4,2\n"),
  });
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Run analysis" }).click();

  await expect(page.getByRole("alert")).toContainText("enough history");
});

test("dashboard switches to a new upload automatically and every step has a back button", async ({ page }) => {
  await signInAsGuest(page);
  await page.getByRole("link", { name: "Upload data" }).click();

  // Step 1 → back to dashboard
  await page.getByRole("button", { name: "Back to dashboard" }).first().click();
  await expect(page).toHaveURL(/#\/app$/);
  await page.goto("/#/upload");

  // Step 2 → back to upload
  await page.getByRole("button", { name: "Try with sample data" }).click();
  await expect(page.getByText("Check the column mapping")).toBeVisible();
  await page.locator(".back-button").click();
  await expect(page.getByText("Drop your CSV here")).toBeVisible();

  // Step 3 → back to mapping
  await page.getByRole("button", { name: "Try with sample data" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Configure the analysis")).toBeVisible();
  await page.locator(".back-button").click();
  await expect(page.getByText("Check the column mapping")).toBeVisible();

  // Run, then results → back to configuration
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Dataset name").fill("Auto switch store");
  await page.getByRole("button", { name: "Run analysis" }).click();
  await expect(page.getByText("The dashboard now shows this dataset.")).toBeVisible({ timeout: 30000 });
  await expect(page.getByText("Expected profit: default vs optimised plan")).toBeVisible();
  await page.locator(".back-button").click();
  await expect(page.getByText("Configure the analysis")).toBeVisible();

  // Without pressing "Open in dashboard", the dashboard already shows the upload.
  await page.getByRole("link", { name: "Dashboard" }).click();
  await expect(page.getByText("uploaded dataset").first()).toBeVisible();
  await expect(page.locator("#product-select option")).toHaveCount(6);
  await expect(page.getByLabel("Dataset")).toHaveValue(/^ds_/);
});
