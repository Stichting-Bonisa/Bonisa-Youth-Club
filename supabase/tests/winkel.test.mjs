// End-to-end tests for the webshop (Kingfisher), against a local Supabase and
// the fake Mollie. How to run: docs/winkel.md ("Testen").
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { start as startNepDiensten } from "./nep-diensten.mjs";

// Keys of the local Supabase (`npm run db:start`). Not secret: they only work locally.
const lokaal = () => Object.fromEntries(
  execSync("npx --yes supabase@3.0.0 status -o env", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })
    .split("\n").map((r) => r.match(/^(\w+)="?(.*?)"?$/)).filter(Boolean).map((m) => [m[1], m[2]]),
);
const sleutels = process.env.SUPABASE_SERVICE_ROLE_KEY ? {} : lokaal();
const API = process.env.SUPABASE_URL ?? "http://127.0.0.1:54321";
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY ?? sleutels.SERVICE_ROLE_KEY;
const ANON = process.env.SUPABASE_ANON_KEY ?? sleutels.ANON_KEY;
const F = `${API}/functions/v1`;
const NEP = "http://127.0.0.1:54399";

if (!SERVICE || !ANON) throw new Error("Local Supabase not running: npm run db:start");

let nep;
before(async () => { nep = await startNepDiensten(); });
after(() => nep?.close());

// --- helpers ---------------------------------------------------------------
const h = { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "Content-Type": "application/json" };
const lees = async (pad) => (await fetch(`${API}/rest/v1/${pad}`, { headers: h })).json();
const rpc = async (functie, parameters = {}) => {
  const tekst = await (await fetch(`${API}/rest/v1/rpc/${functie}`, { method: "POST", headers: h, body: JSON.stringify(parameters) })).text();
  return tekst ? JSON.parse(tekst) : null;
};
const bestelling = async (id) => (await lees(`winkelbestellingen?id=eq.${id}&select=*`))[0];
const regels = (id) => lees(`winkelregels?bestelling_id=eq.${id}&select=*&order=id`);
const nepZet = (id, velden) => fetch(`${NEP}/__zet/${id}`, { method: "POST", body: JSON.stringify(velden) });
const winkelLijst = (lijst) => fetch(`${NEP}/__winkel`, { method: "POST", body: lijst ? JSON.stringify(lijst) : "" });
const webhook = (id) => fetch(`${F}/winkel-webhook`, { method: "POST", body: new URLSearchParams({ id }) });
const verzoeken = async () => (await fetch(`${NEP}/__verzoeken`)).json();
const mails = async () => (await fetch(`${NEP}/__mails`)).json();
const mailsAan = async (email) => (await mails()).filter((m) => m.to[0].email === email);
const info = async (id) => (await fetch(`${F}/winkelinfo?bestelling=${id}`)).json();
const wacht = (ms) => new Promise((ok) => setTimeout(ok, ms));

let teller = 0;
const gegevens = (extra = {}) => ({
  voornaam: "Test", achternaam: "Koper", email: `koper${Date.now()}-${teller++}@voorbeeld.nl`, telefoon: "",
  levering: "afhalen", straat: "", huisnummer: "", postcode: "", plaats: "", opmerking: "",
  akkoord: "on", website: "",
  mand: [{ slug: "shirt", maat: "M", aantal: 2 }, { slug: "boekje", aantal: 1 }],
  ...extra,
});
const bestel = (extra) => fetch(`${F}/winkel-bestelling`, {
  method: "POST", headers: { "Content-Type": "application/json", Origin: "http://localhost:8080" },
  body: JSON.stringify(gegevens(extra)),
});
const verzendAdres = { levering: "verzenden", straat: "Dorpsstraat", huisnummer: "1a", postcode: "2161 ab", plaats: "Lisse" };

async function betaaldeBestelling(extra = {}) {
  const g = gegevens(extra);
  const r = await (await fetch(`${F}/winkel-bestelling`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(g),
  })).json();
  const rij = await bestelling(r.bestelling);
  await nepZet(rij.mollie_payment_id, { status: "paid" });
  const w = await webhook(rij.mollie_payment_id);
  return { id: r.bestelling, pid: rij.mollie_payment_id, email: g.email, webhook: w, rij: await bestelling(r.bestelling) };
}

