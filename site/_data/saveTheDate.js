// jongerenzang.nl shows only a "save the date" homepage until the full site is
// switched on ("Volledige site op jongerenzang.nl" in Pages CMS, site.json
// volledigeSite). The test site (TESTSITE=aan) always shows the full site, and
// so does a build with VOLLEDIGE_SITE=aan (GitHub checks). Besluit 81,
// docs/livegang.md. Also used by eleventy.config.js to skip pages.
import { readFileSync } from "node:fs";

export default function saveTheDate() {
  const site = JSON.parse(readFileSync(new URL("./site.json", import.meta.url), "utf8"));
  return site.volledigeSite !== true
    && process.env.TESTSITE !== "aan"
    && process.env.VOLLEDIGE_SITE !== "aan";
}
