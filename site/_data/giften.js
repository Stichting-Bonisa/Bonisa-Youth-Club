// Gift pages (/geven/) are only built when the build variable GIFTEN_PAGINAS
// is "aan" (see eleventy.config.js). The Ontmoetingsreis pages, /geven/bedankt/
// and /geven/projecten.json are always built (besluit 79). Locally, all gift
// pages: npm run start:giften.
// Docs: docs/giften.md and docs/ontmoetingsreis.md
import { readFileSync } from "node:fs";

const lees = (naam) => JSON.parse(readFileSync(new URL(`./${naam}.json`, import.meta.url), "utf8"));

// "Annemarie" -> "annemarie", "Zoë" -> "zoe", "Jan Willem" -> "jan-willem".
function vasteNaam(naam) {
  return naam.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50);
}

export default function () {
  const { projecten } = lees("projecten");
  const reis = lees("ontmoetingsreis");
  // Every participant of the trip is a gift project of their own
  // ("reis-<slug>"), so gifts, progress and the export are per participant.
  // Only the first name is required in Pages CMS: everything else may stay
  // empty. A missing "vaste naam" is made from the first name.
  const reisDeelnemers = (reis.deelnemers || [])
    .filter((d) => d.voornaam && d.open !== false)
    .map((d) => {
      const slug = d.slug || vasteNaam(d.voornaam);
      return {
        ...d,
        slug,
        project: {
          slug: `reis-${slug}`,
          naam: `${reis.titel}: ${d.voornaam}`,
          doel: reis.doelPerDeelnemer,
          bank: Number(d.bank) || 0,
        },
      };
    });
  return {
    paginas: process.env.GIFTEN_PAGINAS === "aan",
    // Only open projects get a page and can receive gifts.
    openProjecten: projecten.filter((p) => p.open),
    reisDeelnemers,
    // The whole group together: one progress bar on /ontmoetingsreis/.
    reisGroep: {
      slug: reisDeelnemers.map((d) => d.project.slug).join(","),
      naam: reis.titel,
      doel: reis.doelPerDeelnemer * reisDeelnemers.length,
      bank: reisDeelnemers.reduce((som, d) => som + (Number(d.bank) || 0), 0),
    },
  };
}
