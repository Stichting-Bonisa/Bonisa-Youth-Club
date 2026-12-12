// Browser test: opens the built site (_site/) in Chromium, on a laptop and on
// a phone, with the same security headers as Cloudflare (from _site/_headers).
// Fails on JavaScript errors, blocked resources (CSP), missing files and pages
// that are wider than a phone. Explanation in Dutch: docs/controles.md
//
// With online payment off (betalen.js) it checks that /tickets/ shows no form;
// with BETALEN=aan it tests the order form.
// Usage: node scripts/browsertest.mjs [--giften]
// Needs Playwright, installed only for this test (not in package.json):
//   npm install --no-save playwright@1.63.0 && npx playwright install chromium
import { createServer } from "node:http";
import { readFileSync, existsSync, statSync } from "node:fs";
import { join, extname, normalize } from "node:path";
import { chromium } from "playwright";

const MAP = "_site";
const giften = process.argv.includes("--giften");
// Same switch as site/_data/betalen.js. The build and this test must use the same value.
const betalen = JSON.parse(readFileSync("site/_data/site.json", "utf8")).betalenAan === true
  || process.env.BETALEN === "aan" || process.env.TESTSITE === "aan";
// Same switch as site/_data/webwinkel.js: buying in the webshop needs both.
const winkelOpen = JSON.parse(readFileSync("site/_data/winkel.json", "utf8")).open === true
  || process.env.WINKEL === "aan" || process.env.TESTSITE === "aan";
const winkelKopen = winkelOpen && betalen;

// Headers that Cloudflare sends for every page ("/*" block in _headers).
const headersTekst = readFileSync(join(MAP, "_headers"), "utf8");
const blok = headersTekst.split(/\n(?=\S)/).find((b) => b.startsWith("/*")) ?? "";
const headers = Object.fromEntries(blok.split("\n").slice(1)
  .map((r) => r.trim()).filter((r) => r && !r.startsWith("#") && !r.startsWith("!"))
  .map((r) => [r.slice(0, r.indexOf(":")), r.slice(r.indexOf(":") + 1).trim()]));
delete headers["Strict-Transport-Security"]; // local test runs on http

const types = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".mjs": "text/javascript",
  ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
  ".webp": "image/webp", ".woff2": "font/woff2", ".pdf": "application/pdf", ".mp4": "video/mp4", ".mp3": "audio/mpeg" };

const server = createServer((req, res) => {
  let pad = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
  let bestand = join(MAP, pad);
  if (existsSync(bestand) && statSync(bestand).isDirectory()) bestand = join(bestand, "index.html");
  const gevonden = existsSync(bestand);
  if (!gevonden) bestand = join(MAP, "404.html");
  res.writeHead(gevonden ? 200 : 404, { ...headers, "Content-Type": types[extname(bestand)] ?? "application/octet-stream" });
  res.end(readFileSync(bestand));
});
await new Promise((ok) => server.listen(8080, "127.0.0.1", ok));
const BASIS = "http://localhost:8080";

// Save the date (besluit 82): only the pages that exist then.
const { default: saveTheDate } = await import("../site/_data/saveTheDate.js");
const std = saveTheDate();
const paginas = ["/", "/tickets/bedankt/", "/tickets/mijn/", "/scan/", "/beheer/", "/welkom/", "/bestaat-niet/", "/geven/bedankt/",
  ...(std ? [] : ["/tickets/", "/sterrenavond/", "/sterrenavond/bedankt/", "/ontmoetingsreis/", "/ontmoetingsreis/hugo/",
    "/winkel/", "/winkel/wereld-blauw/", "/winkel/sokken-wit/", "/winkel/mandje/", "/winkel/bedankt/"]),
  ...(giften ? ["/geven/", "/geven/stoppen/"] : [])];
const schermen = [
  { naam: "laptop", viewport: { width: 1280, height: 800 } },
  { naam: "telefoon", viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true },
];

// The functions (Supabase) do not run in this test; calls to them may fail.
const isFuncties = (url) => !url.startsWith(BASIS);

