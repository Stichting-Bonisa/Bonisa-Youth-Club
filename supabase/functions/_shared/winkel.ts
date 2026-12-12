// Webshop of the Bonisa Youth Club: product list, prices, Mollie, mails.
// Explanation in Dutch: docs/winkel.md
import {
  bedragInEuro, centNaarEuro, env, euroNaarCent, log, type MollieBetaling, mollieVerzoek, rpc,
} from "./algemeen.ts";
import { verstuurMail } from "./mail.ts";

// The shop uses its own Mollie website profile, linked to the balance of the
// BYC, so its own key (besluit 84). Money goes to the bank account of that balance.
const sleutel = () => env("MOLLIE_WINKEL_API_KEY");
export const winkelSite = () => (env("WINKEL_SITE_URL", false) || env("SITE_URL")).replace(/\/$/, "");

function webhookUrl(): string {
  const functies = env("PUBLIC_FUNCTIONS_URL", false);
  // Locally Mollie cannot call us; the thank-you page checks the status itself.
  return functies ? `${functies}/winkel-webhook?forceFunctionRegion=eu-central-1` : "";
}

// --- Product list -----------------------------------------------------------
// What office keeps in Pages CMS (site/_data/winkel.json), as published by the
// website at /winkel/producten.json. Kept for one minute.
export type Maat = { naam: string; uitverkocht: boolean };
export type Product = { slug: string; naam: string; prijs_cent: number; maten: Maat[]; uitverkocht: boolean };
export type Productlijst = {
  open: boolean;
  verzenden: boolean;
  verzendkosten_cent: number;
  gratis_verzenden_vanaf_cent: number;
  producten: Product[];
};
let cache: { tijd: number; lijst: Productlijst } | null = null;

export async function productlijst(): Promise<Productlijst> {
  if (!cache || Date.now() - cache.tijd > 60_000) {
    const url = env("WINKEL_PRODUCTEN_URL", false) || `${winkelSite()}/winkel/producten.json`;
    const antwoord = await fetch(url, { headers: { Accept: "application/json" } });
    if (!antwoord.ok) throw new Error(`Product list gave ${antwoord.status}`);
    const data = await antwoord.json();
    cache = {
      tijd: Date.now(),
      lijst: {
        open: data?.open === true,
        verzenden: data?.verzenden !== false,
        verzendkosten_cent: Number.isInteger(data?.verzendkosten_cent) ? data.verzendkosten_cent : 0,
        gratis_verzenden_vanaf_cent: Number.isInteger(data?.gratis_verzenden_vanaf_cent) ? data.gratis_verzenden_vanaf_cent : 0,
        producten: Array.isArray(data?.producten) ? data.producten : [],
      },
    };
  }
  return cache.lijst;
}

// --- Calculating an order -------------------------------------------------------
export class WinkelFout extends Error {}

export type Mandregel = { slug: string; maat?: string; aantal: number };
export type Regel = { slug: string; naam: string; maat: string; aantal: number; prijs_cent: number };

// Prices always from the published list, never from the browser. Same product
// and size twice: added together. Throws WinkelFout with a code.
export function berekenBestelling(lijst: Productlijst, mand: unknown, levering: string) {
  if (!lijst.open) throw new WinkelFout("winkel_dicht");
  if (levering !== "afhalen" && levering !== "verzenden") throw new WinkelFout("ongeldige_levering");
  if (levering === "verzenden" && !lijst.verzenden) throw new WinkelFout("ongeldige_levering");
  if (!Array.isArray(mand) || mand.length === 0) throw new WinkelFout("lege_winkelmand");
  if (mand.length > 30) throw new WinkelFout("te_veel_regels");

  const regels = new Map<string, Regel>();
  for (const m of mand as Record<string, unknown>[]) {
    const slug = String(m?.slug ?? "");
    const maatNaam = String(m?.maat ?? "").trim();
    const aantal = Number(m?.aantal);
    if (!Number.isInteger(aantal) || aantal < 1 || aantal > 20) throw new WinkelFout("ongeldig_aantal");
    const p = lijst.producten.find((x) => x.slug === slug);
    if (!p || !Number.isInteger(p.prijs_cent) || p.prijs_cent < 1) throw new WinkelFout("onbekend_product");
    if (p.uitverkocht) throw new WinkelFout("uitverkocht");
    const maten = Array.isArray(p.maten) ? p.maten : [];
    let maat = "";
    if (maten.length) {
      const gevonden = maten.find((x) => x.naam === maatNaam);
      if (!gevonden) throw new WinkelFout("kies_maat");
      if (gevonden.uitverkocht) throw new WinkelFout("uitverkocht");
      maat = gevonden.naam;
    }
    const sleutel = `${p.slug}|${maat}`;
    const eerder = regels.get(sleutel);
    const totaalAantal = (eerder?.aantal ?? 0) + aantal;
    if (totaalAantal > 20) throw new WinkelFout("ongeldig_aantal");
    regels.set(sleutel, { slug: p.slug, naam: p.naam, maat, aantal: totaalAantal, prijs_cent: p.prijs_cent });
  }

  const lijstRegels = [...regels.values()];
  const subtotaal = lijstRegels.reduce((s, r) => s + r.aantal * r.prijs_cent, 0);
  if (lijstRegels.reduce((s, r) => s + r.aantal, 0) > 50) throw new WinkelFout("ongeldig_aantal");
  const gratis = lijst.gratis_verzenden_vanaf_cent > 0 && subtotaal >= lijst.gratis_verzenden_vanaf_cent;
  const verzendkosten = levering === "verzenden" && !gratis ? lijst.verzendkosten_cent : 0;
  return { regels: lijstRegels, subtotaal, verzendkosten, totaal: subtotaal + verzendkosten };
}

