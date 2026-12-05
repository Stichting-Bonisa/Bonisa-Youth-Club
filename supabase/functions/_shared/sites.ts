// Which website sells an event (column events.site, besluit 75).
// Explanation in Dutch: docs/ticketsysteem.md ("Evenementen op bonisa.nl")
//
// jongerenzang  SITE_URL, ticket mail from MAIL_FROM ("Katwijkse Jongerenzang")
// bonisa        BONISA_SITE_URL (empty = GIFTEN_SITE_URL), ticket mail from
//               BONISA_MAIL_FROM (empty = GIFTEN_MAIL_FROM), "Stichting Bonisa"
import { env, tabel } from "./algemeen.ts";

export type Site = "jongerenzang" | "bonisa";

export type SiteGegevens = {
  url: string;
  afzender: { email: string; naam: string; antwoordAan?: string };
  // Ticket mail: greeting, colours, footer. Bonisa addresses people with "u".
  mail: { aanhef: (voornaam: string) => string; kleur: string; knopKleur: string; voet: string; u: boolean };
};

const zonderSlash = (s: string) => s.replace(/\/$/, "");

export function siteGegevens(site: string | null | undefined): SiteGegevens {
  if (site === "bonisa") {
    return {
      url: zonderSlash(env("BONISA_SITE_URL", false) || env("GIFTEN_SITE_URL")),
      afzender: {
        email: env("BONISA_MAIL_FROM", false) || env("GIFTEN_MAIL_FROM"),
        naam: env("BONISA_MAIL_FROM_NAAM", false) || "Stichting Bonisa",
        antwoordAan: env("BONISA_MAIL_REPLY_TO", false) || env("GIFTEN_MAIL_REPLY_TO", false),
      },
      mail: {
        aanhef: (v) => `Fijn dat u erbij bent, ${v}!`,
        kleur: "#2f5a1a",
        knopKleur: "#2f5a1a",
        voet: "Stichting Bonisa · Hart voor Azië",
        u: true,
      },
    };
  }
  return {
    url: zonderSlash(env("SITE_URL")),
    afzender: {
      email: env("MAIL_FROM"),
      naam: env("MAIL_FROM_NAAM", false) || "Katwijkse Jongerenzang",
      antwoordAan: env("MAIL_REPLY_TO", false),
    },
    mail: {
      aanhef: (v) => `Je bent erbij, ${v}!`,
      kleur: "#4d8b2c",
      knopKleur: "#475836",
      voet: "Stichting Bonisa · Bonisa Youth Club",
      u: false,
    },
  };
}

// Site and order page of an event, by its fixed name. Unknown event: the
// ticket page of jongerenzang.nl, as before.
export async function evenementSite(slug: string): Promise<{ site: Site; pagina: string }> {
  if (/^[a-z0-9-]{1,60}$/.test(slug)) {
    const rijen = await tabel(`events?slug=eq.${slug}&select=site,pagina`) as { site: Site; pagina: string }[];
    if (rijen.length) return rijen[0];
  }
  return { site: "jongerenzang", pagina: "/tickets/" };
}
