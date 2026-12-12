// `npm run controle`: the same checks GitHub runs on every change, locally.
// Builds the site twice (as jongerenzang.nl, and with the donation pages on),
// checks both, and checks for keys in the repository.
// Explanation in Dutch: docs/controles.md
import { execSync } from "node:child_process";
import { rmSync } from "node:fs";

const stap = (titel, opdracht, env = {}) => {
  console.log(`\n▶ ${titel}`);
  execSync(opdracht, { stdio: "inherit", env: { ...process.env, ...env } });
};

try {
  stap("Geen sleutels in de repository", "node scripts/controleer-geheimen.mjs");
  rmSync("_site", { recursive: true, force: true });
  stap("Site bouwen met geefpagina's", "npx eleventy --quiet", { GIFTEN_PAGINAS: "aan" });
  stap("Site controleren (met geefpagina's)", "node scripts/controleer-site.mjs _site --giften");
  rmSync("_site", { recursive: true, force: true });
  stap("Site bouwen zoals jongerenzang.nl", "npx eleventy --quiet", { GIFTEN_PAGINAS: "" });
  stap("Site controleren", "node scripts/controleer-site.mjs _site");
  rmSync("_site", { recursive: true, force: true });
  stap("Site bouwen zoals de testsite (workers.dev)", "npx eleventy --quiet", { GIFTEN_PAGINAS: "", TESTSITE: "aan" });
  stap("Testsite controleren", "node scripts/controleer-site.mjs _site", { TESTSITE: "aan" });
  rmSync("_site", { recursive: true, force: true });
  stap("Site opnieuw bouwen zoals jongerenzang.nl", "npx eleventy --quiet", { GIFTEN_PAGINAS: "" });
  console.log("\n✓ Alle controles geslaagd.\n");
} catch {
  console.error("\n✗ Een controle is mislukt; zie hierboven wat er mis is.\n");
  process.exit(1);
}
