// Takes the review screenshots. Start the app on an empty DATA_DIR first, then: node scripts/review-screenshots.mjs http://127.0.0.1:3110 [only]
import fs from "node:fs";
import { chromium } from "@playwright/test";

const [base = "http://127.0.0.1:3000", only = ""] = process.argv.slice(2);
const out = "review/screenshots";
const sizes = { desktop: { width: 1440, height: 900 }, laptop: { width: 1180, height: 760 }, tablet: { width: 820, height: 1180 }, mobile: { width: 390, height: 844 } };
const browser = await chromium.launch();
const setup = await browser.newPage({ baseURL: base });
await setup.goto("/dashboard");
const load = setup.getByRole("button", { name: "Load demo project" });
if (await load.count()) {
  await load.click();
  await setup.waitForURL(/projects\/[0-9a-f-]+$/);
  await setup.getByRole("button", { name: "Run reconciliation" }).click();
  await setup.waitForURL(/findings$/);
  await setup.goto("/projects/new");
  for (const [label, value] of [["Customer name", "Example customer (synthetic)"], ["Project name", "Import example"], ["Original contract value", "100000"], ["Period start", "2026-02-01"], ["Period end", "2026-09-30"]]) await setup.getByLabel(label).fill(value);
  await setup.getByRole("button", { name: "Create assessment" }).click();
  await setup.waitForURL(/documents$/);
  await setup.locator('input[type="file"]').setInputFiles("demo/acme/08-invoice-export.csv");
  await setup.getByRole("button", { name: "Upload 1 file" }).click();
  await setup.getByRole("link", { name: "Map columns and import" }).waitFor();
  // A small real-style project whose records change after it was reconciled.
  await setup.goto("/projects/new");
  for (const [label, value] of [["Customer name", "Example customer (synthetic)"], ["Project name", "Out-of-date example"], ["Original contract value", "10000"], ["Period start", "2026-01-01"], ["Period end", "2026-06-30"]]) await setup.getByLabel(label).fill(value);
  await setup.getByRole("button", { name: "Create assessment" }).click();
  await setup.waitForURL(/projects\/[0-9a-f-]+\/documents$/);
  await setup.locator('input[type="file"]').setInputFiles({ name: "agreement.txt", mimeType: "text/plain", buffer: Buffer.from("M1, Stock app. Fee: $10,000.00, payable when this agreement is signed.") });
  await setup.getByLabel("Category for agreement.txt").selectOption("contract");
  await setup.getByRole("button", { name: "Upload 1 file" }).click();
  await setup.getByRole("link", { name: "agreement.txt" }).waitFor();
  const project = setup.url().replace(/\/documents$/, "");
  await setup.goto(`${project}/obligations`);
  await setup.getByText("Add an obligation").click();
  await setup.getByLabel("Reference").fill("M1");
  await setup.getByLabel("Description").fill("Stock app");
  await setup.getByRole("textbox", { name: "Amount" }).fill("10000");
  await setup.getByLabel("Becomes billable on").selectOption("execution");
  await setup.getByRole("button", { name: "Save and confirm" }).click();
  await setup.getByRole("article", { name: "Obligation M1" }).waitFor();
  await setup.goto(project);
  await setup.getByRole("button", { name: "Run reconciliation" }).click();
  await setup.waitForURL(/findings$/);
  await setup.goto(`${project}/documents`);
  await setup.locator('input[type="file"]').setInputFiles({ name: "minutes.txt", mimeType: "text/plain", buffer: Buffer.from("Minutes of the monthly meeting.") });
  await setup.getByLabel("Category for minutes.txt").selectOption("other");
  await setup.getByRole("button", { name: "Upload 1 file" }).click();
  await setup.getByRole("link", { name: "minutes.txt" }).waitFor();
}
await setup.goto("/dashboard");
const href = (name) => setup.getByRole("table").getByRole("link", { name }).getAttribute("href");
const stale = await href("Out-of-date example");
const demo = await href("Acme Customer Portal Redevelopment");
const other = await href("Import example");
await setup.goto(`${other}/documents`);
const importing = await setup.getByRole("link", { name: "Map columns and import" }).getAttribute("href");
await setup.goto(`${demo}/findings`);
const finding = await setup.getByRole("link", { name: /^M4/ }).getAttribute("href");
await setup.goto(`${stale}/findings`);
const staleFinding = await setup.getByRole("link", { name: /^M1/ }).getAttribute("href");
await setup.close();

