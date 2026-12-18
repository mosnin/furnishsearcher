// Usage: node scripts/qa/shot.cjs <baseUrl> <outDir> <desktop,mobile> <route>... (routes: scripts/qa/routes.txt)
// Start next dev with placeholder auth/Convex env when the sandbox blocks them; external requests are aborted.
const { chromium } = require("playwright");
const fs = require("fs");
async function scrollThrough(page) {
  await page.evaluate(async () => {
    const step = Math.max(200, Math.floor(window.innerHeight * 0.8));
    for (let y = 0; y < document.documentElement.scrollHeight; y += step) {
      window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 120));
    }
    window.scrollTo(0, 0);
  });
}
(async () => {
  const [base, out, tagsArg, ...routes] = process.argv.slice(2);
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ args: ["--no-proxy-server"] });
  const report = {};
  const vps = [[1440, 900, "desktop"], [390, 844, "mobile"]].filter(v => tagsArg.split(",").includes(v[2]));
  for (const [w, h, tag] of vps) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    await ctx.addCookies([
      { name: "__clerk_db_jwt", value: "dvb_placeholder", url: base },
      { name: "__client_uat", value: "0", url: base },
    ]);
    const page = await ctx.newPage();
    const failed = [];
    await page.route("**/*", (route) => {
      const req = route.request(); const url = req.url();
      if (!url.startsWith(base)) { failed.push(url.slice(0,120)); return route.abort(); }
      const headers = { ...req.headers() }; delete headers["sec-fetch-dest"];
      if (req.isNavigationRequest()) headers["accept"] = "*/*";
      return route.continue({ headers });
    });
    let errors = [];
    page.on("pageerror", (e) => errors.push("PAGEERR " + String(e).slice(0, 300)));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text().slice(0, 300)));
    for (const r of routes) {
      errors = []; failed.length = 0;
      let status = null;
      try { const resp = await page.goto(base + r, { waitUntil: "load", timeout: 180000 }); status = resp && resp.status(); }
      catch (e) { errors.push(`goto: ${e.message.slice(0, 160)}`); }
      await page.waitForTimeout(2500);
      await scrollThrough(page).catch(() => undefined);
      await page.waitForTimeout(900); await page.addStyleTag({content:"nextjs-portal{display:none!important}"}).catch(()=>{});
      const info = await page.evaluate(() => {
        const de = document.documentElement;
        const over = [];
        for (const el of document.querySelectorAll("body *")) {
          const r = el.getBoundingClientRect();
          if (r.width > 0 && r.right > window.innerWidth + 1 && getComputedStyle(el).position !== "fixed") {
            over.push((el.tagName + "." + (el.className && el.className.baseVal === undefined ? String(el.className) : "")).slice(0,80) + " right=" + Math.round(r.right));
            if (over.length > 6) break;
          }
        }
        const imgs = [...document.images].filter(i => i.complete && i.naturalWidth === 0).length;
        return { url: location.pathname + location.search, title: document.title, scrollW: de.scrollWidth, clientW: de.clientWidth, height: de.scrollHeight, over, brokenImgs: imgs,
          h1: [...document.querySelectorAll("h1")].map(h => h.innerText.slice(0,80)), headers: document.querySelectorAll("header").length, footers: document.querySelectorAll("footer").length };
      }).catch(e => ({ err: String(e) }));
      const name = `${tag}-${r.replace(/[^a-z0-9]+/gi, "_").replace(/^_|_$/g,"") || "home"}.png`;
      await page.screenshot({ path: `${out}/${name}`, fullPage: true }).catch(e => errors.push("shot " + e.message.slice(0,100)));
      report[`${tag} ${r}`] = { status, ...info, errors: [...new Set(errors)].slice(0, 12), blocked: [...new Set(failed.map(u => new URL(u).host))] };
      console.log(`${tag} ${r} ${status} -> ${name}`);
    }
    await ctx.close();
  }
  await browser.close();
  const rp = `${out}/report-${tagsArg}-${Date.now()}.json`;
  fs.writeFileSync(rp, JSON.stringify(report, null, 1));
  console.log(rp);
})();