// --- ordering ---------------------------------------------------------------
test("bestelling afhalen: prijzen en namen uit de productlijst, betaald na de melding, twee mails", async () => {
  // A price from the browser is ignored.
  const r = await bestel({ mand: [{ slug: "shirt", maat: "M", aantal: 2, prijs_cent: 1 }, { slug: "boekje", aantal: 1 }] });
  assert.equal(r.status, 200);
  const { checkoutUrl, bestelling: id } = await r.json();
  assert.match(checkoutUrl, /\/checkout\/tr_/);

  let rij = await bestelling(id);
  assert.equal(rij.status, "open");
  assert.equal(rij.levering, "afhalen");
  assert.equal(rij.subtotaal_cent, 2 * 2850 + 700);
  assert.equal(rij.verzendkosten_cent, 0);
  assert.equal(rij.totaal_cent, 6400);
  assert.equal(rij.straat, null);
  const r2 = await regels(id);
  assert.deepEqual(r2.map((x) => [x.product_slug, x.product_naam, x.maat, x.aantal, x.prijs_cent]),
    [["shirt", "Shirt wereld blauw", "M", 2, 2850], ["boekje", "Notitieboekje A5", null, 1, 700]]);

  const betaling = (await verzoeken()).find((v) => v.body?.metadata?.winkelbestelling_id === id);
  assert.equal(betaling.body.amount.value, "64.00");
  assert.equal(betaling.body.description, `Webwinkel BYC, bestelling W-${rij.nummer}`);
  assert.match(betaling.body.redirectUrl, new RegExp(`/winkel/bedankt/\\?bestelling=${id}$`));
  assert.match(betaling.body.webhookUrl, /winkel-webhook\?forceFunctionRegion=eu-central-1$/);
  assert.equal(betaling.idempotency, id);

  assert.equal((await info(id)).status, "open");
  await nepZet(rij.mollie_payment_id, { status: "paid" });
  assert.equal((await webhook(rij.mollie_payment_id)).status, 200);
  rij = await bestelling(id);
  assert.equal(rij.status, "betaald");
  assert.ok(rij.betaald_op);

  const [mail] = await mailsAan(rij.email);
  assert.equal(mail.subject, `Je bestelling W-${rij.nummer} bij Kingfisher`);
  assert.equal(mail.from.email, "winkel@jongerenzang.nl");
  assert.equal(mail.reply_to?.email, "byc@voorbeeld.nl");
  assert.match(mail.html, /2 × Shirt wereld blauw \(maat M\)/);
  assert.match(mail.html, /€ 64,00/);
  const byc = (await mailsAan("byc@voorbeeld.nl")).find((m) => m.subject.includes(`W-${rij.nummer}`));
  assert.equal(byc.subject, `Nieuwe bestelling W-${rij.nummer}: afhalen`);
  assert.equal(byc.reply_to?.email, rij.email);

  // Mollie calls again: no extra mails.
  await webhook(rij.mollie_payment_id);
  assert.equal((await mailsAan(rij.email)).length, 1);
  assert.equal((await mailsAan("byc@voorbeeld.nl")).filter((m) => m.subject.includes(`W-${rij.nummer}`)).length, 1);
});

test("verzenden: verzendkosten op de server, adres verplicht en in de mail", async () => {
  const { bestelling: id } = await (await bestel({ ...verzendAdres, mand: [{ slug: "sokken", maat: "36–40", aantal: 1 }] })).json();
  const rij = await bestelling(id);
  assert.equal(rij.levering, "verzenden");
  assert.equal(rij.verzendkosten_cent, 495);
  assert.equal(rij.totaal_cent, 1250 + 495);
  assert.equal(rij.postcode, "2161 AB");

  for (const [veld, waarde] of [["straat", ""], ["postcode", "12345"], ["postcode", "0123 AB"], ["plaats", ""]]) {
    const r = await bestel({ ...verzendAdres, [veld]: waarde });
    assert.equal(r.status, 400, `${veld}=${waarde}`);
    assert.equal((await r.json()).fout, "ongeldig_adres");
  }

  const b = await betaaldeBestelling({ ...verzendAdres, mand: [{ slug: "boekje", aantal: 3 }] });
  assert.equal(b.rij.status, "betaald");
  const [mail] = await mailsAan(b.email);
  assert.match(mail.html, /Dorpsstraat 1a/);
  assert.match(mail.html, /Verzendkosten/);
});

test("gratis verzenden vanaf een bedrag", async () => {
  const lijst = await (await fetch(`${NEP}/winkel/producten.json`)).json();
  await winkelLijst({ ...lijst, gratis_verzenden_vanaf_cent: 5000 });
  await wacht(61_000); // the product list is kept for one minute
  try {
    const duur = await bestelling((await (await bestel({ ...verzendAdres, mand: [{ slug: "shirt", maat: "S", aantal: 2 }] })).json()).bestelling);
    assert.equal(duur.verzendkosten_cent, 0);
    const goedkoop = await bestelling((await (await bestel({ ...verzendAdres, mand: [{ slug: "boekje", aantal: 1 }] })).json()).bestelling);
    assert.equal(goedkoop.verzendkosten_cent, 495);
  } finally {
    await winkelLijst();
  }
});

