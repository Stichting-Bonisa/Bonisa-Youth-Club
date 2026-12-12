// Webshop (/winkel/, docs/winkel.md): shopping cart, filters, photo gallery,
// cart page with the order form, and the thank-you page.
// The cart lives in this browser only (localStorage: product, size, number;
// no personal data). Prices shown here are for information: the function
// winkel-bestelling calculates the real amount from /winkel/producten.json.
(() => {
  const SLEUTEL = "byc-winkelmand";
  const euro = (cent) => new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR" }).format(cent / 100);
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  // --- Cart ---------------------------------------------------------------------
  const leesMand = () => {
    try {
      const m = JSON.parse(localStorage.getItem(SLEUTEL) || "[]");
      return Array.isArray(m) ? m.filter((r) => r && typeof r.slug === "string" && Number.isInteger(r.aantal) && r.aantal > 0) : [];
    } catch { return []; }
  };
  let mand = leesMand();
  const bewaar = () => {
    try { localStorage.setItem(SLEUTEL, JSON.stringify(mand)); } catch { /* private mode: cart for this page only */ }
    toonTeller();
  };
  const aantalStuks = () => mand.reduce((s, r) => s + r.aantal, 0);
  function toonTeller() {
    $$("[data-mandteller]").forEach((t) => { t.textContent = String(aantalStuks()); });
  }
  toonTeller();
  // Another tab changed the cart.
  window.addEventListener("storage", (e) => { if (e.key === SLEUTEL) { mand = leesMand(); toonTeller(); toonMand(); } });

  // --- "In mandje" ------------------------------------------------------------------
  $$("[data-kopen]").forEach((f) => {
    const status = $(".in-mandje__status", f);
    f.addEventListener("submit", (e) => {
      e.preventDefault();
      const maatVeld = f.elements.maat;
      const maat = maatVeld ? (maatVeld.value ?? "") : "";
      status.classList.remove("in-mandje__status--fout");
      if (maatVeld && !maat) {
        status.textContent = "Kies eerst een maat.";
        status.classList.add("in-mandje__status--fout");
        return;
      }
      const slug = f.dataset.product;
      const bestaand = mand.find((r) => r.slug === slug && (r.maat || "") === maat);
      if (bestaand) bestaand.aantal = Math.min(20, bestaand.aantal + 1);
      else mand.push({ slug, maat, aantal: 1 });
      bewaar();
      status.replaceChildren("In je mandje. ", Object.assign(document.createElement("a"), { href: "/winkel/mandje/", textContent: "Bekijk je mandje" }));
    });
  });

  // --- Filters on /winkel/ -------------------------------------------------------------
  const filters = $("[data-filters]");
  if (filters) {
    filters.hidden = false;
    filters.addEventListener("click", (e) => {
      const knop = e.target.closest("[data-filter]");
      if (!knop) return;
      $$("[data-filter]", filters).forEach((b) => b.setAttribute("aria-pressed", String(b === knop)));
      $$("[data-soort]").forEach((li) => { li.hidden = !!knop.dataset.filter && li.dataset.soort !== knop.dataset.filter; });
    });
  }

  // --- Photo gallery on a product page -------------------------------------------------
  const galerij = $("[data-galerij]");
  const bron = galerij && $("[data-galerij-bron]", galerij);
  if (bron) {
    const groot = $(".galerij__groot", galerij);
    const fotos = $$(":scope > picture, :scope > img", bron);
    $$("[data-foto]", galerij).forEach((knop) => knop.addEventListener("click", () => {
      const nieuw = fotos[Number(knop.dataset.foto)].cloneNode(true);
      const img = nieuw.tagName === "IMG" ? nieuw : $("img", nieuw);
      img.loading = "eager";
      groot.firstElementChild.replaceWith(nieuw);
      $$("[data-foto]", galerij).forEach((b) => b.setAttribute("aria-pressed", String(b === knop)));
    }));
  }

  // --- Cart page ------------------------------------------------------------------------
  const pagina = document.getElementById("mandpagina");
  const info = new Map(pagina ? $$("[data-productinfo] [data-product]", pagina).map((li) => [li.dataset.product, {
    naam: li.dataset.naam, detail: li.dataset.detail, prijs: Number(li.dataset.prijsCent), foto: $("picture, img", li),
  }]) : []);
  const form = document.getElementById("winkelformulier");

  function toonMand() {
    if (!pagina) return;
    // Products that are no longer for sale are dropped from the cart.
    const voor = mand.length;
    mand = mand.filter((r) => info.has(r.slug));
    if (mand.length !== voor) bewaar();

    const leeg = mand.length === 0;
    $("[data-leeg]", pagina).hidden = !leeg;
    const blok = $("[data-mand]", pagina);
    if (!blok) return;
    blok.hidden = leeg;

    $("[data-regels]", pagina).replaceChildren(...mand.map((r, i) => {
      const p = info.get(r.slug);
      const li = document.createElement("li");
      li.className = "mandregel";
      const foto = document.createElement("div");
      foto.className = "mandregel__foto";
      foto.append(p.foto.cloneNode(true));
      const tekst = document.createElement("div");
      tekst.className = "mandregel__tekst";
      const kop = document.createElement("div");
      kop.className = "mandregel__kop";
      const naam = document.createElement("h2");
      naam.className = "mandregel__naam";
      naam.textContent = p.naam;
      const sub = document.createElement("p");
      sub.className = "mandregel__detail";
      sub.textContent = [p.detail, r.maat ? `Maat ${r.maat}` : ""].filter(Boolean).join(" · ");
      const bedrag = document.createElement("strong");
      bedrag.textContent = euro(r.aantal * p.prijs);
      const links = document.createElement("div");
      links.append(naam, sub);
      kop.append(links, bedrag);

      const label = `${p.naam}${r.maat ? `, maat ${r.maat}` : ""}`;
      const onder = document.createElement("div");
      onder.className = "mandregel__onder";
      const teller = document.createElement("div");
      teller.className = "teller";
      const stap = (d, t, aria) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "teller__knop";
        b.textContent = t;
        b.setAttribute("aria-label", aria);
        b.addEventListener("click", () => {
          r.aantal = Math.min(20, r.aantal + d);
          if (r.aantal < 1) mand.splice(i, 1);
          bewaar(); toonMand();
        });
        return b;
      };
      const aantal = document.createElement("span");
      aantal.className = "mandregel__aantal";
      aantal.textContent = String(r.aantal);
      teller.append(stap(-1, "−", `Eén ${label} minder`), aantal, stap(1, "+", `Eén ${label} meer`));
      const stuk = document.createElement("span");
      stuk.className = "mandregel__stuk";
      stuk.textContent = `${euro(p.prijs)} per stuk`;
      const weg = document.createElement("button");
      weg.type = "button";
      weg.className = "mandregel__weg";
      weg.textContent = "Verwijder";
      weg.setAttribute("aria-label", `${label} verwijderen`);
      weg.addEventListener("click", () => { mand.splice(i, 1); bewaar(); toonMand(); });
      onder.append(teller, stuk, weg);
      tekst.append(kop, onder);
      li.append(foto, tekst);
      return li;
    }));

    const subtotaal = mand.reduce((s, r) => s + r.aantal * info.get(r.slug).prijs, 0);
    const verzenden = form?.elements.levering?.value === "verzenden";
    const gratisVanaf = Number(pagina.dataset.gratisVanafCent) || 0;
    const vk = verzenden && !(gratisVanaf > 0 && subtotaal >= gratisVanaf) ? Number(pagina.dataset.verzendkostenCent) || 0 : 0;
    $("[data-subtotaal]", pagina).textContent = euro(subtotaal);
    $("[data-verzendkosten]", pagina).textContent = verzenden ? (vk ? euro(vk) : "gratis") : "afhalen, gratis";
    $("[data-totaal]", pagina).textContent = euro(subtotaal + vk);
  }

  if (form) {
    const adres = $("[data-adres]", form);
    const wissel = () => {
      const verzenden = form.elements.levering.value === "verzenden";
      adres.hidden = !verzenden;
      $$("input", adres).forEach((i) => { i.required = verzenden; });
      $$("[data-uitleg]", form).forEach((p) => { p.hidden = p.dataset.uitleg !== form.elements.levering.value; });
      toonMand();
    };
    $$('input[name="levering"]', form).forEach((i) => i.addEventListener("change", wissel));
    wissel();

    const MELDINGEN = {
      winkel_dicht: "De webwinkel is op dit moment gesloten.",
      lege_winkelmand: "Je winkelmand is leeg.",
      onbekend_product: "Een product in je mandje is niet meer te koop. Haal het weg en probeer het opnieuw.",
      uitverkocht: "Een product of maat in je mandje is net uitverkocht. Haal het weg en probeer het opnieuw.",
      kies_maat: "Kies bij elk shirt een maat.",
      ongeldig_aantal: "Je kunt maximaal 20 stuks van één product bestellen.",
      te_veel_regels: "Je mandje is te vol. Bestel in twee keer.",
      ongeldige_levering: "Kies afhalen of verzenden.",
      ongeldig_adres: "Vul je adres goed in, met een Nederlandse postcode.",
      ongeldige_gegevens: "Niet alle verplichte velden zijn goed ingevuld.",
      geen_akkoord: "Ga akkoord met de voorwaarden en de privacyverklaring.",
      te_veel_bestellingen: "Je hebt het afgelopen uur al vaak besteld. Probeer het later opnieuw.",
      betaling_mislukt: "Het betalen kon niet worden gestart. Probeer het opnieuw.",
      fout: "Er ging iets mis. Probeer het opnieuw of mail ons.",
    };
    const melding = document.getElementById("melding");
    const knop = document.getElementById("bestelknop");
    const toonMelding = (t) => {
      melding.textContent = t;
      melding.hidden = !t;
      if (t) melding.scrollIntoView({ behavior: "smooth", block: "center" });
    };
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      toonMelding("");
      if (!form.reportValidity()) return;
      knop.disabled = true;
      const tekst = knop.textContent;
      knop.textContent = "Even geduld…";
      try {
        const r = await fetch(`${pagina.dataset.functies}/winkel-bestelling`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-region": "eu-central-1" },
          body: JSON.stringify({ ...Object.fromEntries(new FormData(form)), mand: mand.map(({ slug, maat, aantal }) => ({ slug, maat, aantal })) }),
        });
        const data = await r.json();
        if (r.ok && data.checkoutUrl) {
          location.href = data.checkoutUrl; // to Mollie
          return;
        }
        toonMelding(MELDINGEN[data.fout] ?? MELDINGEN.fout);
      } catch {
        toonMelding(MELDINGEN.fout);
      }
      knop.disabled = false;
      knop.textContent = tekst;
    });
  }
  toonMand();

  // --- Thank-you page -------------------------------------------------------------
  const bedankt = document.getElementById("winkelbedankt");
  if (bedankt) {
    const id = new URLSearchParams(location.search).get("bestelling") ?? "";
    const toon = (naam) => $$(".uitslag", bedankt).forEach((u) => { u.hidden = u.dataset.toon !== naam; });
    let pogingen = 0;
    const opnieuw = () => { if (pogingen++ < 20) setTimeout(vraag, 3000); else toon("open"); };
    const vraag = async () => {
      try {
        const r = await fetch(`${bedankt.dataset.functies}/winkelinfo?bestelling=${encodeURIComponent(id)}`, { headers: { "x-region": "eu-central-1" } });
        if (r.status === 404 || r.status === 400) return toon("onbekend");
        const s = await r.json();
        if (s.status === "betaald" || s.status === "terugbetaald") {
          $('[data-veld="nummer"]', bedankt).textContent = `W-${s.nummer}`;
          $('[data-veld="bedrag"]', bedankt).textContent = euro(s.totaal_cent);
          $$("[data-levering]", bedankt).forEach((p) => { p.hidden = p.dataset.levering !== s.levering; });
          // Paid: the cart is done.
          mand = []; bewaar();
          return toon("betaald");
        }
        if (s.status === "open") { toon(pogingen === 0 ? "laden" : "open"); return opnieuw(); }
        toon("mislukt");
      } catch {
        opnieuw();
      }
    };
    vraag();
  }
})();
