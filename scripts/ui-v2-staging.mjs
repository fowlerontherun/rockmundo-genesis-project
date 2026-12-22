// Opt-in only. Keep storage state, screenshots and metrics outside the checkout.
import { chromium } from "playwright";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve, relative, isAbsolute } from "node:path";

const full = [
  "home", "character", "skills", "band", "songwriting", "song-manager",
  "recording-studio", "release-manager", "music/charts", "gigs", "stage-equipment",
  "tour-manager", "travel", "schedule", "education", "social/friends", "career",
  "finances", "finance/banking", "business", "crafting", "world-map", "cities",
  "family/timeline", "character/agreements", "broadcast-consent", "housing",
  "social/activities", "social/activities/new",
  "world/festivals", "media", "social", "inbox", "twaater",
].map(name => "/" + name);
const companion = [
  "", "/inbox", "/chat", "/social-checkin", "/results", "/band", "/gig-day",
  "/music-progress", "/feedback", "/share", "/alerts", "/money", "/charts",
  "/songs", "/health", "/travel", "/progression", "/education", "/festivals",
].map(name => "/mobile" + name);
const sizes = [[390,844], [768,1024], [1280,720], [1440,900], [1920,1080]];
const inventory = await readFile("docs/ui-v2/phase-20/routes.csv", "utf8");
for (const path of [...full, ...companion]) {
  if (!inventory.includes("\n" + path + ",")) throw Error("Route missing from inventory " + path);
}
if (process.argv.includes("--list")) {
  console.log({ full, companion, sizes });
  process.exit(0);
}

const { RM_STAGING_ORIGIN, RM_STORAGE_STATE, RM_EVIDENCE_DIR, VITE_UI_V2_ENABLED } = process.env;
if (!RM_STAGING_ORIGIN || !RM_STORAGE_STATE || !RM_EVIDENCE_DIR ||
    !["true", "false"].includes(VITE_UI_V2_ENABLED)) {
  throw Error("Specify staging origin, isolated session, evidence path and expected flag.");
}
const base = new URL(RM_STAGING_ORIGIN);
if (base.origin !== RM_STAGING_ORIGIN || (base.protocol !== "https:" && base.hostname !== "127.0.0.1")) {
  throw Error("Supply an HTTPS staging origin or loopback preview without a path.");
}
for (const path of [RM_EVIDENCE_DIR, RM_STORAGE_STATE]) {
  if (!isAbsolute(path) || !relative(process.cwd(), path).startsWith(".."+"/")) {
    throw Error("Use absolute paths outside this checkout.");
  }
}
const state = JSON.parse(await readFile(RM_STORAGE_STATE, "utf8"));
const session = state.origins.find(entry => entry.origin === base.origin);
if (!session) throw Error("No saved session for this origin.");
const enabled = VITE_UI_V2_ENABLED === "true";
const directory = resolve(RM_EVIDENCE_DIR, enabled ? "enabled" : "legacy");
await mkdir(directory, { recursive: true, mode: 0o700 });
const browser = await chromium.launch();
const results = [];
try {
  const context = await browser.newContext({
    storageState: { cookies: [], origins: [session] },
    reducedMotion: "reduce",
  });
  for (const [width, height] of sizes) {
    for (const path of [...full, ...companion]) {
      const mobile = companion.includes(path);
      const page = await context.newPage();
      const row = { path, width, height, enabled, databaseRequests: 0, httpErrors: 0, exceptions: 0 };
      page.on("pageerror", () => row.exceptions++);
      page.on("request", request => {
        if (new URL(request.url()).pathname.startsWith("/rest/v1/")) row.databaseRequests++;
      });
      page.on("response", response => { if (response.status() >= 400) row.httpErrors++; });
      try {
        await page.setViewportSize({ width, height });
        const started = Date.now();
        await page.goto(base.origin + path + (mobile ? "?mobile=1" : "?mobile=0&desktop=off"), {
          waitUntil: "domcontentloaded",
        });
        const main = page.locator(mobile ? "#mobile-main-content" : "#main-content");
        await main.waitFor({ state: "visible" });
        const root = page.locator(mobile ? ".rm-mobile" : ".fm-shell").first();
        if (await root.evaluate(el => el.classList.contains("rm-ui-v2")) !== enabled) {
          throw Error("Flag mismatch");
        }
        if (enabled) await page.locator('.rm-hud[role="group"]').first().waitFor({ state: "visible" });
        await page.waitForFunction(el => el.innerText.trim() && !el.querySelector('[aria-busy="true"]'),
          await main.elementHandle());
        await page.evaluate(() => document.fonts.ready);
        row.shellReadyMs = Date.now() - started;
        await page.evaluate(() => Promise.all([...document.images].filter(img =>
          img.getBoundingClientRect().top < innerHeight).map(img => img.decode().catch(() => undefined))));
        const url = new URL(page.url());
        if (url.origin !== base.origin || url.pathname !== path) throw Error("Redirect");
        row.overflow = await main.evaluate(el => Math.max(el.scrollWidth - el.clientWidth,
          document.documentElement.scrollWidth - innerWidth));
        row.file = width + "-" + path.slice(1).replaceAll("/", "-") + ".png";
        await page.screenshot({ path: resolve(directory, row.file), animations: "disabled" });
        row.status = row.exceptions || row.httpErrors || row.overflow > 1 ? "investigate" : "review";
      } catch (error) {
        row.status = "blocked";
        row.reason = ["Redirect", "Flag mismatch"].includes(error.message) ? error.message : error.name;
      } finally {
        await page.close();
        results.push(row);
        await writeFile(resolve(directory, "results.json"), JSON.stringify(results, null, 2), { mode: 0o600 });
      }
    }
  }
} finally {
  await browser.close();
}
if (results.some(row => row.status !== "review")) process.exitCode = 1;
