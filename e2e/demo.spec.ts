import { expect, test, type Page } from "@playwright/test";

const figure = (page: Page, panel: string, label: string) =>
  page.getByRole("region", { name: panel, exact: true }).locator("dl > div", { has: page.getByText(label, { exact: true }) }).locator("dd").first();
const tab = (page: Page, name: string) => page.getByRole("navigation", { name: "Project", exact: true }).getByRole("link", { name }).click();
const noSidewaysScroll = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);

test("complete demo workflow", async ({ page }, info) => {
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") problems.push(m.text()); });
  const shot = async (name: string) => { await noSidewaysScroll(page); await page.screenshot({ path: `test-results/shots/${info.project.name}-${name}.png`, fullPage: true }); };

  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Find the revenue you’ve already earned.");
  await shot("1-landing");
  await page.getByRole("button", { name: "Explore the demo" }).first().click();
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
  const m1 = page.getByRole("article", { name: "Obligation M1" });
  await m1.getByText("Correct M1").click();
  const form = (await m1.getByLabel("Exact quotation").boundingBox())!;
  expect(form.x + form.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  await m1.getByText("Correct M1").click();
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
  // A table on wide screens, a list on narrow ones.
  const m3 = page.getByRole(info.project.name === "mobile" ? "listitem" : "row").filter({ hasText: "M3: Core Portal Build, as changed by CO-1" }).filter({ visible: true });
  await expect(m3).toContainText("$37,000.00");
  await shot("8-report");
  const csv = await page.request.get(page.url().replace("/projects/", "/api/projects/").replace(/report$/, "report.csv"));
  expect(csv.headers()["content-disposition"]).toContain("quorent-demo-findings.csv");
  expect(await csv.text()).toContain("M4: accepted milestone not invoiced,Confirmed,yes,USD,15000.00,0.00,15000.00");

  await page.goto("/dashboard");
  // The demo keeps its own section and never adds to the business totals.
  await expect(page.getByRole("region", { name: "Demonstration" })).toContainText("$15,000.00");
  await expect(page.getByRole("region", { name: /^Billing discrepancies/ })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Assessments" })).not.toContainText("Acme");
  await shot("9-dashboard");
  expect(problems).toEqual([]);
});

test("public page explains the product and its demonstrations can be controlled", async ({ page }, info) => {
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") problems.push(m.text()); });
  const outside: string[] = [];
  page.on("request", (r) => { if (!r.url().startsWith("http://127.0.0.1") && !r.url().startsWith("data:")) outside.push(r.url()); });
  await page.goto("/");
  await expect(page).toHaveTitle("Quorent");

  const demo = page.getByTestId("hero-demo");
  await demo.scrollIntoViewIfNeeded();
  await expect(demo).toHaveAttribute("data-stage", "2");
  await demo.getByRole("button", { name: "Pause" }).click();
  const held = await demo.getAttribute("data-stage");
  await page.waitForTimeout(3500);
  await expect(demo).toHaveAttribute("data-stage", held!);
  await demo.getByRole("button", { name: "Play" }).click();
  await expect(demo).toHaveAttribute("data-stage", "6", { timeout: 16_000 });
  await expect(demo.getByText("$23,000", { exact: true })).toBeVisible();
  await expect(demo.getByRole("button", { name: "Replay" })).toBeVisible();

  const steps = page.getByRole("tablist", { name: "Product walkthrough" });
  await steps.getByRole("tab", { name: "Extract obligations" }).click();
  await expect(page.getByRole("tabpanel", { name: "Extract obligations" })).toContainText("Needs review");
  await page.keyboard.press("ArrowRight");
  await expect(steps.getByRole("tab", { name: "Match delivery evidence" })).toBeFocused();
  await expect(page.getByRole("tabpanel", { name: "Match delivery evidence" })).toContainText("Confirming our acceptance of Milestone M4");
  await page.keyboard.press("End");
  await expect(page.getByRole("tabpanel", { name: "Review findings" })).toContainText("$15,000");

  await page.getByRole("tab", { name: /^M2/ }).click();
  await expect(page.getByRole("tabpanel", { name: /^M2/ })).toContainText("INV-2048");

  // Every in-page link leads somewhere.
  for (const href of await page.locator('a[href^="#"]').evaluateAll((links) => links.map((a) => a.getAttribute("href")!))) await expect(page.locator(href)).toHaveCount(1);
  if (info.project.name === "mobile") {
    await page.getByRole("button", { name: "Open menu" }).click();
    await page.getByRole("navigation", { name: "Menu" }).getByRole("link", { name: "How it works" }).click();
    await expect(page.getByRole("button", { name: "Open menu" })).toHaveAttribute("aria-expanded", "false");
    await page.getByRole("button", { name: "Open menu" }).click();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("button", { name: "Open menu" })).toBeVisible();
  }
  await noSidewaysScroll(page);
  expect(await page.content()).not.toMatch(/revenue[-_ ]?lens/i);
  expect(outside).toEqual([]);
  expect(problems).toEqual([]);
});

test("reduced motion shows the finished demonstration", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const demo = page.getByTestId("hero-demo");
  await expect(demo.getByText("$23,000", { exact: true })).toBeVisible();
  await page.waitForTimeout(2500);
  await expect(demo).toHaveAttribute("data-stage", "6");
  await expect(demo.getByRole("button")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Conservative with uncertainty" })).toHaveCSS("opacity", "1");
});

test("new projects appear in the navigation at once", async ({ page }, info) => {
  await page.goto("/dashboard");
  if (info.project.name === "mobile") await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("link", { name: "New assessment" }).first().click();
  for (const [label, value] of [["Customer name", "Cobalt Retail"], ["Project name", "Store locator"], ["Original contract value", "5000"], ["Period start", "2026-01-01"], ["Period end", "2026-03-31"]] as const) await page.getByLabel(label).fill(value);
  await page.getByRole("button", { name: "Create assessment" }).click();
  await expect(page.getByRole("navigation", { name: "Project", exact: true }).getByRole("link", { name: "Documents" })).toHaveAttribute("aria-current", "page");
  await tab(page, "Overview");
  await page.getByRole("button", { name: "Delete project" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete project" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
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

test("real totals leave out the demo and go out of date with their records", async ({ page }, info) => {
  const shot = async (name: string) => { await noSidewaysScroll(page); await page.screenshot({ path: `test-results/shots/${info.project.name}-${name}.png`, fullPage: true }); };
  const open = async (path: string) => { await page.goto(`${project}${path}`); };
  await page.goto("/projects/new");
  for (const [label, value] of [["Customer name", "Delta Foods"], ["Project name", "Stock app"], ["Original contract value", "10000"], ["Period start", "2026-01-01"], ["Period end", "2026-06-30"]] as const) await page.getByLabel(label).fill(value);
  await page.getByRole("button", { name: "Create assessment" }).click();
  await page.waitForURL(/\/projects\/[^/]+\/documents$/);
  await expect(page.getByRole("region", { name: "What an assessment needs" })).toContainText("Every invoice and credit note, including drafts and voids.");
  const project = new URL(page.url()).pathname.match(/^\/projects\/[^/]+/)![0];
  await page.locator('input[type="file"]').setInputFiles([
    { name: "sow.txt", mimeType: "text/plain", buffer: Buffer.from("M1, Stock app. Fee: $10,000.00, payable when this agreement is signed.") },
    { name: "invoices.csv", mimeType: "text/csv", buffer: Buffer.from("invoice_number,invoice_date,line_description,amount,currency,status\nA-1,2026-03-31,Deposit for the stock app,4000,USD,Paid\n") },
  ]);
  await page.getByLabel("Category for sow.txt").selectOption("contract");
  await page.getByRole("button", { name: "Upload 2 files" }).click();
  await page.getByRole("link", { name: "Map columns and import" }).click();
  await page.getByRole("button", { name: "Import invoices" }).click();
  await expect(page.getByText("1 rows: 1 imported")).toBeVisible();
  await open("/obligations");
  await page.getByText("Add an obligation").click();
  await page.getByLabel("Reference").fill("M1");
  await page.getByLabel("Description").fill("Stock app");
  await page.getByLabel("Becomes billable on").selectOption("execution");
  await page.getByRole("textbox", { name: "Amount" }).fill("10000");
  await page.getByLabel("Exact quotation").fill("Fee: $10,000.00, payable when this agreement is signed.");
  await page.getByRole("button", { name: "Save and confirm" }).click();
  await expect(page.getByRole("article", { name: "Obligation M1" })).toBeVisible();

  await open("");
  await expect(page.getByText("Before you reconcile")).toBeVisible();
  await shot("10-readiness");
  await page.getByRole("button", { name: "Run reconciliation" }).click();
  await expect(page).toHaveURL(/\/findings$/);
  await page.goto("/dashboard");
  await expect(page.getByRole("region", { name: "Billing discrepancies" })).toContainText("From 1 up-to-date assessment");
  await expect(page.getByRole("region", { name: "Billing discrepancies" })).not.toContainText("23,000");

  // Change a record while a finding is open in this tab.
  await open("/findings");
  await page.getByRole("region", { name: "Insufficient evidence" }).getByRole("link").first().click();
  await page.getByRole("radio", { name: /^Defer/ }).check();
  await page.getByLabel(/^Note/).fill("Waiting for the signed copy.");
  const other = await page.context().newPage();
  await other.goto(`${project}/obligations`);
  await other.getByText("Correct M1").click();
  await other.getByRole("article", { name: "Obligation M1" }).getByRole("textbox", { name: "Amount" }).fill("9000");
  await other.getByRole("article", { name: "Obligation M1" }).getByLabel("Exact quotation").fill("");
  await other.getByRole("article", { name: "Obligation M1" }).getByRole("button", { name: /Save/ }).click();
  await expect(other.getByText("The findings are out of date")).toBeVisible();
  await other.close();
  await page.getByRole("button", { name: "Record decision" }).click();
  // The server refuses it, and the page shows why.
  await expect(page.getByText("The findings are out of date")).toBeVisible();
  await expect(page.getByText("Decisions are closed until the reconciliation has been run again.")).toBeVisible();
  await expect(page.getByRole("region", { name: "Review history" })).toContainText("No decisions yet.");

  for (const path of ["", "/documents", "/obligations", "/evidence", "/invoices", "/findings", "/report"]) {
    await open(path);
    await expect(page.getByText(path === "/report" ? "Out of date. Do not share or rely on these amounts." : "The findings are out of date").first(), path || "overview").toBeVisible();
    await noSidewaysScroll(page);
  }
  await expect(page.getByRole("button", { name: /Print/ })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /CSV/ })).toHaveCount(0);
  await shot("11-stale-report");
  expect((await page.request.get(`/api${project}/report.csv`)).status()).toBe(409);
  await page.goto("/dashboard");
  await expect(page.getByText("1 assessment is left out of the totals")).toBeVisible();
  await expect(page.getByRole("region", { name: /^Billing discrepancies/ })).toHaveCount(0);
  await shot("12-stale-dashboard");
  await page.getByRole("button", { name: "Run reconciliation again for Stock app" }).click();
  await expect(page).toHaveURL(/\/findings$/);
  await expect(page.getByText("The findings are out of date")).toHaveCount(0);
  await page.goto("/dashboard");
  await expect(page.getByRole("region", { name: "Billing discrepancies" })).toBeVisible();
  await open("");
  await page.getByRole("button", { name: "Delete project" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete project" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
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