const fouten = [];
const browser = await chromium.launch();
try {
  for (const scherm of schermen) {
    const context = await browser.newContext({ viewport: scherm.viewport, isMobile: scherm.isMobile, hasTouch: scherm.hasTouch });
    for (const pad of paginas) {
      const page = await context.newPage();
      const melding = (m) => fouten.push(`${pad} (${scherm.naam}): ${m}`);
      page.on("pageerror", (e) => melding(`JavaScript-fout: ${e.message}`));
      page.on("console", (m) => {
        if (m.type() !== "error") return;
        const tekst = m.text();
        if (/Failed to load resource|ERR_CONNECTION_REFUSED|Failed to fetch|NetworkError/.test(tekst)) return; // handled below
        melding(`fout in de console: ${tekst}`);
      });
      page.on("response", (r) => {
        if (r.url().startsWith(BASIS) && r.status() === 404 && r.url() !== BASIS + pad) melding(`bestand ontbreekt: ${r.url().slice(BASIS.length)}`);
      });
      page.on("requestfailed", (r) => {
        if (!isFuncties(r.url())) melding(`laden mislukt: ${r.url()}`);
      });
      await page.goto(BASIS + pad, { waitUntil: "networkidle" });

      // Nothing may stick out on a phone (CLAUDE.md: works at phone width).
      const breed = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (breed > 1) melding(`pagina is ${breed} px te breed voor het scherm`);

      // Every page has one main heading.
      if (await page.locator("h1").count() < 1) melding("geen hoofdkop (h1)");
      await page.close();
    }

    // The order form: the + button raises the number and the total.
    const page = await context.newPage();
    page.on("pageerror", (e) => fouten.push(`/tickets/ (${scherm.naam}): JavaScript-fout: ${e.message}`));
    await page.goto(BASIS + "/tickets/", { waitUntil: "networkidle" });
    const aantal = page.getByLabel(/Aantal tickets/);
    if (!betalen) {
      if (await page.locator("#bestelformulier").count()) fouten.push(`/tickets/ (${scherm.naam}): bestelformulier staat er, terwijl online betalen uit staat`);
    } else if (await aantal.count()) {
      const voor = await aantal.inputValue();
      await page.getByRole("button", { name: "Eén ticket meer" }).first().click();
      const na = await aantal.inputValue();
      if (Number(na) !== Number(voor) + 1) fouten.push(`/tickets/ (${scherm.naam}): de knop + verhoogt het aantal niet (${voor} → ${na})`);
    } else {
      fouten.push(`/tickets/ (${scherm.naam}): bestelformulier niet gevonden`);
    }
    await page.close();

    // Webshop: choose a size, add to the cart, see it in the cart.
    if (std) { await context.close(); continue; } // save the date: no webshop
    const winkel = await context.newPage();
    winkel.on("pageerror", (e) => fouten.push(`/winkel/ (${scherm.naam}): JavaScript-fout: ${e.message}`));
    await winkel.goto(BASIS + "/winkel/sokken-wit/", { waitUntil: "networkidle" });
    const knop = winkel.getByRole("button", { name: /^In mandje/ });
    if (!winkelKopen) {
      if (await knop.count()) fouten.push(`/winkel/ (${scherm.naam}): knop "In mandje" staat er, terwijl bestellen uit staat`);
    } else {
      await winkel.locator(".keuzes--maten label").first().click();
      await knop.click();
      const teller = (await winkel.locator("[data-mandteller]").first().textContent())?.trim();
      if (teller !== "1") fouten.push(`/winkel/ (${scherm.naam}): de teller van het mandje staat op ${teller}, niet op 1`);
      await winkel.goto(BASIS + "/winkel/mandje/", { waitUntil: "networkidle" });
      if (await winkel.locator("[data-regels] li").count() !== 1) fouten.push(`/winkel/mandje/ (${scherm.naam}): het product staat niet in het mandje`);
      const totaal = (await winkel.locator("[data-totaal]").textContent()) ?? "";
      if (!/12,50/.test(totaal)) fouten.push(`/winkel/mandje/ (${scherm.naam}): totaal is "${totaal}", verwacht € 12,50`);
      const breed = await winkel.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (breed > 1) fouten.push(`/winkel/mandje/ (${scherm.naam}): pagina is ${breed} px te breed met een product erin`);
    }
    await winkel.close();
    await context.close();
  }
} finally {
  await browser.close();
  server.close();
}

if (fouten.length) {
  console.error(`\n${fouten.length} probleem/problemen in de browser:\n`);
  for (const f of [...new Set(fouten)]) console.error(`  ✗ ${f}`);
  console.error("\nUitleg: docs/controles.md\n");
  process.exit(1);
}
console.log(`✓ ${paginas.length} pagina's getest op laptop en telefoon: geen fouten.`);
