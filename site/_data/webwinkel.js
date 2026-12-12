// Webshop (/winkel/, docs/winkel.md). Products and texts: site/_data/winkel.json
// (Pages CMS → Webwinkel).
//   open:   "Webwinkel staat open" in Pages CMS, or the test site (TESTSITE=aan).
//           Closed = /winkel/ shows the products with "binnenkort", and the
//           function refuses orders.
//   kopen:  open and online payment on (betalen.js): only then the shopping
//           cart and the order form are on the page.
import { readFileSync } from "node:fs";
import betalen from "./betalen.js";
import saveTheDate from "./saveTheDate.js";

// "Kingfisher · wit" -> "kingfisher-wit" (fixed name when office leaves it empty).
const vasteNaam = (naam) => String(naam).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
  .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);

const lees = (naam) => JSON.parse(readFileSync(new URL(`./${naam}.json`, import.meta.url), "utf8"));

export default function () {
  const winkel = lees("winkel");
  // Save the date (besluit 82): no webshop on jongerenzang.nl yet, so closed.
  const open = !saveTheDate() && (winkel.open === true || process.env.TESTSITE === "aan" || process.env.WINKEL === "aan");
  const producten = (winkel.producten || []).filter((p) => p.zichtbaar !== false && p.naam)
    .map((p) => ({ ...p, slug: p.slug || vasteNaam(p.naam) }));
  const lijst = producten.map((p) => ({
    ...p,
    prijs_cent: Math.round(Number(p.prijs) * 100),
    maten: (p.maten || []).filter((m) => m && m.naam),
    // Photos on the product page: the main photo first, then the others.
    fotos: [{ foto: p.foto, alt: p.alt }, ...(p.fotos || []).filter((f) => f && f.foto && f.foto !== p.foto)],
  }));
  const verzendkosten_cent = Math.round(Number(winkel.verzendkosten || 0) * 100);
  const gratis_verzenden_vanaf_cent = Math.round(Number(winkel.gratisVerzendenVanaf || 0) * 100);
  return {
    open,
    kopen: open && betalen().aan,
    verzenden: winkel.verzenden !== false,
    producten: lijst,
    verzendkosten_cent,
    gratis_verzenden_vanaf_cent,
    // Published at /winkel/producten.json for the function winkel-bestelling.
    publiek: {
      open,
      verzenden: winkel.verzenden !== false,
      verzendkosten_cent,
      gratis_verzenden_vanaf_cent,
      producten: lijst.map((p) => ({
        slug: p.slug, naam: p.naam, prijs_cent: p.prijs_cent, uitverkocht: p.uitverkocht === true,
        maten: p.maten.map((m) => ({ naam: m.naam, uitverkocht: m.uitverkocht === true })),
      })),
    },
  };
}
