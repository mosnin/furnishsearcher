// Usage: node scripts/qa/shot.cjs <baseUrl> <outDir> <route> [<route>...]
// Full-page screenshots at desktop (1440) and mobile (390), logging page/console errors.
// Scrolls each page first so <Reveal> content below the fold is shown.
// QA_OFFLINE_CLERK=1: for sandboxes that cannot reach Clerk (start `next dev` with
// placeholder Clerk keys). Seeds dev cookies so the handshake redirect is skipped and
// aborts requests to the placeholder host.
const { chromium } = require("playwright");
const fs = require("fs");

const offline = process.env.QA_OFFLINE_CLERK === "1";

async function scrollThrough(page) {
  await page.evaluate(async () => {
    const step = Math.max(200, Math.floor(window.innerHeight * 0.8));
    for (let y = 0; y < document.documentElement.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 120));
    }
    window.scrollTo(0, 0);
  });
}

(async () => {
  const [base, out, ...routes] = process.argv.slice(2);
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch(offline ? { args: ["--no-proxy-server"] } : {});
  for (const [w, h, tag] of [[1440, 900, "desktop"], [390, 844, "mobile"]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    if (offline) {
      await ctx.addCookies([
        { name: "__clerk_db_jwt", value: "dvb_placeholder", url: base },
        { name: "__client_uat", value: "0", url: base },
      ]);
    }
    const page = await ctx.newPage();
    if (offline) {
      await page.route("**/*", (route) => {
        const req = route.request();
        const url = req.url();
        if (!url.startsWith(base)) return url.includes("example.com") ? route.abort() : route.continue();
        const headers = { ...req.headers() };
        delete headers["sec-fetch-dest"];
        if (req.isNavigationRequest()) headers["accept"] = "*/*";
        return route.continue({ headers });
      });
    }
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e).slice(0, 300)));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text().slice(0, 300)));
    for (const r of routes) {
      try {
        await page.goto(base + r, { waitUntil: offline ? "load" : "networkidle", timeout: 120000 });
      } catch (e) {
        errors.push(`goto ${r}: ${e.message.slice(0, 160)}`);
      }
      await page.waitForTimeout(1200);
      await scrollThrough(page).catch(() => undefined);
      await page.waitForTimeout(700);
      const name = `${tag}-${r.replace(/[^a-z0-9]+/gi, "_") || "home"}.png`;
      await page.screenshot({ path: `${out}/${name}`, fullPage: true });
      console.log(`${tag} ${r} -> ${out}/${name}`);
    }
    if (errors.length) console.log(`[${tag}] console/page errors:\n` + [...new Set(errors)].join("\n"));
    await ctx.close();
  }
  await browser.close();
})();
