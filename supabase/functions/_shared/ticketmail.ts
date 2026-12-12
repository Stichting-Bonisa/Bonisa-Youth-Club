// The ticket mail: logos, one QR code per ticket (inline images) and a link to
// the personal ticket page. Sent once per paid order; office can send it again,
// and send it to everyone as a reminder shortly before the event (besluit 81).
// Office can change the texts per event in /beheer/ (events.mailteksten and
// events.herinnering); a text that was not changed is the standard text below.
import { centNaarEuro, log, rpc } from "./algemeen.ts";
import { MailFout, verstuurMail } from "./mail.ts";
import { maillogos } from "./maillogos.ts";
import { siteGegevens, type SiteGegevens } from "./sites.ts";
import qrcode from "./vendor/qrcode.mjs";

export type Ticketgegevens = {
  order_id: string;
  voornaam: string;
  achternaam: string;
  email: string;
  aantal: number;
  bedrag_cent: number;
  toegang: string;
  evenement: {
    naam: string; begint_op: string; locatie: string; site?: string;
    mailteksten?: Record<string, string>; herinnering?: Record<string, string>;
  };
  tickets: { volgnummer: number; code: string }[];
};

// --- Texts -------------------------------------------------------------------
// Fields office can change, with their maximum length. Placeholders in the
// texts: {voornaam} {evenement} {datum} {tijd} {locatie} {aantal} {tickets}.
export const TICKETMAIL_VELDEN = { onderwerp: 150, kop: 150, intro: 1000, datumregel: 300, uitleg: 1000, knop: 60, voet: 1000 };
export const HERINNERING_VELDEN = { onderwerp: 150, kop: 150, intro: 1000 };
export type Teksten = Record<keyof typeof TICKETMAIL_VELDEN, string>;

// jongerenzang.nl says "je", bonisa.nl says "u" (house style of each site).
export function standaardTeksten(u: boolean): { ticketmail: Teksten; herinnering: Record<keyof typeof HERINNERING_VELDEN, string> } {
  return u
    ? {
      ticketmail: {
        onderwerp: "Uw {tickets} voor {evenement}",
        kop: "Beste {voornaam}, bedankt voor uw aanmelding!",
        intro: "Hier is uw {tickets} voor {evenement}.",
        datumregel: "D.V. {datum}, aanvang {tijd}\n{locatie}",
        uitleg: "Laat bij aankomst per persoon één QR-code scannen, op uw telefoon of geprint. Elke code kan maar één keer gebruikt worden: deel uw tickets alleen met wie met u meekomt.",
        knop: "Bekijk uw tickets online",
        voet: "Vragen? Beantwoord deze mail.\nStichting Bonisa · Hart voor Azië",
      },
      herinnering: {
        onderwerp: "Herinnering: uw {tickets} voor {evenement}",
        kop: "Tot binnenkort, {voornaam}!",
        intro: "{evenement} komt eraan! Voor het gemak sturen we uw {tickets} nog een keer.",
      },
    }
    : {
      ticketmail: {
        onderwerp: "Je {tickets} voor {evenement}",
        kop: "Hoi {voornaam}, bedankt voor je aanmelding!",
        intro: "Hier is je {tickets} voor {evenement}.",
        datumregel: "D.V. {datum}, aanvang {tijd}\n{locatie}",
        uitleg: "Laat bij de ingang per persoon één QR-code scannen, op je telefoon of geprint. Elke code kan maar één keer gebruikt worden: deel je tickets alleen met wie met je meekomt.",
        knop: "Bekijk je tickets online",
        voet: "Vragen? Beantwoord deze mail.\nStichting Bonisa · Bonisa Youth Club",
      },
      herinnering: {
        onderwerp: "Herinnering: je {tickets} voor {evenement}",
        kop: "Tot binnenkort, {voornaam}!",
        intro: "{evenement} komt eraan! Voor het gemak sturen we je {tickets} nog een keer.",
      },
    };
}

// Keeps only known fields that differ from the standard text, trimmed and
// checked for length. Throws "ongeldig_<veld>" when a text is too long.
export function schoneTeksten(invoer: unknown, velden: Record<string, number>, standaard: Record<string, string>) {
  const uit: Record<string, string> = {};
  const bron = (invoer && typeof invoer === "object") ? invoer as Record<string, unknown> : {};
  for (const [veld, max] of Object.entries(velden)) {
    const w = String(bron[veld] ?? "").replace(/\r\n/g, "\n").trim();
    if (w.length > max) throw new Error(`ongeldig_${veld}`);
    if (w && w !== standaard[veld]) uit[veld] = w;
  }
  return uit;
}