test("foute mandjes en gegevens: geen bestelling en geen betaling", async () => {
  const voor = (await verzoeken()).length;
  const gevallen = [
    [{ mand: [] }, "lege_winkelmand"],
    [{ mand: "onzin" }, "lege_winkelmand"],
    [{ mand: [{ slug: "bestaat-niet", aantal: 1 }] }, "onbekend_product"],
    [{ mand: [{ slug: "op", aantal: 1 }] }, "uitverkocht"],
    [{ mand: [{ slug: "shirt", maat: "L", aantal: 1 }] }, "uitverkocht"],
    [{ mand: [{ slug: "shirt", aantal: 1 }] }, "kies_maat"],
    [{ mand: [{ slug: "shirt", maat: "XXL", aantal: 1 }] }, "kies_maat"],
    [{ mand: [{ slug: "boekje", aantal: 0 }] }, "ongeldig_aantal"],
    [{ mand: [{ slug: "boekje", aantal: 1.5 }] }, "ongeldig_aantal"],
    [{ mand: [{ slug: "boekje", aantal: 15 }, { slug: "boekje", aantal: 10 }] }, "ongeldig_aantal"],
    [{ levering: "ophalen" }, "ongeldige_levering"],
    [{ email: "geen-adres" }, "ongeldige_gegevens"],
    [{ voornaam: " " }, "ongeldige_gegevens"],
    [{ akkoord: "" }, "ongeldige_gegevens"],
    [{ website: "http://spam.example" }, "ongeldige_gegevens"],
  ];
  for (const [extra, code] of gevallen) {
    const r = await bestel(extra);
    assert.equal(r.status, 400, JSON.stringify(extra));
    assert.equal((await r.json()).fout, code, JSON.stringify(extra));
  }
  assert.equal((await verzoeken()).length, voor);
});

test("zelfde product en maat twee keer: samengevoegd", async () => {
  const { bestelling: id } = await (await bestel({ mand: [{ slug: "shirt", maat: "S", aantal: 1 }, { slug: "shirt", maat: "S", aantal: 2 }, { slug: "shirt", maat: "M", aantal: 1 }] })).json();
  const r = await regels(id);
  assert.deepEqual(r.map((x) => [x.maat, x.aantal]).sort(), [["M", 1], ["S", 3]]);
});

test("winkel dicht: niets te bestellen", async () => {
  const lijst = await (await fetch(`${NEP}/winkel/producten.json`)).json();
  await winkelLijst({ ...lijst, open: false });
  await wacht(61_000);
  try {
    const r = await bestel();
    assert.equal(r.status, 409);
    assert.equal((await r.json()).fout, "winkel_dicht");
  } finally {
    await winkelLijst();
    await wacht(61_000);
  }
});

test("mislukte, geannuleerde en te lage betalingen worden niet betaald", async () => {
  for (const [status, verwacht] of [["failed", "mislukt"], ["canceled", "mislukt"], ["expired", "verlopen"]]) {
    const { bestelling: id } = await (await bestel()).json();
    const rij = await bestelling(id);
    await nepZet(rij.mollie_payment_id, { status });
    await webhook(rij.mollie_payment_id);
    assert.equal((await bestelling(id)).status, verwacht, status);
    assert.equal((await mailsAan(rij.email)).length, 0, status);
  }
  // Amount at Mollie differs from the order: never "betaald".
  const { bestelling: id } = await (await bestel()).json();
  const rij = await bestelling(id);
  await nepZet(rij.mollie_payment_id, { status: "paid", amount: { currency: "EUR", value: "1.00" } });
  await webhook(rij.mollie_payment_id);
  assert.notEqual((await bestelling(id)).status, "betaald");
});

test("bedankpagina: status zonder persoonsgegevens, ook als de melding van Mollie te laat is", async () => {
  const { bestelling: id } = await (await bestel()).json();
  const rij = await bestelling(id);
  await nepZet(rij.mollie_payment_id, { status: "paid" });
  // No webhook: winkelinfo asks Mollie itself.
  const s = await info(id);
  assert.equal(s.status, "betaald");
  assert.equal(s.nummer, rij.nummer);
  assert.equal(s.totaal_cent, 6400);
  assert.equal(s.email, undefined);
  assert.equal(s.voornaam, undefined);
  assert.equal((await mailsAan(rij.email)).length, 1);

  assert.equal((await fetch(`${F}/winkelinfo?bestelling=onzin`)).status, 400);
  assert.equal((await fetch(`${F}/winkelinfo?bestelling=00000000-0000-0000-0000-000000000000`)).status, 404);
});

