# CLAUDE.md

Context voor Claude (en andere bouwers) die in deze repository werken.

## Wat dit is

De websites van Stichting Bonisa, een christelijke zendingsorganisatie uit Lisse. Eerst **jongerenzang.nl** (Katwijkse Jongerenzang, D.V. vrijdag 21 mei 2027, thema "Gods Koninkrijk komt! – Met recht, vrede en blijdschap"), daarna **bonisa.nl**.

Opdrachtgever en technisch aanspreekpunt: Hugo (Bonisa Youth Club). Beheer na oplevering: kantoor van Bonisa, niet-technisch. Documenteer alles zo dat een opvolger van Hugo het zonder hem kan overnemen.

Tijdens de bouw: lokaal en met testaccounts (Mollie-testmodus). Accounts op naam van de stichting volgen vóór livegang (besluit 18).

## Lees eerst

1. `docs/plan.md`: het plan, gegevensmodel, mappenstructuur, fases
2. `docs/beslissingen.md`: gemaakte keuzes; nieuwe keuzes hier toevoegen
3. `docs/beveiliging.md`: harde regels over gegevens en locatie
4. `design/README.md` en `design/bonisa-huisstijl/`: het ontwerp, de huisstijl en de ontwerpregels
5. `docs/open-vragen.md`: wat nog openstaat
6. `docs/onderhoud.md`: wie wat bijwerkt, meldingen, controlelijst
7. `docs/ontmoetingsreis.md`: de sponsorpagina's van de jongerenreis en wat daar nooit op mag
8. `docs/controles.md`: de automatische controles bij elke wijziging en de GitHub-instellingen
9. `docs/sterrenavond.md`: de Sterrenavond, een tweede evenement met tickets op deze site
10. `docs/livegang.md`: online zonder betalen, en wat er nog moet tot Mollie live is
11. `docs/winkel.md`: de webwinkel Kingfisher (shirts, sokken, notitieboekjes)

## Techniek

