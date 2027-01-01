import { expect, test, type Page } from "@playwright/test";

const figure = (page: Page, panel: string, label: string) =>
  page.getByRole("region", { name: panel, exact: true }).locator("dl > div", { has: page.getByText(label, { exact: true }) }).locator("dd").first();
const tab = (page: Page, name: string) => page.getByRole("navigation", { name: "Project" }).getByRole("link", { name }).click();
const noSidewaysScroll = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);

test("complete demo workflow", async ({ page }, info) => {
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") problems.push(m.text()); });
  const shot = async (name: string) => { await noSidewaysScroll(page); await page.screenshot({ path: `test-results/shots/${info.project.name}-${name}.png`, fullPage: true }); };

  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Find the revenue your projects earned but never billed.");
  await shot("1-landing");
  await page.getByRole("button", { name: "Load demo project" }).click();
  await expect(page.getByText("Synthetic documents with prepared extraction results.")).toBeVisible();

  await tab(page, "Documents");
  await expect(page.getByRole("row", { name: /\.(pdf|docx|txt|csv)/ })).toHaveCount(9);
  await shot("2-documents");
  await page.getByRole("link", { name: "01-statement-of-work.pdf" }).click();
  await expect(page.getByText("4.4 Milestone M4, ERP and Billing Integrations")).toBeVisible();

  await tab(page, "Obligations");
  await expect(page.getByRole("article", { name: "Obligation M4" })).toContainText("$15,000.00");
  await expect(page.getByRole("article", { name: "Obligation CO-1" })).toContainText("Changes the amount of an earlier obligation: M3");
  await expect(page.getByRole("region", { name: "Change Order CO-4" })).toContainText("Execution not confirmed");
  await shot("3-obligations");
  await tab(page, "Evidence");
  await expect(page.getByRole("article", { name: "CO-4 response" })).toContainText("Ambiguous");
  await shot("4-evidence");
  await tab(page, "Invoices");
  await expect(page.getByText("Invoice INV-2066 is already imported. Skipped.")).toBeVisible();
  await expect(page.getByRole("row", { name: /Total invoiced/ })).toContainText("$90,000.00");
  await shot("5-invoices");

  await tab(page, "Overview");
  await page.getByRole("button", { name: "Run reconciliation" }).click();
  await expect(page).toHaveURL(/\/findings$/);
  await expect(figure(page, "Missed billing", "Potential")).toHaveText("$23,000.00");
  await expect(figure(page, "Missed billing", "Confirmed")).toHaveText("$0.00");
  await expect(page.getByRole("region", { name: "Scope exposure" })).toContainText("Custom sales analytics export");
  await expect(page.getByRole("region", { name: "Insufficient evidence" })).toContainText("CO-4");
  await shot("6-findings");

  await page.getByRole("link", { name: "M4: accepted milestone not invoiced" }).click();
  await expect(page.getByText("Confirming our acceptance of Milestone M4")).toBeVisible();
  await page.getByRole("radio", { name: /^Confirm/ }).check();
  await page.getByLabel("Note (optional)").fill("Finance checked the ledger.");
  await page.getByRole("button", { name: "Record decision" }).click();
  await expect(page.getByText("Needs review to confirmed")).toBeVisible();
  await shot("7-finding");

  await tab(page, "Findings");
  await expect(figure(page, "Missed billing", "Potential")).toHaveText("$8,000.00");
  await expect(figure(page, "Missed billing", "Confirmed")).toHaveText("$15,000.00");
  await expect(figure(page, "Missed billing", "Total identified")).toHaveText("$23,000.00");
  await page.getByLabel("Type").selectOption("underbilled");
  await page.getByRole("button", { name: "Apply filters" }).click();
  await expect(page.getByRole("link", { name: /^M2/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /^M4/ })).toHaveCount(0);

  await tab(page, "Report");
  await expect(page.getByRole("heading", { name: "Revenue assurance assessment" })).toBeVisible();
  await expect(page.getByRole("table", { name: "Reconciliation statement" })).toContainText("$118,000.00");
  await expect(page.getByRole("cell", { name: "M3: Core Portal Build, as changed by CO-1" })).toBeVisible();
  await shot("8-report");
  const csv = await page.request.get(page.url().replace("/projects/", "/api/projects/").replace(/report$/, "report.csv"));
  expect(await csv.text()).toContain("M4: accepted milestone not invoiced,Confirmed,yes,USD,15000.00,0.00,15000.00");

  await page.goto("/dashboard");
  await expect(figure(page, "Billing discrepancies", "Confirmed")).toHaveText("$15,000.00");
  await shot("9-dashboard");
  expect(problems).toEqual([]);
});

