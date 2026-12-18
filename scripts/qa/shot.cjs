// Usage: node shot.cjs <baseUrl> <outDir> <route> [<route>...]
const { chromium } = require("playwright");
const fs = require("fs");
(async () => {
  const [base, out, ...routes] = process.argv.slice(2);
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  for (const [w, h, tag] of [[1440, 900, "desktop"], [390, 844, "mobile"]]) {
    const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e).slice(0, 300)));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text().slice(0, 300)));
    for (const r of routes) {
      try {
        await page.goto(base + r, { waitUntil: "networkidle", timeout: 60000 });
      } catch (e) { errors.push(`goto ${r}: ${e.message.slice(0, 120)}`); }
      await page.waitForTimeout(1200);
      const name = `${tag}-${r.replace(/[^a-z0-9]+/gi, "_") || "home"}.png`;
      await page.screenshot({ path: `${out}/${name}`, fullPage: true });
      console.log(`${tag} ${r} -> ${out}/${name}`);
    }
    if (errors.length) console.log(`[${tag}] console/page errors:\n` + [...new Set(errors)].join("\n"));
    await page.close();
  }
  await browser.close();
})();
