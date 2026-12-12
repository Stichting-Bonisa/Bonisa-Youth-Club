// Management page for office. All data comes from the edge function "beheer";
// this page only shows it. Nothing is stored in the browser.
(() => {
  const root = document.querySelector("[data-inloggen]");
  if (!root) return;

  const $ = (sel) => root.querySelector(sel);
  const euro = (cent) => new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR" }).format(cent / 100);
  const datumTijd = (iso) => iso ? new Intl.DateTimeFormat("nl-NL", { dateStyle: "short", timeStyle: "short" }).format(new Date(iso)) : "–";
  const STATUS = { open: "Open", betaald: "Betaald", mislukt: "Mislukt", verlopen: "Verlopen", terugbetaald: "Terugbetaald" };
  const VERKOOP = { open: "Open", nog_niet_open: "Nog niet open", gesloten: "Gesloten", uitverkocht: "Uitverkocht" };
  const FOUTEN = {
    minder_dan_verkocht: "Het aantal tickets kan niet lager zijn dan wat al verkocht is.",
    niet_betaald_of_bezig: "Deze bestelling is niet betaald, of de mail wordt op dit moment al verstuurd.",
    wachtwoord_te_kort: "Kies een wachtwoord van minstens 10 tekens, met letters én cijfers.",
    ongeldig_email: "Vul een geldig e-mailadres in.",
    niet_jezelf: "Je eigen account kun je niet verwijderen of een andere rol geven.",
    ongeldige_rol: "Kies een geldige rol.",
    te_veel_mails: "Er zijn net te veel mails verstuurd. Probeer het over een uur opnieuw.",
    uitnodigen_mislukt: "De uitnodiging kon niet worden verstuurd. Controleer het e-mailadres en probeer het opnieuw.",
    al_aangemeld: "Dit account heeft al een wachtwoord gekozen.",
    ongeldig_slug: "De vaste naam mag alleen kleine letters, cijfers en streepjes bevatten.",
    ongeldig_pagina: "Het adres van de bestelpagina mag alleen kleine letters, cijfers, streepjes en / bevatten, bijvoorbeeld /sterrenavond/.",
    ongeldig_begint_op: "Kies een geldige datum en tijd, met een jaartal van vier cijfers (bijvoorbeeld 2027).",
    ongeldige_periode: "Kies een geldige periode: de begindatum vóór de einddatum.",
    geen_toegang: "Dit account heeft geen toegang.",
    herinnering_bezig: "De vorige herinnering is nog niet aan iedereen verstuurd. Gebruik eerst \"Verder versturen\".",
    geen_herinnering: "Er is nog geen herinnering gestart.",
    mail_limiet: "MailerSend heeft zijn limiet voor vandaag bereikt. Probeer het morgen opnieuw.",
  };

  // On phones the tables are shown as stacked cards; each cell gets its column name
  // as data-label so the CSS can show it next to the value.
  root.querySelectorAll(".tabel").forEach((tabel) => {
    const koppen = [...tabel.querySelectorAll("thead th")].map((th) => th.textContent.trim());
    const tbody = tabel.querySelector("tbody");
    if (!tbody) return;
    new MutationObserver(() => {
      tbody.querySelectorAll("tr").forEach((tr) => {
        [...tr.children].forEach((td, i) => { if (!td.hasAttribute("colspan")) td.dataset.label = koppen[i] ?? ""; });
      });
    }).observe(tbody, { childList: true });
  });

  let slug = root.dataset.evenement;
  let bestellingen = [];
  let evenementen = [];

  function melding(tekst, goed = false) {
    const m = $("[data-beheer-melding]");
    const b = $("[data-beheer-bevestiging]");
    m.hidden = goed || !tekst; b.hidden = !goed || !tekst;
    (goed ? b : m).textContent = tekst;
    if (tekst) (goed ? b : m).scrollIntoView({ block: "nearest" });
  }

  async function vraag(actie, extra = {}) {
    const { ok, data } = await Inloggen.functie("beheer", { actie, ...extra });
    if (!ok) {
      const tekst = FOUTEN[data.fout] ?? (data.fout?.startsWith("ongeldig_") ? `Controleer het veld "${data.fout.slice(9).replace(/_/g, " ")}".` : "Er ging iets mis. Probeer het opnieuw.");
      throw new Error(tekst);
    }
    return data;
  }

  const cel = (tekst) => { const td = document.createElement("td"); td.textContent = tekst; return td; };

  // --- The selected event: panel at the top and figures ----------------------
  const datumLang = (iso) => new Intl.DateTimeFormat("nl-NL", { weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
  const veld = (naam) => root.querySelector(`[data-veld="${naam}"]`);
  let huidig = null; // the event as stored (all fields), from "overzicht"

  function toonPaneel(c) {
    const e = c.evenement;
    veld("naam").textContent = e.naam;
    veld("wanneer").textContent = `${datumLang(e.begint_op)} · ${e.locatie}`;
    veld("slug").textContent = e.slug;

    // Sales: one button that opens or closes, plus a plain explanation.
    const knop = $('[data-actie="verkoop"]');
    const pil = veld("verkoop");
    const uitleg = veld("verkoop-uitleg");
    const gepland = e.verkoop_open_vanaf && new Date(e.verkoop_open_vanaf) > new Date();
    const voorbij = new Date(e.begint_op) <= new Date();
    const status = {
      open: ["Open", "open", e.verkoop_dicht_op ? `Sluit automatisch op ${datumTijd(e.verkoop_dicht_op)}.` : "Sluit automatisch bij het begin."],
      uitverkocht: ["Uitverkocht", "open", "Alle tickets zijn verkocht. Verhoog het aantal tickets om weer te verkopen."],
      nog_niet_open: gepland ? ["Dicht", "dicht", `Opent automatisch op ${datumTijd(e.verkoop_open_vanaf)}.`] : ["Dicht", "dicht", "Bezoekers kunnen nu geen tickets bestellen."],
      gesloten: ["Dicht", "dicht", voorbij ? "Het evenement is begonnen of voorbij." : `Gesloten sinds ${datumTijd(e.verkoop_dicht_op)}.`],
    }[c.verkoop] ?? [c.verkoop, "dicht", ""];
    // A past start time hides the button; say why, so a wrong date is easy to spot.
    if (voorbij) status[2] = "Het evenement is begonnen of voorbij, dus de verkoop kan niet meer open. Klopt de datum niet? Pas \"Begint op\" hieronder aan.";
    pil.textContent = status[0];
    pil.dataset.soort = status[1];
    uitleg.textContent = status[2];
    const isOpen = status[1] === "open";
    knop.textContent = isOpen ? "Verkoop sluiten" : "Verkoop openen";
    knop.className = isOpen ? "knop knop--klein" : "knop knop--klein knop--oranje";
    knop.hidden = voorbij;
    knop.dataset.open = isOpen ? "ja" : "nee";

    // Number of tickets
    const aantal = $("[data-aantalformulier]").elements.max_tickets;
    aantal.value = e.max_tickets;
    aantal.min = Math.max(1, c.verkocht);
    veld("verkocht").textContent = `${c.verkocht} verkocht, ${c.plaatsen_vrij} nog beschikbaar${c.gereserveerd ? `, ${c.gereserveerd} in betaling` : ""}.`;
    veld("voortgang").style.width = `${Math.min(100, Math.round((c.verkocht / e.max_tickets) * 100))}%`;
  }

  async function laadCijfers() {
    const c = await vraag("overzicht", { evenement: slug });
    huidig = c.evenement;
    toonPaneel(c);
    const rijen = [
      ["Verkocht", c.verkocht],
      ["Opbrengst", euro(c.opbrengst_cent)],
      ["Bestellingen", c.bestellingen],
      ["Binnen (gescand)", c.gescand],
      ["Nieuwsbrief", c.nieuwsbrief],
    ];
    const dl = $("[data-cijfers]");
    dl.replaceChildren(...rijen.map(([k, w]) => {
      const div = document.createElement("div");
      const dt = document.createElement("dt"); dt.textContent = k;
      const dd = document.createElement("dd"); dd.textContent = w;
      div.append(dt, dd);
      return div;
    }));
    if (c.mail_niet_verstuurd > 0) melding(`Let op: bij ${c.mail_niet_verstuurd} betaalde bestelling(en) is de ticketmail nog niet verstuurd. Gebruik "Opnieuw" in de lijst.`);
    vulEvenementformulier(c.evenement);
  }

  // --- Orders --------------------------------------------------------------
  async function laadBestellingen() {
    bestellingen = await vraag("bestellingen", { evenement: slug });
    toonBestellingen();
  }

  function toonBestellingen() {
    const zoek = $("[data-zoek]").value.trim().toLowerCase();
    const status = $("[data-status]").value;
    const rijen = bestellingen.filter((o) =>
      (!status || o.status === status) &&
      (!zoek || `${o.voornaam} ${o.achternaam} ${o.email} ${o.woonplaats}`.toLowerCase().includes(zoek)));
    $("[data-aantal-rijen]").textContent = `${rijen.length} bestelling(en), ${rijen.reduce((n, o) => n + o.aantal, 0)} ticket(s)`;
    $("[data-bestellingen]").replaceChildren(...rijen.map((o) => {
      const tr = document.createElement("tr");
      tr.append(cel(datumTijd(o.aangemaakt_op)), cel(`${o.voornaam} ${o.achternaam}`), cel(o.email),
        cel(o.woonplaats), cel(o.aantal), cel(euro(o.bedrag_cent)), cel(STATUS[o.status] ?? o.status));
      const mail = cel(o.status === "betaald" ? (o.mail_verstuurd_op ? datumTijd(o.mail_verstuurd_op) : "Nog niet") : "–");
      if (o.status === "betaald") {
        const knop = document.createElement("button");
        knop.type = "button";
        knop.className = "tabel__knop";
        knop.textContent = "Opnieuw";
        knop.setAttribute("aria-label", `Ticketmail opnieuw sturen naar ${o.email}`);
        knop.addEventListener("click", async () => {
          knop.disabled = true;
          try {
            await vraag("mail_opnieuw", { order_id: o.id });
            melding(`De ticketmail is opnieuw verstuurd naar ${o.email}.`, true);
            await laadBestellingen();
          } catch (e) { melding(e.message); knop.disabled = false; }
        });
        mail.append(" ", knop);
      }
      tr.append(mail);
      return tr;
    }));
  }

  // --- Export (two CSV files, for the back-up) -------------------------------
  function csv(rijen) {
    if (!rijen.length) return "";
    const kolommen = Object.keys(rijen[0]);
    const waarde = (w) => {
      const s = w === null || w === undefined ? "" : String(w);
      // Excel would run text starting with = + - @ as a formula
      const veilig = /^[=+\-@]/.test(s) ? `'${s}` : s;
      return /[";\n]/.test(veilig) ? `"${veilig.replace(/"/g, '""')}"` : veilig;
    };
    return "﻿" + [kolommen.join(";"), ...rijen.map((r) => kolommen.map((k) => waarde(r[k])).join(";"))].join("\r\n");
  }
  function download(naam, inhoud) {
    const url = URL.createObjectURL(new Blob([inhoud], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url; a.download = naam;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  $('[data-actie="export"]').addEventListener("click", async () => {
    try {
      const { orders, tickets } = await vraag("export", { evenement: slug });
      const vandaag = new Date().toISOString().slice(0, 10);
      download(`${vandaag}_${slug}_orders.csv`, csv(orders));
      download(`${vandaag}_${slug}_tickets.csv`, csv(tickets));
      melding("De export staat in je map Downloads. Zet hem in de afgeschermde back-upmap en verwijder hem daarna uit Downloads.", true);
    } catch (e) { melding(e.message); }
  });

  // --- Event settings --------------------------------------------------------
  const lokaal = (iso) => {
    if (!iso) return "";
    const d = new Date(iso);
    const p = (n) => String(n).padStart(2, "0");
    return `${String(d.getFullYear()).padStart(4, "0")}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
  };
  // A year below 2020 is a typing error; refuse it here with a clear message.
  const isoVan = (w) => {
    if (!w) return "";
    const d = new Date(w);
    if (isNaN(d.getTime()) || d.getFullYear() < 2020 || d.getFullYear() > 2100) throw new Error(FOUTEN.ongeldig_begint_op);
    return d.toISOString();
  };
  const centen = (tekst) => {
    const [heel, deel = ""] = tekst.replace(",", ".").split(".");
    return Number(heel) * 100 + Number(deel.padEnd(2, "0"));
  };
  // The server always wants the whole event; start from what is stored.
  async function bewaar(wijzigingen, bericht) {
    const e = { ...huidig, ...wijzigingen };
    const [opgeslagen] = await vraag("evenement_opslaan", { evenement: {
      naam: e.naam, slug: e.slug, locatie: e.locatie, begint_op: e.begint_op,
      prijs_cent: e.prijs_cent, max_tickets: e.max_tickets, max_per_bestelling: e.max_per_bestelling,
      verkoop_open_vanaf: e.verkoop_open_vanaf ?? "", verkoop_dicht_op: e.verkoop_dicht_op ?? "",
      site: e.site ?? "jongerenzang", pagina: e.pagina ?? "/tickets/",
    } });
    slug = opgeslagen.slug;
    await laadEvenementen();
    await laadCijfers();
    melding(bericht(opgeslagen), true);
  }

  const formulier = $("[data-evenementformulier]");
  // A field with an error inside a closed <details> cannot show its message
  // (Safari then refuses to save without a word): open the block first.
  formulier.addEventListener("invalid", (ev) => {
    const blok = ev.target.closest("details");
    if (blok && !blok.open) blok.open = true;
  }, true);
  function vulEvenementformulier(e) {
    const f = formulier.elements;
    f.naam.value = e.naam;
    f.begint_op.value = lokaal(e.begint_op);
    f.locatie.value = e.locatie;
    f.prijs.value = (e.prijs_cent / 100).toFixed(2).replace(".", ",");
    f.max_per_bestelling.value = e.max_per_bestelling;
    f.verkoop_open_vanaf.value = lokaal(e.verkoop_open_vanaf);
    f.verkoop_dicht_op.value = lokaal(e.verkoop_dicht_op);
    f.site.value = e.site ?? "jongerenzang";
    f.pagina.value = e.pagina ?? "/tickets/";
  }
  formulier.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const f = formulier.elements;
    try {
      await bewaar({
        naam: f.naam.value, locatie: f.locatie.value, begint_op: isoVan(f.begint_op.value),
        prijs_cent: centen(f.prijs.value), max_per_bestelling: Number(f.max_per_bestelling.value),
        verkoop_open_vanaf: isoVan(f.verkoop_open_vanaf.value) || null, verkoop_dicht_op: isoVan(f.verkoop_dicht_op.value) || null,
        site: f.site.value, pagina: f.pagina.value,
      }, (e) => `De gegevens van "${e.naam}" zijn opgeslagen.`);
    } catch (e) { melding(e.message); }
  });

  // Open or close the sales with one button.
  $('[data-actie="verkoop"]').addEventListener("click", async (ev) => {
    const knop = ev.currentTarget;
    const openen = knop.dataset.open !== "ja";
    const nu = Date.now();
    knop.disabled = true;
    try {
      await bewaar(openen
        ? {
          // A minute back, so a slightly fast computer clock cannot keep it closed.
          verkoop_open_vanaf: new Date(nu - 60_000).toISOString(),
          verkoop_dicht_op: huidig.verkoop_dicht_op && new Date(huidig.verkoop_dicht_op) <= new Date(nu) ? null : huidig.verkoop_dicht_op,
        }
        : { verkoop_open_vanaf: null },
      () => (openen ? "De ticketverkoop is open." : "De ticketverkoop is dicht."));
    } catch (e) { melding(e.message); } finally { knop.disabled = false; }
  });

  // Change the number of tickets.
  const aantalformulier = $("[data-aantalformulier]");
  aantalformulier.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const max = Number(aantalformulier.elements.max_tickets.value);
    try { await bewaar({ max_tickets: max }, () => `Er zijn nu ${max} tickets.`); } catch (e) { melding(e.message); }
  });

  // New event: separate form, the selected event stays editable.
  const nieuwblok = $("[data-nieuwblok]");
  const nieuwformulier = $("[data-nieuwformulier]");
  $('[data-actie="nieuw-evenement"]').addEventListener("click", () => {
    nieuwblok.hidden = false;
    nieuwformulier.elements.naam.focus();
  });
  $('[data-actie="annuleer-nieuw"]').addEventListener("click", () => {
    nieuwformulier.reset();
    nieuwblok.hidden = true;
  });
  nieuwformulier.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const f = nieuwformulier.elements;
    if (evenementen.some((e) => e.slug === f.slug.value)) return melding("Er is al een evenement met deze vaste naam. Kies een andere.");
    try {
      const [nieuw] = await vraag("evenement_opslaan", { evenement: {
        naam: f.naam.value, slug: f.slug.value, locatie: f.locatie.value, begint_op: isoVan(f.begint_op.value),
        prijs_cent: centen(f.prijs.value), max_tickets: Number(f.max_tickets.value),
        max_per_bestelling: Number(f.max_per_bestelling.value), verkoop_open_vanaf: "", verkoop_dicht_op: "",
        site: f.site.value, pagina: f.pagina.value,
      } });
      slug = nieuw.slug;
      nieuwformulier.reset();
      nieuwblok.hidden = true;
      root.querySelectorAll("[data-paneel], [data-heeft-evenement], [data-actie='annuleer-nieuw']").forEach((el) => { el.hidden = false; });
      await laadEvenementen();
      await toonEvenement();
      melding(`"${nieuw.naam}" is aangemaakt. De verkoop staat nog dicht.`, true);
    } catch (e) { melding(e.message); }
  });

  async function laadEvenementen() {
    evenementen = await vraag("evenementen");
    const select = $("[data-evenementen]");
    select.replaceChildren(...evenementen.map((e) => new Option(e.naam, e.slug, false, e.slug === slug)));
  }
  $("[data-evenementen]").addEventListener("change", async (e) => {
    slug = e.target.value;
    melding("");
    try { await toonEvenement(); } catch (err) { melding(err.message); }
  });
  async function toonEvenement() {
    $("[data-zoek]").value = "";
    await Promise.all([laadCijfers(), laadBestellingen(), laadHerinnering(), laadMailteksten()]);
  }

  // --- Reminder with the tickets (besluit 81) -----------------------------------
  // Sending happens in batches: the page asks the server for the next batch
  // until nobody is left. Closing the page halfway is fine: "Verder versturen"
  // continues where it stopped, nobody gets the reminder twice in one round.
  const herinneringKnop = $('[data-actie="herinnering"]');
  const herinneringAnnuleer = $('[data-actie="herinnering-annuleer"]');
  let herinnering = null;
  let herinneringBezig = false;

  function toonHerinnering() {
    const s = herinnering;
    const l = s.laatste;
    const status = $("[data-herinnering-status]");
    herinneringKnop.dataset.zeker = "";
    herinneringAnnuleer.hidden = true;
    herinneringKnop.hidden = false;
    if (l && s.over > 0) {
      status.textContent = `De herinnering is nog niet aan iedereen verstuurd: nog ${s.over} bestelling(en) te gaan.`;
      herinneringKnop.textContent = `Verder versturen (${s.over})`;
      herinneringKnop.dataset.soort = "verder";
    } else if (s.betaald > 0) {
      status.textContent = `${s.betaald} betaalde bestelling(en) krijgen de herinnering met hun tickets.`;
      herinneringKnop.textContent = "Herinnering met tickets versturen";
      herinneringKnop.dataset.soort = "nieuw";
    } else {
      status.textContent = "Er zijn nog geen betaalde bestellingen.";
      herinneringKnop.hidden = true;
    }
    $("[data-herinnering-log]").textContent = l
      ? `Laatst gestart op ${datumTijd(l.gestart_op)} door ${l.gestart_door}: ${l.verstuurd} verstuurd${l.mislukt ? `, ${l.mislukt} mislukt (onbestaand e-mailadres?)` : ""}${l.klaar_op ? `, klaar op ${datumTijd(l.klaar_op)}` : ""}.`
      : "Nog geen herinnering verstuurd voor dit evenement.";
  }
  async function laadHerinnering() {
    herinnering = await vraag("herinnering_status", { evenement: slug });
    toonHerinnering();
  }

  async function verstuurBatches() {
    herinneringBezig = true;
    herinneringKnop.disabled = true;
    herinneringAnnuleer.hidden = true;
    const status = $("[data-herinnering-status]");
    let totaal = 0;
    try {
      for (;;) {
        status.textContent = `Bezig met versturen… ${totaal} verstuurd. Laat deze pagina open.`;
        const r = await vraag("herinnering_verder", { evenement: slug });
        totaal += r.verstuurd;
        herinnering = r.status;
        if (r.gestopt === "limiet") {
          melding(`MailerSend heeft zijn limiet bereikt na ${totaal} mail(s). Nog ${r.status.over} te gaan: klik morgen op "Verder versturen". Zie docs/beheer-tickets.md over het abonnement van MailerSend.`);
          break;
        }
        if (r.gestopt === "storing") {
          melding(`MailerSend is nu niet bereikbaar (${totaal} verstuurd). Klik later op "Verder versturen".`);
          break;
        }
        if (r.status.over === 0) {
          melding(`De herinnering is verstuurd: ${totaal} mail(s) in deze keer.`, true);
          break;
        }
        // Nothing sent and nothing failed: someone else is busy with the same orders.
        if (r.verstuurd + r.mislukt === 0) break;
      }
    } catch (e) { melding(e.message); }
    finally {
      herinneringBezig = false;
      herinneringKnop.disabled = false;
      await laadHerinnering().catch(() => {});
      await laadBestellingen().catch(() => {});
    }
  }

  herinneringKnop.addEventListener("click", async () => {
    if (herinneringBezig) return;
    if (herinneringKnop.dataset.soort === "verder") return verstuurBatches();
    // Two steps: first click asks for confirmation.
    if (herinneringKnop.dataset.zeker !== "ja") {
      herinneringKnop.dataset.zeker = "ja";
      herinneringKnop.textContent = `Ja, verstuur nu naar ${herinnering.betaald} bestelling(en)`;
      herinneringAnnuleer.hidden = false;
      $("[data-herinnering-status]").textContent = herinnering.laatste
        ? `Let op: op ${datumTijd(herinnering.laatste.gestart_op)} is al een herinnering verstuurd. Iedereen krijgt hem nog een keer. Weet je het zeker?`
        : "Iedereen krijgt de mail met de teksten hieronder. Stuur eerst een proefmail naar jezelf als je dat nog niet deed. Weet je het zeker?";
      return;
    }
    try {
      herinnering = await vraag("herinnering_starten", { evenement: slug });
      await verstuurBatches();
    } catch (e) { melding(e.message); toonHerinnering(); }
  });
  herinneringAnnuleer.addEventListener("click", toonHerinnering);

  // --- Texts of the ticket mail and the reminder -----------------------------------
  const mailformulier = $("[data-mailtekstenformulier]");
  const TM = ["kop", "inhoud"];
  const HR = ["kop", "inhoud"];
  let standaardteksten = null;
  function vulMailteksten(t) {
    const f = mailformulier.elements;
    TM.forEach((k) => { f[`tm_${k}`].value = t.ticketmail[k] ?? ""; });
    HR.forEach((k) => { f[`hr_${k}`].value = t.herinnering[k] ?? ""; });
  }
  async function laadMailteksten() {
    const t = await vraag("mailteksten", { evenement: slug });
    standaardteksten = t.standaard;
    vulMailteksten(t);
  }
  async function bewaarMailteksten() {
    const f = mailformulier.elements;
    await vraag("mailteksten_opslaan", {
      evenement: slug,
      ticketmail: Object.fromEntries(TM.map((k) => [k, f[`tm_${k}`].value])),
      herinnering: Object.fromEntries(HR.map((k) => [k, f[`hr_${k}`].value])),
    });
  }
  mailformulier.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    try { await bewaarMailteksten(); melding("De teksten van de ticketmail zijn opgeslagen.", true); }
    catch (e) { melding(e.message); }
  });
  // A test mail first saves the form, so it shows what is in the fields.
  for (const soort of ["ticketmail", "herinnering"]) {
    const knop = $(`[data-actie="proef-${soort}"]`);
    knop.addEventListener("click", async () => {
      if (!mailformulier.reportValidity()) return;
      knop.disabled = true;
      try {
        await bewaarMailteksten();
        const { verstuurd } = await vraag("proefmail", { evenement: slug, soort });
        melding(`De teksten zijn opgeslagen en de proefmail is verstuurd naar ${verstuurd}.`, true);
      } catch (e) { melding(e.message); } finally { knop.disabled = false; }
    });
  }
  $('[data-actie="standaardteksten"]').addEventListener("click", () => {
    if (!standaardteksten) return;
    vulMailteksten(standaardteksten);
    melding('De standaardteksten staan in het formulier. Klik op "Teksten opslaan" om ze te bewaren.', true);
  });

  // --- Accounts --------------------------------------------------------------
  async function laadAccounts() {
    const lijst = await vraag("beheerders");
    $("[data-accounts]").replaceChildren(...lijst.map((a) => {
      const tr = document.createElement("tr");
      tr.append(cel(a.email), rolCel(a), cel(a.uitnodiging_open ? "Uitgenodigd, nog niet aangemeld" : datumTijd(a.laatst_ingelogd)));
      const actie = document.createElement("td");
      if (a.uitnodiging_open) {
        const opnieuw = document.createElement("button");
        opnieuw.type = "button";
        opnieuw.className = "tabel__knop";
        opnieuw.textContent = "Opnieuw uitnodigen";
        opnieuw.setAttribute("aria-label", `${a.email} opnieuw uitnodigen`);
        opnieuw.addEventListener("click", async () => {
          opnieuw.disabled = true;
          try { await vraag("uitnodiging_opnieuw", { user_id: a.user_id }); melding(`De uitnodiging is opnieuw verstuurd naar ${a.email}.`, true); }
          catch (e) { melding(e.message); }
          finally { opnieuw.disabled = false; }
        });
        actie.append(opnieuw, " ");
      }
      if (!a.ikzelf) {
        const knop = document.createElement("button");
        knop.type = "button";
        knop.className = "tabel__knop";
        knop.textContent = "Verwijderen";
        knop.setAttribute("aria-label", `Account ${a.email} verwijderen`);
        knop.addEventListener("click", async () => {
          if (knop.dataset.zeker !== "ja") { knop.dataset.zeker = "ja"; knop.textContent = "Zeker weten?"; return; }
          try { await vraag("beheerder_verwijderen", { user_id: a.user_id }); melding(`${a.email} is verwijderd.`, true); laadAccounts(); }
          catch (e) { melding(e.message); }
        });
        actie.append(knop);
      } else {
        actie.textContent = "Jij";
      }
      tr.append(actie);
      return tr;
    }));
  }
  // The role of another account can be changed right in the table; your own not
  // (so you cannot lock yourself out). "Geen rol": the account exists but can
  // use neither page, for example after accepting an invitation.
  const ROLNAAM = { kantoor: "Kantoor", scanner: "Scanner" };
  function rolCel(a) {
    const td = document.createElement("td");
    if (a.ikzelf) { td.textContent = ROLNAAM[a.rol] ?? "Geen rol"; return td; }
    const keuze = document.createElement("select");
    keuze.className = "tabel__knop";
    keuze.setAttribute("aria-label", `Rol van ${a.email}`);
    for (const [waarde, naam] of [["geen", "Geen rol"], ["scanner", "Scanner"], ["kantoor", "Kantoor"]]) {
      keuze.append(new Option(naam, waarde, false, (a.rol ?? "geen") === waarde));
    }
    keuze.addEventListener("change", async () => {
      keuze.disabled = true;
      try {
        await vraag("rol_wijzigen", { user_id: a.user_id, rol: keuze.value });
        melding(keuze.value === "geen" ? `${a.email} heeft nu geen toegang meer.` : `${a.email} heeft nu de rol ${ROLNAAM[keuze.value]}.`, true);
        laadAccounts();
      } catch (e) { melding(e.message); keuze.value = a.rol ?? "geen"; }
      finally { keuze.disabled = false; }
    });
    td.append(keuze);
    return td;
  }

  const accountformulier = $("[data-accountformulier]");
  accountformulier.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const f = accountformulier.elements;
    try {
      const knop = accountformulier.querySelector("button");
      knop.disabled = true;
      const uit = await vraag("beheerder_toevoegen", { email: f.email.value, rol: f.rol.value }).finally(() => { knop.disabled = false; });
      melding(uit.uitgenodigd
        ? `Uitnodiging verstuurd naar ${f.email.value}. Diegene kiest via de link in de mail zelf een wachtwoord.`
        : `${f.email.value} had al een account en heeft nu de rol ${ROLNAAM[f.rol.value]}.`, true);
      accountformulier.reset();
      laadAccounts();
    } catch (e) { melding(e.message); }
  });

  // --- Gifts (bonisa.nl, docs/giften.md) ---------------------------------------
  const MAANDSTATUS = { actief: "Actief", gestopt: "Gestopt" };
  async function laadGiften() {
    const [overzicht, maand] = await Promise.all([vraag("giften_overzicht"), vraag("periodieke_giften")]);
    $("[data-giftenoverzicht]").replaceChildren(...(overzicht.length ? overzicht.map((p) => {
      const tr = document.createElement("tr");
      tr.append(cel(p.project_naam), cel(euro(p.opgehaald_cent)), cel(String(p.giften)), cel(String(p.maandelijks_actief)));
      return tr;
    }) : [Object.assign(document.createElement("tr"), { innerHTML: '<td colspan="4">Nog geen giften.</td>' })]));

    $("[data-maandgiften]").replaceChildren(...(maand.length ? [] : [Object.assign(document.createElement("tr"), { innerHTML: '<td colspan="7">Nog geen maandelijkse giften.</td>' })]), ...maand.map((m) => {
      const tr = document.createElement("tr");
      const status = m.status === "gestopt" && m.gestopt_op
        ? `Gestopt ${datumTijd(m.gestopt_op)} (${m.gestopt_door === "gever" ? "door gever" : "door kantoor"})`
        : MAANDSTATUS[m.status] ?? m.status;
      tr.append(cel(`${m.voornaam} ${m.achternaam}`), cel(m.email), cel(m.project), cel(euro(m.bedrag_cent)),
        cel(euro(m.betaald_cent)), cel(status));
      const actie = document.createElement("td");
      if (m.status === "actief") {
        const knop = document.createElement("button");
        knop.type = "button";
        knop.className = "tabel__knop";
        knop.textContent = "Stoppen";
        knop.setAttribute("aria-label", `Maandelijkse gift van ${m.voornaam} ${m.achternaam} stoppen`);
        knop.addEventListener("click", async () => {
          if (knop.dataset.zeker !== "ja") { knop.dataset.zeker = "ja"; knop.textContent = "Zeker weten?"; return; }
          try {
            await vraag("periodiek_stoppen", { id: m.id });
            melding(`De maandelijkse gift van ${m.voornaam} ${m.achternaam} is gestopt, ook bij Mollie.`, true);
            laadGiften();
          } catch (e) { melding(e.message); }
        });
        actie.append(knop);
      }
      tr.append(actie);
      return tr;
    }));
  }

  const giftenexport = $("[data-giftenexport]");
  {
    // Default period: the previous calendar month.
    const nu = new Date();
    const p = (n) => String(n).padStart(2, "0");
    const eerste = new Date(nu.getFullYear(), nu.getMonth() - 1, 1);
    const laatste = new Date(nu.getFullYear(), nu.getMonth(), 0);
    giftenexport.elements.van.value = `${eerste.getFullYear()}-${p(eerste.getMonth() + 1)}-01`;
    giftenexport.elements.tot.value = `${laatste.getFullYear()}-${p(laatste.getMonth() + 1)}-${p(laatste.getDate())}`;
  }
  giftenexport.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const { van, tot } = giftenexport.elements;
    try {
      const rijen = await vraag("giften_export", { van: van.value, tot: tot.value });
      if (!rijen.length) return melding("Geen giften in deze periode.", true);
      download(`giften_${van.value}_tot_${tot.value}.csv`, csv(rijen));
      melding("De export staat in je map Downloads. Verwijder hem daar na gebruik.", true);
    } catch (e) { melding(e.message); }
  });

  // --- Forms (bonisa.nl, docs/formulieren.md) ----------------------------------
  const SOORTEN = { contact: "Contact", uitnodiging: "Nodig ons uit", magazine: "Magazine", vrijwilliger: "Vrijwilliger", adreswijziging: "Adreswijziging" };
  const formulierfilter = $("[data-formulierfilter]");
  {
    // Default period: the last 30 days.
    const p = (n) => String(n).padStart(2, "0");
    const dag = (d) => `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
    const nu = new Date();
    formulierfilter.elements.tot.value = dag(nu);
    formulierfilter.elements.van.value = dag(new Date(nu.getFullYear(), nu.getMonth(), nu.getDate() - 30));
  }
  const formulierVraag = () => {
    const { soort, van, tot } = formulierfilter.elements;
    return vraag("formulieren", { soort: soort.value, van: van.value, tot: tot.value });
  };
  async function laadFormulieren() {
    const lijst = await formulierVraag();
    $("[data-formulieren]").replaceChildren(...(lijst.length ? [] : [Object.assign(document.createElement("tr"), { innerHTML: '<td colspan="7">Geen berichten in deze periode.</td>' })]), ...lijst.map((f) => {
      const tr = document.createElement("tr");
      const inhoud = Object.values(f.gegevens ?? {}).join(" · ");
      tr.append(cel(datumTijd(f.datum)), cel(SOORTEN[f.soort] ?? f.soort), cel(`${f.voornaam} ${f.achternaam}`),
        cel([f.email, f.telefoon].filter(Boolean).join(" · ")), cel(inhoud),
        cel(f.afgehandeld_op ? `Afgehandeld ${datumTijd(f.afgehandeld_op)}` : "Nieuw"));
      const actie = document.createElement("td");
      const knop = document.createElement("button");
      knop.type = "button";
      knop.className = "tabel__knop";
      knop.textContent = f.afgehandeld_op ? "Terug naar nieuw" : "Afgehandeld";
      knop.addEventListener("click", async () => {
        try { await vraag("formulier_afhandelen", { id: f.id, klaar: !f.afgehandeld_op }); laadFormulieren(); } catch (e) { melding(e.message); }
      });
      const weg = document.createElement("button");
      weg.type = "button";
      weg.className = "tabel__knop";
      weg.textContent = "Verwijderen";
      weg.setAttribute("aria-label", `Bericht van ${f.voornaam} ${f.achternaam} verwijderen`);
      weg.addEventListener("click", async () => {
        if (weg.dataset.zeker !== "ja") { weg.dataset.zeker = "ja"; weg.textContent = "Zeker weten?"; return; }
        try { await vraag("formulier_verwijderen", { id: f.id }); melding("Het bericht is verwijderd.", true); laadFormulieren(); } catch (e) { melding(e.message); }
      });
      actie.append(knop, weg);
      tr.append(actie);
      return tr;
    }));
  }
  formulierfilter.addEventListener("submit", (ev) => { ev.preventDefault(); laadFormulieren().catch((e) => melding(e.message)); });
  $('[data-actie="formulieren-export"]').addEventListener("click", async () => {
    try {
      const lijst = await formulierVraag();
      if (!lijst.length) return melding("Geen berichten in deze periode.", true);
      const rijen = lijst.map((f) => ({
        datum: f.datum, formulier: SOORTEN[f.soort] ?? f.soort, voornaam: f.voornaam, achternaam: f.achternaam,
        email: f.email, telefoon: f.telefoon ?? "", ...f.gegevens, nieuwsbrief: f.nieuwsbrief ? "ja" : "nee",
        afgehandeld: f.afgehandeld_op ?? "",
      }));
      // Same columns in every row, also when the forms differ.
      const kolommen = [...new Set(rijen.flatMap((r) => Object.keys(r)))];
      download(`formulieren_${formulierfilter.elements.van.value}_tot_${formulierfilter.elements.tot.value}.csv`,
        csv(rijen.map((r) => Object.fromEntries(kolommen.map((k) => [k, r[k] ?? ""])))));
      melding("De export staat in je map Downloads. Verwijder hem daar na gebruik.", true);
    } catch (e) { melding(e.message); }
  });

  // --- Webshop (docs/winkel.md) ----------------------------------------------------
  const winkelfilter = $("[data-winkelfilter]");
  {
    // Default period: the last 30 days.
    const p = (n) => String(n).padStart(2, "0");
    const dag = (d) => `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
    const nu = new Date();
    winkelfilter.elements.tot.value = dag(nu);
    winkelfilter.elements.van.value = dag(new Date(nu.getFullYear(), nu.getMonth(), nu.getDate() - 30));
  }
  const winkelVraag = () => vraag("winkel_bestellingen", { van: winkelfilter.elements.van.value, tot: winkelfilter.elements.tot.value });
  const winkelStatus = (b) => b.status === "terugbetaald" ? "Terugbetaald"
    : b.afgehandeld_op ? `Afgehandeld ${datumTijd(b.afgehandeld_op)}` : (b.levering === "verzenden" ? "Nog versturen" : "Klaarleggen");
  async function laadWinkel() {
    const lijst = await winkelVraag();
    $("[data-winkelbestellingen]").replaceChildren(...(lijst.length ? [] : [Object.assign(document.createElement("tr"), { innerHTML: '<td colspan="8">Geen bestellingen in deze periode.</td>' })]), ...lijst.map((b) => {
      const tr = document.createElement("tr");
      tr.append(cel(`W-${b.nummer}`), cel(datumTijd(b.datum)),
        cel([`${b.voornaam} ${b.achternaam}`, b.email, b.telefoon].filter(Boolean).join(" · ")),
        cel([b.producten, b.opmerking ? `Opmerking: ${b.opmerking}` : ""].filter(Boolean).join(" · ")),
        cel(b.levering === "verzenden" ? `Verzenden: ${b.adres}` : "Afhalen"), cel(euro(b.totaal_cent)), cel(winkelStatus(b)));
      const actie = document.createElement("td");
      if (b.status === "betaald") {
        const knop = document.createElement("button");
        knop.type = "button";
        knop.className = "tabel__knop";
        knop.textContent = b.afgehandeld_op ? "Terug naar open" : "Afgehandeld";
        knop.setAttribute("aria-label", `Bestelling W-${b.nummer}: ${knop.textContent}`);
        knop.addEventListener("click", async () => {
          try { await vraag("winkel_afhandelen", { id: b.id, klaar: !b.afgehandeld_op }); laadWinkel(); } catch (e) { melding(e.message); }
        });
        actie.append(knop);
      }
      tr.append(actie);
      return tr;
    }));
  }
  winkelfilter.addEventListener("submit", (ev) => { ev.preventDefault(); laadWinkel().catch((e) => melding(e.message)); });
  $('[data-actie="winkel-export"]').addEventListener("click", async () => {
    try {
      const lijst = await winkelVraag();
      if (!lijst.length) return melding("Geen bestellingen in deze periode.", true);
      download(`webwinkel_${winkelfilter.elements.van.value}_tot_${winkelfilter.elements.tot.value}.csv`, csv(lijst.map((b) => ({
        nummer: `W-${b.nummer}`, datum: b.datum, voornaam: b.voornaam, achternaam: b.achternaam, email: b.email,
        telefoon: b.telefoon ?? "", producten: b.producten, levering: b.levering, adres: b.adres ?? "", opmerking: b.opmerking ?? "",
        verzendkosten: (b.verzendkosten_cent / 100).toFixed(2).replace(".", ","), totaal: (b.totaal_cent / 100).toFixed(2).replace(".", ","),
        status: winkelStatus(b), mollie_betaling: b.mollie_betaling ?? "",
      }))));
      melding("De export staat in je map Downloads. Verwijder hem daar na gebruik.", true);
    } catch (e) { melding(e.message); }
  });

  $("[data-zoek]").addEventListener("input", toonBestellingen);
  $("[data-status]").addEventListener("change", toonBestellingen);

  Inloggen.start({
    rollen: ["kantoor"],
    klaar: async () => {
      try {
        await laadEvenementen();
        if (!evenementen.length) {
          // Nothing to show yet: only the form for a new event and the accounts.
          root.querySelectorAll("[data-paneel], [data-heeft-evenement]").forEach((el) => { el.hidden = true; });
          nieuwblok.hidden = false;
          $('[data-actie="annuleer-nieuw"]').hidden = true;
          await Promise.all([laadAccounts(), laadGiften(), laadFormulieren(), laadWinkel()]);
          return melding("Er is nog geen evenement. Maak hieronder het eerste evenement aan.", true);
        }
        if (!evenementen.some((e) => e.slug === slug)) slug = evenementen[0].slug;
        await Promise.all([laadCijfers(), laadBestellingen(), laadHerinnering(), laadMailteksten(), laadAccounts(), laadGiften(), laadFormulieren(), laadWinkel()]);
      } catch (e) { melding(e.message); }
    },
  });
})();
