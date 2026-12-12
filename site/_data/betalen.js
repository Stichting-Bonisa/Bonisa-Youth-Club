// One switch for everything that makes a payment at Mollie: the ticket order
// forms (/tickets/, /sterrenavond/) and the gift form of the Ontmoetingsreis.
// Off = the site is online, but no form starts a payment; visitors see
// "binnenkort" instead. Turn it on once Mollie is live (docs/livegang.md).
//   - "Online betalen staat aan" in Pages CMS (site.json, betalenAan)
//   - or the build variable BETALEN=aan (GitHub checks, local testing)
//   - or the build variable TESTSITE=aan (the workers.dev test site, testsite.js)
import { readFileSync } from "node:fs";

export default function () {
  const site = JSON.parse(readFileSync(new URL("./site.json", import.meta.url), "utf8"));
  return {
    aan: site.betalenAan === true || process.env.BETALEN === "aan" || process.env.TESTSITE === "aan",
    tekst: site.tekstZonderBetalen || "Online betalen kan binnenkort.",
  };
}