test("webhook: onbekende of ongeldige betaling", async () => {
  assert.equal((await webhook("tr_bestaatniet")).status, 200);
  assert.equal((await webhook("onzin")).status, 400);
});

test("te veel bestellingen per uur met hetzelfde e-mailadres", async () => {
  const email = `veel${Date.now()}@voorbeeld.nl`;
  for (let i = 0; i < 5; i++) assert.equal((await bestel({ email })).status, 200);
  const r = await bestel({ email });
  assert.equal(r.status, 429);
  assert.equal((await r.json()).fout, "te_veel_bestellingen");
});

// --- management page --------------------------------------------------------
async function maakAccount(rol) {
  const email = `${rol}${Date.now()}${teller++}@voorbeeld.nl`;
  const wachtwoord = "testwachtwoord-123";
  const user = await (await fetch(`${API}/auth/v1/admin/users`, {
    method: "POST", headers: h, body: JSON.stringify({ email, password: wachtwoord, email_confirm: true }),
  })).json();
  await fetch(`${API}/rest/v1/beheerders`, { method: "POST", headers: h, body: JSON.stringify({ user_id: user.id, rol }) });
  return (await (await fetch(`${API}/auth/v1/token?grant_type=password`, {
    method: "POST", headers: { apikey: ANON, "Content-Type": "application/json" }, body: JSON.stringify({ email, password: wachtwoord }),
  })).json()).access_token;
}
const beheer = (token, actie, extra = {}) => fetch(`${F}/beheer`, {
  method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
  body: JSON.stringify({ actie, ...extra }),
});

test("beheer: alleen betaalde bestellingen, afhandelen; alleen kantoor", async () => {
  const kantoor = await maakAccount("kantoor");
  const scanner = await maakAccount("scanner");
  const b = await betaaldeBestelling({ ...verzendAdres, opmerking: "Graag cadeau inpakken" });
  const { bestelling: open } = await (await bestel()).json();
  const vandaag = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Amsterdam" }).format(new Date());

  assert.equal((await beheer(scanner, "winkel_bestellingen", { van: vandaag, tot: vandaag })).status, 403);
  assert.equal((await beheer(kantoor, "winkel_bestellingen", { van: vandaag, tot: "2000-01-01" })).status, 400);

  const lijst = await (await beheer(kantoor, "winkel_bestellingen", { van: vandaag, tot: vandaag })).json();
  const rij = lijst.find((x) => x.id === b.id);
  assert.ok(rij);
  assert.equal(lijst.find((x) => x.id === open), undefined);
  assert.equal(rij.adres, "Dorpsstraat 1a, 2161 AB Lisse");
  assert.equal(rij.opmerking, "Graag cadeau inpakken");
  assert.match(rij.producten, /2 × Shirt wereld blauw \(M\)/);
  assert.equal(rij.afgehandeld_op, null);

  assert.equal((await beheer(kantoor, "winkel_afhandelen", { id: b.id })).status, 200);
  assert.ok((await bestelling(b.id)).afgehandeld_op);
  await beheer(kantoor, "winkel_afhandelen", { id: b.id, klaar: false });
  assert.equal((await bestelling(b.id)).afgehandeld_op, null);
  assert.equal((await beheer(kantoor, "winkel_afhandelen", { id: open })).status, 404);
  assert.equal((await beheer(scanner, "winkel_afhandelen", { id: b.id })).status, 403);
});

test("bezoekers (anon-sleutel) kunnen geen bestellingen lezen of functies aanroepen", async () => {
  const a = { apikey: ANON, Authorization: `Bearer ${ANON}`, "Content-Type": "application/json" };
  for (const tabel of ["winkelbestellingen", "winkelregels"]) {
    const r = await fetch(`${API}/rest/v1/${tabel}?select=*`, { headers: a });
    assert.ok(r.status === 401 || r.status === 403 || (r.ok && (await r.json()).length === 0), tabel);
  }
  for (const functie of ["maak_winkelbestelling", "verwerk_winkel_betaling", "winkel_status", "winkel_bestellingen", "winkel_afhandelen", "winkelmail_claim"]) {
    const r = await fetch(`${API}/rest/v1/rpc/${functie}`, { method: "POST", headers: a, body: "{}" });
    assert.ok(r.status >= 400, functie);
  }
});
