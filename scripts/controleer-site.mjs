// Checks the built site (_site/) against the hard rules in CLAUDE.md.
// Runs in GitHub Actions after every change (also changes from Pages CMS),
// and locally with `npm run controle`. Explanation in Dutch: docs/controles.md
//
// Usage: node scripts/controleer-site.mjs [map] [--giften]
// No npm packages: only Node itself (besluit 31).
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, relative, extname } from "node:path";

const map = process.argv.slice(2).find((a) => !a.startsWith("--")) ?? "_site";
const giften = process.argv.includes("--giften");
const fouten = [];
const fout = (bestand, melding) => fouten.push(`${bestand}: ${melding}`);

if (!existsSync(map)) {
  console.error(`Map ${map} bestaat niet. Bouw eerst de site met: npm run build`);
  process.exit(1);
}

const alleBestanden = (dir) => readdirSync(dir).flatMap((naam) => {
  const pad = join(dir, naam);
  return statSync(pad).isDirectory() ? alleBestanden(pad) : [pad];
});
const bestanden = alleBestanden(map);
const rel = (pad) => "/" + relative(map, pad).split("\\").join("/");
const aanwezig = new Set(bestanden.map(rel));
const html = bestanden.filter((b) => b.endsWith(".html"));

// 1. Pages that must always exist. Missing = something broke a template.
// Save the date (besluit 82): ordering, Sterrenavond and Ontmoetingsreis are left out.
const { default: saveTheDate } = await import("../site/_data/saveTheDate.js");
const std = saveTheDate();
const verplicht = [
  "/index.html", "/404.html", "/_headers", "/robots.txt",
  "/tickets/bedankt/index.html", "/tickets/mijn/index.html",
  "/scan/index.html", "/beheer/index.html", "/welkom/index.html",
  "/geven/bedankt/index.html", "/geven/projecten.json",
  ...(std ? [] : [
    "/tickets/index.html", "/sterrenavond/index.html", "/sterrenavond/bedankt/index.html",
    // Ontmoetingsreis: on jongerenzang.nl until bonisa.nl is online (besluit 79).
    "/ontmoetingsreis/index.html",
    // Webshop Kingfisher (docs/winkel.md).
    "/winkel/index.html", "/winkel/mandje/index.html", "/winkel/bedankt/index.html", "/winkel/producten.json",
  ]),
  ...(giften ? ["/geven/index.html", "/geven/stoppen/index.html"] : []),
];
for (const p of verplicht) if (!aanwezig.has(p)) fout(p, "pagina ontbreekt");
if (std) {
  for (const p of ["/tickets/index.html", "/sterrenavond/index.html", "/ontmoetingsreis/index.html", "/winkel/index.html"]) {
    if (aanwezig.has(p)) fout(p, "staat op de site terwijl alleen de save the date aan staat (saveTheDate.js)");
  }
  if (!/Save the date/.test(readFileSync(join(map, "index.html"), "utf8"))) fout("/index.html", "geen save the date (saveTheDate.js)");
} else {
  // Full homepage: every block must be there. A template error can silently
  // cut the page off halfway (12 December 2026: everything after the look-back).
  const home = readFileSync(join(map, "index.html"), "utf8");
  for (const id of ["top", "thema", "terugblik", "bonisa", "programma", "tickets", "byc", "slot-titel"]) {
    if (!home.includes(`id="${id}"`)) fout("/index.html", `blok #${id} ontbreekt op de homepage`);
  }
}

// Pages with personal data or first names: never in search engines.
const altijdVerborgen = ["/scan/", "/beheer/", "/tickets/mijn/", "/welkom/", "/ontmoetingsreis/"];

// 2. Every HTML page.
const bestaat = (url) => {
  const pad = decodeURI(url.split("#")[0].split("?")[0]);
  if (pad === "" || pad === "/") return aanwezig.has("/index.html");
  if (aanwezig.has(pad)) return true;
  return aanwezig.has(pad.replace(/\/?$/, "/index.html"));
};

