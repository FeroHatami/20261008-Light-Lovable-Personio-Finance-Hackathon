// Records the README demo (video + screenshots) from the running app. Requires: the mock server and the app
// running (see demo/README.md) and the `playwright` package. Usage: node demo/record.mjs <outDir>
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const APP = process.env.APP_URL ?? "http://127.0.0.1:5199";
const out = process.argv[2] ?? "demo-out";
mkdirSync(out, { recursive: true });
const W = 1280,
  H = 800;

const browser = await chromium.launch({ executablePath: process.env.CHROME });
const ctx = await browser.newContext({
  viewport: { width: W, height: H },
  recordVideo: { dir: out, size: { width: W, height: H } },
});
const page = await ctx.newPage();
const step = async (name, fn) => {
  try {
    await fn();
  } catch (e) {
    console.log(`step "${name}" skipped:`, e.message.split("\n")[0]);
  }
};
const goto = (path) =>
  page.evaluate((p) => {
    history.pushState({}, "", p);
    dispatchEvent(new PopStateEvent("popstate"));
  }, path);
const nav = (label) => page.getByRole("link", { name: label, exact: true }).first().click();
const shot = (name) => page.screenshot({ path: `${out}/${name}.png` });

await page.goto(APP);
await step("sign in", async () => {
  await page.getByText("Continue as demo user").click();
  await page.waitForSelector("text=How money flows", { timeout: 20000 });
});
await page.waitForTimeout(2500);
await shot("overview");

await step("process map drill-down", async () => {
  await page
    .locator("svg text, svg g")
    .filter({ hasText: /^Overdue$/ })
    .first()
    .click({ timeout: 3000 });
  await page.waitForTimeout(2000);
});
await step("collections", async () => {
  await nav("Collections");
  await page.waitForSelector("text=Who to chase today");
  await page.waitForTimeout(1800);
  await shot("collections");
});
await step("work an invoice", async () => {
  await page.getByRole("button", { name: "Work it" }).first().click();
  await page.waitForTimeout(900);
  await page.getByRole("button", { name: /Draft with AI/ }).click();
  await page.waitForTimeout(3000);
  await shot("collections-work-it");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(500);
});
await step("what-if", async () => {
  await nav("What-if");
  await page.waitForSelector("text=What happens if");
  await page.waitForTimeout(1200);
  await page.getByRole("button", { name: /Top 3 customers pay 30 days late/ }).click();
  await page.waitForTimeout(2200);
  await shot("what-if");
});
await step("recommend", async () => {
  await page.getByRole("button", { name: /Recommend/ }).click();
  await page.waitForTimeout(3200);
});
await step("forecast", async () => {
  await nav("Forecast");
  await page.waitForSelector("text=When the money actually arrives");
  await page.waitForTimeout(2800);
  await shot("forecast");
});
await step("invoice from anything", async () => {
  await nav("Invoice from anything");
  await page.getByText("Use example").click();
  await page.waitForTimeout(800);
  await page
    .getByRole("button", { name: /Extract|Draft|Create/ })
    .first()
    .click();
  await page.waitForTimeout(3200);
  await shot("invoice-from-anything");
});
await step("approvals", async () => {
  await page
    .getByRole("button", { name: /Approvals/ })
    .first()
    .click();
  await page.waitForTimeout(2600);
  await shot("approvals");
});
await page.waitForTimeout(500);

const video = page.video();
await ctx.close();
await browser.close();
console.log("video:", await video.path());