test("real project without a model provider", async ({ page }) => {
  await page.goto("/projects/new");
  await page.getByLabel("Customer name").fill("Borealis Freight");
  await page.getByLabel("Project name").fill("Tracking API");
  await page.getByLabel("Original contract value").fill("10,000.00");
  await page.getByLabel("Period start").fill("2026-01-01");
  await page.getByLabel("Period end").fill("2026-06-30");
  await page.getByRole("button", { name: "Create assessment" }).click();
  await expect(page.getByText("Automatic extraction is unavailable")).toBeVisible();

  await page.locator('input[type="file"]').setInputFiles([
    { name: "sow.txt", mimeType: "text/plain", buffer: Buffer.from("Milestone M1, API build. Fee: $10,000.00, billable on written acceptance.") },
    { name: "invoices.csv", mimeType: "text/csv", buffer: Buffer.from("Inv,When,What,Amount\nA-1,03/31/2026,M1 deposit,4000\n") },
    { name: "notes.exe", mimeType: "application/octet-stream", buffer: Buffer.from("MZ") },
  ]);
  await expect(page.getByText("Unsupported file type. Use PDF, DOCX, TXT or CSV.")).toBeVisible();
  await page.getByLabel("Category for sow.txt").selectOption("contract");
  await page.getByRole("button", { name: "Upload 2 files" }).click();
  await expect(page.getByRole("link", { name: "sow.txt" })).toBeVisible();

  await page.getByRole("link", { name: "Map columns and import" }).click();
  await expect(page.getByRole("button", { name: "Import invoices" })).toBeDisabled();
  await page.getByLabel("Invoice number").selectOption("Inv");
  await page.getByLabel("Invoice date").selectOption("When");
  await page.getByLabel("Line description").selectOption("What");
  await page.getByLabel("Date format").selectOption("mdy");
  await expect(page.getByRole("cell", { name: "2026-03-31" })).toBeVisible();
  await page.getByRole("button", { name: "Import invoices" }).click();
  await expect(page.getByText("1 rows: 1 imported")).toBeVisible();

  await tab(page, "Obligations");
  await page.getByText("Add an obligation").click();
  await page.getByLabel("Reference").fill("M1");
  await page.getByLabel("Description").fill("API build");
  await page.getByRole("textbox", { name: "Amount" }).fill("10000");
  await page.getByLabel("Exact quotation").fill("Fee: $12,000.00, billable on acceptance");
  await page.getByRole("button", { name: "Save and confirm" }).click();
  await expect(page.getByText("That quotation was not found in the source document.")).toBeVisible();
  await page.getByLabel("Exact quotation").fill("Fee: $10,000.00, billable on written acceptance.");
  await page.getByRole("button", { name: "Save and confirm" }).click();
  await expect(page.getByRole("article", { name: "Obligation M1" })).toContainText("Matches the source");

  await tab(page, "Overview");
  await page.getByRole("button", { name: "Delete project" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete project" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByText("Tracking API")).toHaveCount(0);
});

test("live extraction asks for authorisation and leaves results for review", async ({ browser }, info) => {
  test.skip(info.project.name !== "desktop", "One run is enough for the shared live server");
  const page = await browser.newPage({ baseURL: "http://127.0.0.1:3103" });
  await page.goto("/projects/new");
  await page.getByLabel("Customer name").fill("Borealis Freight");
  await page.getByLabel("Project name").fill("Live run");
  await page.getByLabel("Original contract value").fill("10000");
  await page.getByLabel("Period start").fill("2026-01-01");
  await page.getByLabel("Period end").fill("2026-06-30");
  await page.getByRole("button", { name: "Create assessment" }).click();
  await page.locator('input[type="file"]').setInputFiles({ name: "sow.txt", mimeType: "text/plain", buffer: Buffer.from("Milestone M1, API build. Fee: $10,000.00, billable on written acceptance.") });
  await page.getByLabel("Category for sow.txt").selectOption("contract");
  await page.getByRole("button", { name: "Upload 1 file" }).click();
  await expect(page.getByText("will be sent to Anthropic (stand-in-model)")).toBeVisible();
  await page.getByRole("button", { name: "Send and extract" }).click();
  await expect(page.getByText("Last extraction finished")).toHaveCount(0);
  await page.getByLabel("I am authorised to send these documents to this provider.").check();
  await page.getByRole("button", { name: "Send and extract" }).click();
  await expect(page.getByText("Last extraction finished")).toBeVisible({ timeout: 15_000 });
  await tab(page, "Obligations");
  await expect(page.getByRole("article", { name: "Obligation M1" })).toContainText("Needs review");
  await expect(page.getByRole("article", { name: "Obligation M1" })).toContainText("Matches the source");
  await expect(page.getByText("Execution not confirmed")).toBeVisible();
  await page.close();
});

test("refuses cross-site uploads and unknown hosts", async ({ request }) => {
  const upload = await request.post("/api/projects/x/documents", { headers: { origin: "https://example.com" }, multipart: { category: "other" } });
  expect(upload.status()).toBe(403);
  expect((await request.get("/dashboard", { headers: { host: "evil.example" } })).status()).toBe(403);
});