// --- Building the mail ---------------------------------------------------------
// The QR code holds only the ticket code, in capitals (smaller QR code).
export function qrGif(code: string): string {
  const qr = qrcode(0, "M");
  qr.addData(code.toUpperCase(), "Alphanumeric");
  qr.make();
  return qr.createDataURL(8, 16); // "data:image/gif;base64,..."
}

export function datumTijd(iso: string) {
  const d = new Date(iso);
  const tz = { timeZone: "Europe/Amsterdam" } as const;
  return {
    datum: new Intl.DateTimeFormat("nl-NL", { ...tz, weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(d),
    tijd: new Intl.DateTimeFormat("nl-NL", { ...tz, hour: "2-digit", minute: "2-digit" }).format(d),
  };
}

const html = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

// Fills in the placeholders. In HTML everything is escaped and the event name
// is bold; a line break stays a line break.
function invullen(tekst: string, waarden: Record<string, string>, alsHtml: boolean) {
  const delen = tekst.split(/(\{[a-z]+\})/g);
  return delen.map((deel) => {
    const sleutel = deel.match(/^\{([a-z]+)\}$/)?.[1];
    if (sleutel && sleutel in waarden) {
      if (!alsHtml) return waarden[sleutel];
      return sleutel === "evenement" ? `<strong>${html(waarden[sleutel])}</strong>` : html(waarden[sleutel]);
    }
    return alsHtml ? html(deel) : deel;
  }).join("");
}

// A text with an empty line in between becomes more paragraphs.
function alineas(tekst: string, stijl: string) {
  return tekst.split(/\n\s*\n/).map((a) => `<p style="${stijl}">${a.replace(/\n/g, "<br>")}</p>`).join("\n  ");
}

export function maakTicketmail(g: Ticketgegevens, site: SiteGegevens, soort: "ticketmail" | "herinnering" = "ticketmail") {
  const { datum, tijd } = datumTijd(g.evenement.begint_op);
  const link = `${site.url}/tickets/mijn/#${g.toegang}`;
  const standaard = standaardTeksten(site.mail.u);
  const t: Teksten = { ...standaard.ticketmail, ...(g.evenement.mailteksten ?? {}) };
  if (soort === "herinnering") Object.assign(t, standaard.herinnering, g.evenement.herinnering ?? {});

  const waarden = {
    voornaam: g.voornaam,
    evenement: g.evenement.naam,
    datum,
    tijd,
    locatie: g.evenement.locatie,
    aantal: String(g.aantal),
    tickets: g.aantal === 1 ? "ticket" : `${g.aantal} tickets`,
  };
  const h = (veld: keyof Teksten) => invullen(t[veld], waarden, true);
  const tk = (veld: keyof Teksten) => invullen(t[veld], waarden, false);
  const p = "margin:0 0 12px;line-height:1.5";

  const logos = maillogos.map((l) =>
    `<img src="cid:${l.id}" width="${l.breedte}" height="${l.hoogte}" alt="${html(l.alt)}" style="display:inline-block;vertical-align:middle;margin:0 16px 0 0;border:0">`).join("");

  const tickets = g.tickets.map((tk) => `
    <tr><td style="padding:16px 0;border-top:1px solid #e5e5e5;text-align:center">
      <img src="cid:ticket${tk.volgnummer}" width="232" height="232" alt="QR-code ticket ${tk.volgnummer}" style="display:block;margin:0 auto">
      <p style="margin:8px 0 0;font-weight:bold">Ticket ${tk.volgnummer} van ${g.aantal}</p>
      <p style="margin:4px 0 0;font-size:12px;color:#666;font-family:monospace">${tk.code.toUpperCase()}</p>
    </td></tr>`).join("");

  const inhoud = `<!doctype html><html lang="nl"><body style="margin:0;background:#f5f5f0;font-family:Arial,Helvetica,sans-serif;color:#1a1a1a">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:12px;padding:24px">
<tr><td style="padding:0 0 20px">${logos}</td></tr>
<tr><td>
  <h1 style="margin:0 0 12px;font-size:24px;color:${site.mail.kleur}">${h("kop")}</h1>
  ${alineas(h("intro"), p)}
  ${alineas(h("datumregel"), p)}
  ${alineas(h("uitleg"), "margin:0 0 16px;line-height:1.5")}
  <p style="margin:0 0 16px"><a href="${link}" style="display:inline-block;background:${site.mail.knopKleur};color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:bold">${html(tk("knop"))}</a></p>
</td></tr>
${tickets}
<tr><td style="padding-top:16px;border-top:1px solid #e5e5e5;font-size:13px;color:#555;line-height:1.5">
  Betaald: € ${centNaarEuro(g.bedrag_cent).replace(".", ",")} voor ${g.aantal} ticket${g.aantal === 1 ? "" : "s"}.<br>
  ${h("voet").replace(/\n/g, "<br>")}
</td></tr>
</table></td></tr></table></body></html>`;

  const tekst = [
    tk("kop"),
    "",
    tk("intro"),
    "",
    tk("datumregel"),
    "",
    tk("uitleg"),
    `${tk("knop")}: ${link}`,
    "",
    ...g.tickets.map((x) => `Ticket ${x.volgnummer} van ${g.aantal}: ${x.code.toUpperCase()}`),
    "",
    `Betaald: € ${centNaarEuro(g.bedrag_cent).replace(".", ",")} voor ${g.aantal} ticket${g.aantal === 1 ? "" : "s"}.`,
    tk("voet"),
  ].join("\n");

  const bijlagen = [
    ...maillogos.map((l) => ({ inhoudBase64: l.png, bestandsnaam: `${l.id}.png`, inlineId: l.id })),
    ...g.tickets.map((x) => ({
      inhoudBase64: qrGif(x.code).split(",")[1],
      bestandsnaam: `ticket-${x.volgnummer}.gif`,
      inlineId: `ticket${x.volgnummer}`,
    })),
  ];

  // A subject is one line.
  return { onderwerp: tk("onderwerp").replace(/\s*\n\s*/g, " "), html: inhoud, tekst, bijlagen };
}

async function stuur(g: Ticketgegevens, soort: "ticketmail" | "herinnering", aan = g.email) {
  const site = siteGegevens(g.evenement.site);
  const mail = maakTicketmail(g, site, soort);
  await verstuurMail({ aan, naam: `${g.voornaam} ${g.achternaam}`, ...mail, afzender: site.afzender });
}

// Sends the ticket mail if it has not been sent yet. Returns what happened.
export async function verstuurTicketmail(orderId: string, opnieuw = false): Promise<string> {
  const g = await rpc<Ticketgegevens | null>("ticketmail_claim", { p_order_id: orderId, p_opnieuw: opnieuw });
  if (!g) return "niets";
  try {
    await stuur(g, "ticketmail");
    await rpc("ticketmail_klaar", { p_order_id: orderId, p_gelukt: true });
    log("ticketmail_verstuurd", { order_id: orderId, opnieuw });
    return "verstuurd";
  } catch (e) {
    await rpc("ticketmail_klaar", { p_order_id: orderId, p_gelukt: false });
    throw e;
  }
}

// A test mail to the person in /beheer/, with made-up tickets (the QR codes do
// not work at the door) and the texts as they are saved now.
export async function verstuurProefmail(
  aan: string,
  evenement: Ticketgegevens["evenement"],
  soort: "ticketmail" | "herinnering",
) {
  await stuur({
    order_id: "proef", voornaam: "Voornaam", achternaam: "Achternaam", email: aan, aantal: 2, bedrag_cent: 900,
    toegang: "voorbeeld", evenement,
    tickets: [{ volgnummer: 1, code: "voorbeeld1" }, { volgnummer: 2, code: "voorbeeld2" }],
  }, soort);
}

// Sends the reminder for one round in a batch, until nobody is left, the batch
// is full or the time is up (the page calls again for the next batch).
// Stops at once when MailerSend reports its limit (429) or is unreachable.
export async function verstuurHerinneringen(herinneringId: string, max = 25, tijdMs = 40_000) {
  const begin = Date.now();
  let verstuurd = 0, mislukt = 0;
  let gestopt: "limiet" | "storing" | null = null;
  while (verstuurd + mislukt < max && Date.now() - begin < tijdMs) {
    const g = await rpc<Ticketgegevens | null>("herinnering_claim", { p_herinnering: herinneringId });
    if (!g) break;
    try {
      await stuur(g, "herinnering");
      await rpc("herinnering_klaar", { p_order_id: g.order_id, p_herinnering: herinneringId, p_uitkomst: "verstuurd" });
      verstuurd++;
    } catch (e) {
      const status = e instanceof MailFout ? e.status : 0;
      // 4xx other than 429: this address will not work, skip it in this round.
      const blijvend = status >= 400 && status < 500 && status !== 429;
      await rpc("herinnering_klaar", { p_order_id: g.order_id, p_herinnering: herinneringId, p_uitkomst: blijvend ? "mislukt" : "later" });
      log("herinnering_fout", { order_id: g.order_id, status });
      if (blijvend) { mislukt++; continue; }
      gestopt = status === 429 ? "limiet" : "storing";
      break;
    }
  }
  await rpc("herinnering_afronden", { p_herinnering: herinneringId });
  log("herinnering_batch", { herinnering: herinneringId, verstuurd, mislukt, gestopt });
  return { verstuurd, mislukt, gestopt };
}