// --- Mollie -----------------------------------------------------------------
export function maakWinkelBetaling(b: { bestellingId: string; nummer: number; totaalCent: number }) {
  const webhook = webhookUrl();
  return mollieVerzoek<MollieBetaling>("/payments", {
    method: "POST",
    headers: { "Idempotency-Key": b.bestellingId },
    body: JSON.stringify({
      amount: { currency: "EUR", value: centNaarEuro(b.totaalCent) },
      description: `Webwinkel BYC, bestelling W-${b.nummer}`,
      redirectUrl: `${winkelSite()}/winkel/bedankt/?bestelling=${b.bestellingId}`,
      ...(webhook ? { webhookUrl: webhook } : {}),
      locale: "nl_NL",
      metadata: { winkelbestelling_id: b.bestellingId },
    }),
  }, sleutel());
}

// Used by the webhook and, as a backup, by the thank-you page (winkelinfo).
export async function verwerkWinkelBetaling(paymentId: string) {
  // Never trust the caller: always ask Mollie itself.
  const b = await mollieVerzoek<MollieBetaling>(`/payments/${encodeURIComponent(paymentId)}`, {}, sleutel());
  const resultaat = await rpc<{ resultaat: string; status?: string; bestelling_id?: string }>("verwerk_winkel_betaling", {
    p_payment_id: b.id,
    p_mollie_status: b.status,
    p_bedrag_cent: bedragInEuro(b.amount),
    p_terugbetaald_cent: euroNaarCent(b.amountRefunded?.value) + euroNaarCent(b.amountChargedBack?.value),
  });
  if (resultaat.status === "betaald" && resultaat.bestelling_id) await naBetaling(resultaat.bestelling_id);
  return resultaat;
}

// After payment: confirmation to the buyer and a notice to the BYC. Both are
// safe to run again. An error is thrown on, so Mollie tries again later.
async function naBetaling(id: string) {
  const fouten: string[] = [];
  for (const soort of ["koper", "byc"] as const) {
    try {
      await verstuurWinkelmail(id, soort);
    } catch (e) {
      log(`winkelmail_${soort}_fout`, { bestelling_id: id, fout: String(e) });
      fouten.push(soort);
    }
  }
  if (fouten.length) throw new Error(`na_winkelbetaling_mislukt: ${fouten.join(", ")}`);
}

// --- Mails --------------------------------------------------------------------
export type Winkelgegevens = {
  bestelling_id: string;
  nummer: number;
  voornaam: string;
  achternaam: string;
  email: string;
  telefoon: string | null;
  levering: "afhalen" | "verzenden";
  straat: string | null;
  huisnummer: string | null;
  postcode: string | null;
  plaats: string | null;
  opmerking: string | null;
  subtotaal_cent: number;
  verzendkosten_cent: number;
  totaal_cent: number;
  regels: { naam: string; maat: string | null; aantal: number; prijs_cent: number }[];
};

const html = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const euro = (cent: number) => `€ ${centNaarEuro(cent).replace(".", ",")}`;
const regelTekst = (r: Winkelgegevens["regels"][number]) => `${r.aantal} × ${r.naam}${r.maat ? ` (maat ${r.maat})` : ""}`;
const adres = (g: Winkelgegevens) => [`${g.straat} ${g.huisnummer}`, `${g.postcode} ${g.plaats}`];