const pages = [["02-dashboard", "/dashboard"], ["03-overview", demo], ["04-documents", `${demo}/documents`], ["05-obligations", `${demo}/obligations`], ["06-evidence", `${demo}/evidence`], ["07a-invoices", `${demo}/invoices`],
  ["07b-invoice-import", importing], ["08-findings", `${demo}/findings`], ["09-finding-detail", finding], ["10-report", `${demo}/report`], ["11-new-assessment", "/projects/new"], ["12-upload-empty-project", `${other}/documents`],
  ["13-readiness", other], ["14-stale-findings", `${stale}/findings`], ["15-stale-finding-detail", staleFinding], ["16-stale-report", `${stale}/report`]];
const problems = [];
await Promise.all(Object.entries(sizes).map(async ([size, viewport]) => {
  const dir = `${out}/${size}`;
  fs.mkdirSync(dir, { recursive: true });
  const page = await browser.newPage({ baseURL: base, viewport });
  page.on("pageerror", (e) => problems.push(`${size}: ${e.message}`));
  page.on("console", (m) => { if (["error", "warning"].includes(m.type())) problems.push(`${size}: ${m.text()}`); });
  const check = async (name) => {
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    // Also catches content that a clipped section would hide.
    const cut = await page.evaluate(() => [...document.querySelectorAll("main :is(h1, h2, h3, p, button, a, table, img, input, select, figure, dd)")].filter((n) => {
      const box = n.getBoundingClientRect();
      return box.width > 1 && box.right > document.documentElement.clientWidth + 1 && !n.closest(".overflow-x-auto, details:not([open])");
    }).map((n) => n.tagName + " " + (n.textContent ?? "").slice(0, 40)));
    if (cut.length) problems.push(`${size} ${name}: cut off: ${cut.slice(0, 3).join("; ")}`);
    if (wide > 0) problems.push(`${size} ${name}: ${wide}px wider than the window`);
  };
  if (!only || "01-landing".includes(only)) {
    await page.goto("/");
    const stages = size === "desktop" || size === "mobile";
    if (stages) await page.getByTestId("hero-demo").scrollIntoViewIfNeeded();
    for (let stage = 1; stages && stage <= 6; stage++) {
      await page.waitForSelector(`[data-testid="hero-demo"][data-stage="${stage}"]`);
      await page.waitForTimeout(1800);
      if (stage === 1 && size === "desktop") await page.screenshot({ path: `${dir}/01-landing-first-view-start.png` });
      await page.getByTestId("hero-demo").screenshot({ path: `${dir}/01-hero-stage-${stage}.png` });
    }
    if (!stages) { await page.emulateMedia({ reducedMotion: "reduce" }); await page.reload(); await page.waitForTimeout(400); }
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${dir}/01-landing-first-view.png` });
    await page.evaluate(() => document.querySelectorAll(".reveal").forEach((n) => { n.dataset.visible = ""; }));
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await page.waitForTimeout(900);
    await check("landing");
    await page.screenshot({ path: `${dir}/01-landing-full.png`, fullPage: true });
    const tabs = page.getByRole("tablist", { name: "Product walkthrough" });
    for (const [i, tab] of (stages ? await tabs.getByRole("tab").all() : []).entries()) {
      await tab.click();
      await page.waitForTimeout(450);
      await page.locator("#how-it-works").screenshot({ path: `${dir}/01-walkthrough-${i + 1}.png` });
    }
  }
  for (const [name, url] of pages) {
    if (only && !name.includes(only)) continue;
    await page.goto(url, { waitUntil: "networkidle" });
    await page.waitForTimeout(250);
    await check(name);
    await page.screenshot({ path: `${dir}/${name}.png`, fullPage: true });
  }
  if (size === "desktop" && (!only || "report".includes(only))) { await page.goto(`${demo}/report`, { waitUntil: "networkidle" }); await page.pdf({ path: `${out}/report.pdf`, format: "Letter", preferCSSPageSize: true });
    await page.goto(`${stale}/report`, { waitUntil: "networkidle" }); await page.pdf({ path: `${out}/report-out-of-date.pdf`, format: "Letter", preferCSSPageSize: true }); }
  await page.close();
}));
await browser.close();
console.log(problems.length ? problems.join("\n") : "No overflow, console errors or warnings.");
