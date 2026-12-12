// winkel-bestelling: saves a webshop order and starts a Mollie payment.
//
// JSON from the cart page (/winkel/mandje/): the buyer's details and the cart
// ([{slug, maat, aantal}]). Names and prices come from the published product
// list, never from the browser (docs/winkel.md). Answers with JSON.
import { corsHeaders, DatabaseFout, json, log, rpc } from "../_shared/algemeen.ts";
import { berekenBestelling, maakWinkelBetaling, productlijst, WinkelFout } from "../_shared/winkel.ts";

const MELDINGEN: Record<string, string> = {
  winkel_dicht: "De webwinkel is op dit moment gesloten.",
  ongeldige_levering: "Kies of je de bestelling ophaalt of laat versturen.",
  lege_winkelmand: "Je mandje is leeg.",
  te_veel_regels: "Je mandje is te groot. Bestel in een paar keer.",
  ongeldig_aantal: "Je kunt van één product maximaal 20 stuks bestellen.",
  onbekend_product: "Een product in je mandje bestaat niet meer. Haal het weg en probeer opnieuw.",
  uitverkocht: "Een product in je mandje is uitverkocht. Haal het weg en probeer opnieuw.",
  kies_maat: "Kies een maat voor elk product in je mandje.",
  te_veel_bestellingen: "Je hebt het afgelopen uur al vaak besteld. Probeer het later opnieuw.",
  ongeldige_gegevens: "Niet alle verplichte velden zijn goed ingevuld.",
  ongeldig_adres: "Vul je adres helemaal in, met een Nederlandse postcode.",
  betaling_mislukt: "Het betalen kon niet worden gestart. Probeer het opnieuw.",
  fout: "Er ging iets mis. Probeer het opnieuw.",
};

type Velden = Record<string, unknown>;
const tekst = (v: Velden, naam: string) => String(v[naam] ?? "").trim();

export function controleer(v: Velden): string | null {
  const verplicht = (naam: string, max: number) => {
    const w = tekst(v, naam);
    return w.length > 0 && w.length <= max;
  };
  if (!verplicht("voornaam", 100) || !verplicht("achternaam", 100)) return "ongeldige_gegevens";
  const email = tekst(v, "email");
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 254) return "ongeldige_gegevens";
  if (tekst(v, "telefoon").length > 30 || tekst(v, "opmerking").length > 1000) return "ongeldige_gegevens";
  if (!["on", "true", "1", "ja"].includes(tekst(v, "akkoord").toLowerCase())) return "ongeldige_gegevens";
  if (v.levering === "verzenden") {
    if (!verplicht("straat", 120) || !verplicht("huisnummer", 20) || !verplicht("plaats", 100)) return "ongeldig_adres";
    if (!/^[1-9][0-9]{3} ?[A-Za-z]{2}$/.test(tekst(v, "postcode"))) return "ongeldig_adres";
  }
  return null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders(req) });
  if (req.method !== "POST") return json(req, { fout: "methode" }, 405);

  const fout = (code: string, status = 400) => json(req, { fout: code, melding: MELDINGEN[code] ?? MELDINGEN.fout }, status);

  try {
    let v: Velden;
    try {
      v = await req.json();
      if (!v || typeof v !== "object" || Array.isArray(v)) return fout("ongeldige_gegevens");
    } catch {
      return fout("ongeldige_gegevens");
    }

    // Hidden field that people don't see but spam bots fill in.
    if (tekst(v, "website") !== "") {
      log("spam_geweigerd");
      return fout("ongeldige_gegevens");
    }
    const ongeldig = controleer(v);
    if (ongeldig) return fout(ongeldig);

    let berekend;
    try {
      berekend = berekenBestelling(await productlijst(), v.mand, String(v.levering ?? ""));
    } catch (e) {
      if (!(e instanceof WinkelFout)) throw e;
      log("winkelbestelling_geweigerd", { code: e.message });
      return fout(e.message, e.message === "winkel_dicht" ? 409 : 400);
    }

    type Nieuw = { bestelling_id: string; nummer: number; totaal_cent: number };
    let b: Nieuw;
    try {
      b = await rpc<Nieuw>("maak_winkelbestelling", {
        p_gegevens: {
          voornaam: tekst(v, "voornaam"), achternaam: tekst(v, "achternaam"), email: tekst(v, "email"),
          telefoon: tekst(v, "telefoon"), levering: v.levering, straat: tekst(v, "straat"),
          huisnummer: tekst(v, "huisnummer"), postcode: tekst(v, "postcode").toUpperCase(), plaats: tekst(v, "plaats"),
          opmerking: tekst(v, "opmerking"),
        },
        p_regels: berekend.regels,
        p_verzendkosten_cent: berekend.verzendkosten,
      });
    } catch (e) {
      if (!(e instanceof DatabaseFout)) throw e;
      const code = Object.keys(MELDINGEN).find((c) => e.message.includes(c)) ?? "fout";
      log("winkelbestelling_geweigerd", { code });
      return fout(code, code === "te_veel_bestellingen" ? 429 : code === "fout" ? 500 : 400);
    }

    let betaling;
    try {
      betaling = await maakWinkelBetaling({ bestellingId: b.bestelling_id, nummer: b.nummer, totaalCent: b.totaal_cent });
    } catch (e) {
      log("mollie_fout", { bestelling_id: b.bestelling_id, fout: String(e) });
      await rpc("winkel_niet_gestart", { p_bestelling_id: b.bestelling_id });
      return fout("betaling_mislukt", 502);
    }
    await rpc("koppel_winkel_betaling", { p_bestelling_id: b.bestelling_id, p_payment_id: betaling.id });
    log("winkelbestelling_aangemaakt", { bestelling_id: b.bestelling_id, payment_id: betaling.id });

    const checkout = betaling._links?.checkout?.href;
    if (!checkout) return fout("betaling_mislukt", 502);
    return json(req, { checkoutUrl: checkout, bestelling: b.bestelling_id });
  } catch (e) {
    log("onverwachte_fout", { fout: String(e) });
    return fout("fout", 500);
  }
});