for (const bestand of html) {
  const naam = rel(bestand);
  const tekst = readFileSync(bestand, "utf8");
  const zonderScripts = tekst.replace(/<script\b[\s\S]*?<\/script>/gi, "");

  if (!/<html[^>]*\blang="nl"/.test(tekst)) fout(naam, 'mist <html lang="nl">');
  if (!/<title>[^<]+<\/title>/.test(tekst)) fout(naam, "mist een <title>");

  // Empty or broken data from a JSON file (for example a field left empty in Pages CMS).
  for (const woord of ["undefined", "[object Object]", "NaN", "Invalid Date", "Invalid DateTime"]) {
    const zichtbaar = zonderScripts.replace(/<[^>]+>/g, " ");
    if (zichtbaar.includes(woord)) fout(naam, `bevat "${woord}": een veld in site/_data/ is leeg of verkeerd ingevuld`);
  }

  // Layout belongs in site.css, not in style="" (CLAUDE.md).
  if (/\sstyle\s*=/.test(zonderScripts)) fout(naam, 'bevat style="": opmaak hoort in site/assets/css/site.css');

  // Every image needs an alt text (empty alt="" is allowed for decoration).
  for (const img of tekst.match(/<img\b[^>]*>/gi) ?? []) {
    if (!/\salt\s*=/.test(img)) fout(naam, `afbeelding zonder beschrijving (alt): ${img.slice(0, 80)}`);
  }

  // No scripts, styles, fonts, frames or images from other domains.
  const extern = [
    ...tekst.matchAll(/<script\b[^>]*\bsrc\s*=\s*"(https?:)?\/\/[^"]+"/gi),
    ...tekst.matchAll(/<link\b[^>]*\brel\s*=\s*"(?:stylesheet|preload|modulepreload|icon)"[^>]*\bhref\s*=\s*"(?:https?:)?\/\/[^"]+"/gi),
    ...tekst.matchAll(/<link\b[^>]*\bhref\s*=\s*"(?:https?:)?\/\/[^"]+"[^>]*\brel\s*=\s*"(?:stylesheet|preload|modulepreload|icon)"/gi),
    ...tekst.matchAll(/<(?:img|iframe|video|audio|source|embed)\b[^>]*\bsrc\s*=\s*"(?:https?:)?\/\/[^"]+"/gi),
  ];
  for (const m of extern) fout(naam, `laadt iets van een ander domein: ${m[0].slice(0, 100)}`);

  // Internal links and files must exist.
  const verwijzingen = [
    ...[...tekst.matchAll(/\s(?:href|src)\s*=\s*"(\/[^"/][^"]*|\/)"/gi)].map((m) => m[1]),
    ...[...tekst.matchAll(/\ssrcset\s*=\s*"([^"]+)"/gi)].flatMap((m) => m[1].split(",").map((s) => s.trim().split(/\s+/)[0])),
  ].filter((u) => u.startsWith("/") && !u.startsWith("//"));
  for (const url of new Set(verwijzingen)) if (!bestaat(url)) fout(naam, `verwijst naar ${url}, maar dat bestaat niet`);

  // Private pages always hidden from search engines.
  const map_ = naam.replace(/index\.html$/, "");
  if (altijdVerborgen.some((p) => map_.startsWith(p)) && !/<meta name="robots" content="noindex/.test(tekst)) {
    fout(naam, "moet altijd verborgen zijn voor zoekmachines (noindex)");
  }
}

// 2a. Webshop: every product in the published list has a price and a page.
if (aanwezig.has("/winkel/producten.json")) {
  const winkel = JSON.parse(readFileSync(join(map, "winkel", "producten.json"), "utf8"));
  for (const p of winkel.producten ?? []) {
    if (!Number.isInteger(p.prijs_cent) || p.prijs_cent < 1) fout("/winkel/producten.json", `${p.slug}: geen geldige prijs`);
    if (!aanwezig.has(`/winkel/${p.slug}/index.html`)) fout(`/winkel/${p.slug}/`, "productpagina ontbreekt");
  }
  // "Wie zijn wij" switched on in Pages CMS: the block must really be there
  // (a template error can cut the page off without a message).
  if (JSON.parse(readFileSync("site/_data/winkel.json", "utf8")).wieZijnWij === true
    && !readFileSync(join(map, "winkel", "index.html"), "utf8").includes('id="byc"')) {
    fout("/winkel/index.html", 'blok "Wie zijn wij" ontbreekt onderaan de webwinkel');
  }
  {
    const sticker = (JSON.parse(readFileSync("site/_data/winkel.json", "utf8")).sticker ?? "").trim();
    const heeft = readFileSync(join(map, "winkel", "index.html"), "utf8").includes('class="winkel-sticker"');
    if (sticker && !heeft) fout("/winkel/index.html", "sticker op de grote foto ontbreekt");
    if (!sticker && heeft) fout("/winkel/index.html", "lege sticker op de grote foto");
  }
  if (new Set((winkel.producten ?? []).map((p) => p.slug)).size !== (winkel.producten ?? []).length) {
    fout("/winkel/producten.json", "twee producten met hetzelfde adres (slug)");
  }
}