// koper: confirmation for the buyer. byc: notice for the BYC with everything
// needed to pack and send the order.
export function maakWinkelmail(g: Winkelgegevens, soort: "koper" | "byc", afhaaltekst: string) {
  const nummer = `W-${g.nummer}`;
  const levering = g.levering === "verzenden"
    ? ["We sturen je bestelling naar:", ...adres(g)]
    : [afhaaltekst || "Je kunt je bestelling ophalen. We laten je weten wanneer hij klaarligt."];

  const tabel = [
    ...g.regels.map((r) => [regelTekst(r), euro(r.aantal * r.prijs_cent)]),
    ...(g.verzendkosten_cent ? [["Verzendkosten", euro(g.verzendkosten_cent)]] : []),
    ["Totaal betaald", euro(g.totaal_cent)],
  ];

  const onderwerp = soort === "koper"
    ? `Je bestelling ${nummer} bij Kingfisher`
    : `Nieuwe bestelling ${nummer}: ${g.levering === "verzenden" ? "verzenden" : "afhalen"}`;
  const kop = soort === "koper" ? `Bedankt voor je bestelling, ${g.voornaam}!` : `Nieuwe bestelling ${nummer}`;
  const intro = soort === "koper"
    ? [`We hebben je betaling ontvangen. Je bestelnummer is <strong>${nummer}</strong>.`]
    : [
      `Betaald door ${html(g.voornaam)} ${html(g.achternaam)} (${html(g.email)}${g.telefoon ? `, ${html(g.telefoon)}` : ""}).`,
      `Zet de bestelling op /beheer/ op "Afgehandeld" zodra hij ${g.levering === "verzenden" ? "verstuurd" : "opgehaald"} is.`,
    ];
  const leveringHtml = g.levering === "verzenden"
    ? `${html(levering[0])}<br>${levering.slice(1).map(html).join("<br>")}`
    : html(levering[0]);

  const inhoud = `<!doctype html><html lang="nl"><body style="margin:0;background:#f5f5f0;font-family:Arial,Helvetica,sans-serif;color:#1a1a1a">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:12px;padding:24px">
<tr><td>
  <h1 style="margin:0 0 12px;font-size:24px;color:#4d8b2c">${html(kop)}</h1>
  ${intro.map((a) => `<p style="margin:0 0 12px;line-height:1.5">${a}</p>`).join("\n  ")}
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px;border-collapse:collapse">
    ${tabel.map(([a, b], i) => `<tr><td style="padding:8px 0;border-top:1px solid #e5e5e5;${i === tabel.length - 1 ? "font-weight:bold" : ""}">${html(a)}</td><td align="right" style="padding:8px 0;border-top:1px solid #e5e5e5;white-space:nowrap;${i === tabel.length - 1 ? "font-weight:bold" : ""}">${html(b)}</td></tr>`).join("\n    ")}
  </table>
  <p style="margin:0 0 12px;line-height:1.5">${leveringHtml}</p>
  ${g.opmerking ? `<p style="margin:0 0 12px;line-height:1.5"><strong>Opmerking:</strong> ${html(g.opmerking)}</p>` : ""}
</td></tr>
<tr><td style="padding-top:16px;border-top:1px solid #e5e5e5;font-size:13px;color:#555;line-height:1.5">
  ${soort === "koper" ? "Vragen? Beantwoord deze mail.<br>" : ""}Kingfisher · Bonisa Youth Club
</td></tr>
</table></td></tr></table></body></html>`;

  const tekst = [
    kop,
    "",
    ...(soort === "koper"
      ? [`We hebben je betaling ontvangen. Je bestelnummer is ${nummer}.`]
      : [`Betaald door ${g.voornaam} ${g.achternaam} (${g.email}${g.telefoon ? `, ${g.telefoon}` : ""}).`]),
    "",
    ...tabel.map(([a, b]) => `${a}: ${b}`),
    "",
    ...levering,
    ...(g.opmerking ? ["", `Opmerking: ${g.opmerking}`] : []),
    "",
    "Kingfisher · Bonisa Youth Club",
  ].join("\n");

  return { onderwerp, html: inhoud, tekst };
}

export async function verstuurWinkelmail(id: string, soort: "koper" | "byc"): Promise<string> {
  // No address for the BYC: nothing to send (office sees the order on /beheer/).
  const naar = env("WINKEL_MAIL_NAAR", false);
  if (soort === "byc" && !naar) return "geen_adres";

  const g = await rpc<Winkelgegevens | null>("winkelmail_claim", { p_bestelling_id: id, p_soort: soort });
  if (!g) return "niets";
  try {
    const mail = maakWinkelmail(g, soort, env("WINKEL_AFHAALTEKST", false));
    const afzender = {
      email: env("WINKEL_MAIL_FROM", false) || env("MAIL_FROM"),
      naam: env("WINKEL_MAIL_FROM_NAAM", false) || "Webwinkel Bonisa Youth Club",
    };
    await verstuurMail(soort === "koper"
      ? { aan: g.email, naam: `${g.voornaam} ${g.achternaam}`, ...mail, afzender: { ...afzender, antwoordAan: naar || undefined } }
      // Notice to the BYC: "Beantwoorden" goes to the buyer.
      : { aan: naar, naam: "Webwinkel BYC", ...mail, afzender: { ...afzender, antwoordAan: g.email } });
    await rpc("winkelmail_klaar", { p_bestelling_id: id, p_soort: soort, p_gelukt: true });
    log("winkelmail_verstuurd", { bestelling_id: id, soort });
    return "verstuurd";
  } catch (e) {
    await rpc("winkelmail_klaar", { p_bestelling_id: id, p_soort: soort, p_gelukt: false });
    throw e;
  }
}