- Sitegenerator: **Eleventy 3** (besluit 23). Sjablonen in gewone HTML (Nunjucks), zo dicht mogelijk bij `design/`. Uitleg van de opbouw: `docs/hoe-de-site-werkt.md`.
- Hosting: **Cloudflare Workers, alleen statische bestanden** (besluit 45). Instellingen in `wrangler.jsonc`; er draait geen Worker-code. Variabelen voor de bouw staan in Cloudflare onder Settings → Build → Build variables and secrets.
- Bewerkscherm: **Pages CMS**, de online versie op app.pagescms.org (besluit 48), configuratie in `.pages.yml`. Alles wat kantoor moet kunnen aanpassen (teksten, foto's, datum, prijs, hosts, musici, shirts) staat als JSON in `site/_data/` (één bestand per onderdeel, besluit 26), niet in sjablonen. Nieuw veld in een datafile? Voeg het ook toe aan `.pages.yml`.
- Database en functies: **Supabase, regio Frankfurt (`eu-central-1`)**. Functies altijd vastzetten op die regio. Code in `supabase/`; uitleg in `docs/ticketsysteem.md` en, voor giften, `docs/giften.md`. Functies zonder npm-pakketten (besluit 31).
- Betalen: **Mollie** (iDEAL), betalen op de pagina van Mollie.
- Mail: MailerSend (ticketmail), MailerLite (nieuwsbrief, alleen met vinkje). Beide via `fetch` in `supabase/functions/_shared/`.

## Opdrachten

- `npm install`: eenmalig, installeert Eleventy
- `npm start`: testversie op http://localhost:8080, ververst bij elke wijziging
- `npm run build`: bouwt de site in `_site/` (dit doet Cloudflare ook)
- `npm run db:start` / `db:stop` / `db:reset`: lokale Supabase (Docker nodig)
- `npm run functies`: de functies lokaal (eerst `supabase/functions/.env.example` kopiëren naar `.env.local`)
- `npm run nep`: nagebootste Mollie, MailerSend en MailerLite (mails op http://localhost:54399/mails)
- `npm run test:tickets`: alle tests van het ticketsysteem
- `npm run start:giften`: testversie mét de geefpagina's (`/geven/`, voor bonisa.nl)
- `npm run test:giften`: alle tests van de giften (niet tegelijk met `test:tickets`)
- `npm run test:formulieren`: alle tests van de formulieren van bonisa.nl (ook los draaien)
- `npm run test:winkel`: alle tests van de webwinkel (ook los draaien)
- `npm run controle`: bouwt de site en controleert de harde regels en sleutels, zoals GitHub bij elke wijziging doet (`docs/controles.md`)

## Harde regels

- **Persoonsgegevens bij voorkeur in de EU** (besluit 48); nu staan ze allemaal bij Supabase in Frankfurt. Geen Cloudflare Workers/Functions voor iets met persoonsgegevens. Geen nieuwe dienst zonder eerst de locatie in `docs/beveiliging.md` te zetten.
- **Geen geheimen in de repository.** Sleutels alleen in de instellingen van Supabase. `.env` staat in `.gitignore`.
- **Mollie-meldingen altijd nacontroleren** bij de Mollie API; bedragen altijd op de server berekenen.
- **Foto's:** EXIF/GPS-gegevens altijd verwijderen bij het bouwen (gebeurt automatisch voor elke `<img>` via Eleventy Image; nooit originele foto's los meekopiëren naar `_site`). Geen herkenbare partners in Azië publiceren.
- **Geen externe bronnen:** geen lettertypen, scripts of trackers van andere domeinen; de CSP in `site/_headers.njk` blokkeert ze. Geen `style=""` in sjablonen: alle opmaak in `site/assets/css/site.css`.
- **Toegankelijk:** echte `<button>`, `<a>`, `<label>`; contrast minimaal 4,5:1; aanraakdoelen ≥ 44 px; werkt op telefoonbreedte.
- **Eenvoud boven slimheid:** zo min mogelijk afhankelijkheden. Elke nieuwe npm-dependency moet een reden hebben in `docs/beslissingen.md`.

## Werkwijze

- Wijzigingen via een branch en pull request; Cloudflare maakt per pull request een testversie. Nooit direct op `main`.
- Documentatie bijwerken in dezelfde pull request als de code.
- De controles in GitHub Actions (`.github/workflows/controles.yml`) moeten groen zijn. Nooit een check uitzetten of een test weghalen om groen te krijgen; nieuwe pagina's en functies krijgen er een controle of test bij (`docs/controles.md`).
- Commitberichten volgens [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/): `type(scope): omschrijving`, bijvoorbeeld `feat(tickets): bestelformulier`, `fix(css): menu op telefoon`, `docs: uitleg back-up`. Types: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`.
- Schrijf documentatie voor kantoor in eenvoudig Nederlands; code-commentaar mag Engels.
- Taal van de site: Nederlands. "D.V." voor toekomstige datums.

## Status

4 november 2026:
- Fase 1 gebouwd: de homepage van jongerenzang.nl in Eleventy, met `.pages.yml` voor Pages CMS.
- Fase 2 gebouwd en lokaal getest: bestellen en betalen (`supabase/`, `site/tickets/`), met een nagebootste Mollie. Nog geen echte Mollie (besluit 30).
- Fase 3 gebouwd en lokaal getest: ticketmail met QR-codes, ticketpagina `/tickets/mijn/`, scanpagina `/scan/`, beheerpagina `/beheer/`, nieuwsbrief naar MailerLite.
- Giften voor bonisa.nl gebouwd en lokaal getest: eenmalig en maandelijks, per project (`docs/giften.md`). Geefpagina's alleen met `GIFTEN_PAGINAS=aan`.
- Sponsorpagina's van de Ontmoetingsreis gebouwd (10 november, `docs/ontmoetingsreis.md`): per deelnemer een pagina op het bestaande geefsysteem. **Nooit het land, plaatsen of precieze datums noemen**, ook niet in bestandsnamen, commits of pull requests; alleen "Azië".
- 24 november: bonisa.nl krijgt een eigen repository (`Stichting-Bonisa/Bonisa`). **De achterkant voor beide sites blijft hier** (`supabase/`, besluit 71, `docs/twee-sites.md`). Formulieren voor bonisa.nl gebouwd en getest (`docs/formulieren.md`).
- 25 november: eindtest van jongerenzang.nl op de testsite (`docs/ticketsysteem.md` §5, Eindtest). Ticketverkoop staat aan; alle ticketknoppen gaan naar `/tickets/`.
- 5 december: Sterrenavond (12 februari 2027) op `/sterrenavond/` met tickets via hetzelfde ticketsysteem; per evenement een eigen bestelpagina (besluit 78, `docs/sterrenavond.md`). Voorlopig op deze site; bonisa.nl later.
- 5 december: de sponsorpagina's van de Ontmoetingsreis staan tijdelijk op jongerenzang.nl (besluit 79): grote foto bovenaan, foto's van het werk, zoeken op naam, deelnemers Adrienne, Annemarie en Hugo.
- 12 december: klaar om live te gaan **zonder online betalen** (besluit 80, `docs/livegang.md`): schakelaar "Online betalen staat aan" in `site.json` verbergt alle bestel- en geefformulieren. Aanzetten zodra Mollie live is. jongerenzang.nl wordt een tweede Worker (`--env live`); workers.dev blijft de testsite (`TESTSITE=aan`). jongerenzang.nl toont eerst alleen een save the date (besluit 82, schakelaar "Volledige site op jongerenzang.nl").
- 12 december: teksten van de ticketmail per evenement aanpasbaar op `/beheer/`, logo's in de mail, en de knop "Herinnering met tickets versturen" (besluit 81, `docs/ticketsysteem.md` §6).
- 12 december: webwinkel Kingfisher op `/winkel/` (besluit 83, `docs/winkel.md`): shirts, sokken en notitieboekjes, afhalen of verzenden, eigen Mollie-profiel met het saldo van de BYC (besluit 84). Bestellen alleen als "Webwinkel staat open" én online betalen aan staan. Zolang jongerenzang.nl een save the date is, staat de winkel alleen op de testsite (`WINKEL=aan` voor de controles).
- Nog niets op jongerenzang.nl zelf. Volgende stap: online zetten in Hugo's accounts (besluit 38); vanaf 25 november de voorkant van bonisa.nl.