// 2b. Online payment off ("Online betalen staat aan" in Pages CMS, or the
// build variable BETALEN=aan): no page of jongerenzang.nl may start a payment
// at Mollie. The gift pages of bonisa.nl (/geven/) are not part of this.
const siteData = JSON.parse(readFileSync("site/_data/site.json", "utf8"));
if (siteData.betalenAan !== true && process.env.BETALEN !== "aan" && process.env.TESTSITE !== "aan") {
  for (const bestand of html) {
    const naam = rel(bestand);
    if (naam.startsWith("/geven/")) continue;
    const inhoud = readFileSync(bestand, "utf8");
    if (/action="[^"]*\/create-(order|gift)"/.test(inhoud) || /id="winkelformulier"|data-kopen[\s>]/.test(inhoud)) {
      fout(naam, "bestel-, winkel- of geefformulier staat op de site terwijl online betalen uit staat (betalen.js)");
    }
  }
}

// 2c. Test site (TESTSITE=aan): never in search engines, it takes test payments.
if (process.env.TESTSITE === "aan") {
  const robots = existsSync(join(map, "robots.txt")) ? readFileSync(join(map, "robots.txt"), "utf8") : "";
  if (!/^Disallow: \/\s*$/m.test(robots)) fout("/robots.txt", "de testsite moet alle zoekmachines weren (TESTSITE=aan)");
  for (const bestand of html) {
    if (!/<meta name="robots" content="noindex/.test(readFileSync(bestand, "utf8"))) fout(rel(bestand), "testsite zonder noindex (TESTSITE=aan)");
  }
}

// 3. CSS: no fonts or images from other domains.
for (const css of bestanden.filter((b) => b.endsWith(".css"))) {
  const tekst = readFileSync(css, "utf8");
  for (const m of tekst.matchAll(/(?:url\(\s*["']?|@import\s+["'])((?:https?:)?\/\/[^"')]+)/gi)) {
    fout(rel(css), `laadt iets van een ander domein: ${m[1]}`);
  }
}

// 4. Security headers for Cloudflare.
if (aanwezig.has("/_headers")) {
  const headers = readFileSync(join(map, "_headers"), "utf8");
  if (!/Content-Security-Policy: default-src 'self'/.test(headers)) fout("/_headers", "beveiligingsregel (Content-Security-Policy) ontbreekt of is versoepeld");
  for (const p of ["/scan/*", "/beheer/*", "/tickets/mijn/*", "/welkom/*", "/ontmoetingsreis/*"]) {
    const blok = headers.split(/\n(?=\S)/).find((b) => b.startsWith(p));
    if (!blok || !/X-Robots-Tag: noindex/.test(blok)) fout("/_headers", `${p} moet X-Robots-Tag: noindex hebben`);
  }
}

// 5. Photos: never with EXIF or GPS data (location of the photographer).
const metaMerken = {
  ".jpg": [Buffer.from("Exif\0\0")], ".jpeg": [Buffer.from("Exif\0\0")],
  ".png": [Buffer.from("eXIf")], ".webp": [Buffer.from("EXIF")],
};
for (const b of bestanden) {
  const merken = metaMerken[extname(b).toLowerCase()];
  if (!merken) continue;
  const inhoud = readFileSync(b);
  if (merken.some((m) => inhoud.includes(m))) fout(rel(b), "foto bevat EXIF-gegevens (mogelijk met locatie); zet foto's alleen via <img> op de site");
}

// 6. Media files: Cloudflare refuses files over 25 MB.
for (const b of bestanden) {
  if (statSync(b).size > 25 * 1024 * 1024) fout(rel(b), "groter dan 25 MB: Cloudflare zet dit niet online");
}

if (fouten.length) {
  console.error(`\n${fouten.length} probleem/problemen gevonden in ${map}/:\n`);
  for (const f of fouten) console.error(`  ✗ ${f}`);
  console.error("\nUitleg: docs/controles.md\n");
  process.exit(1);
}
console.log(`✓ ${html.length} pagina's en ${bestanden.length} bestanden in ${map}/ gecontroleerd: alles in orde.`);
