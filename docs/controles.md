# Controles: zo blijft de site heel

Laatst bijgewerkt: 1 december 2026. Voor kantoor, het technisch aanspreekpunt en een opvolger.

Bij elke wijziging controleert GitHub automatisch of de site nog werkt (besluit 75). Dat gebeurt bij elke pull request en bij elke wijziging op `main`, ook als kantoor iets aanpast in Pages CMS. De instellingen staan in `.github/workflows/controles.yml`.

Checks vangen alleen wat ze testen. Ze maken fouten veel kleiner, maar niet onmogelijk. Kijk daarom bij een grotere wijziging ook zelf even naar de testversie die Cloudflare per pull request maakt.

## Wat er gecontroleerd wordt

| Controle | Wat | Vangt bijvoorbeeld |
| --- | --- | --- |
| Bouwen | De site wordt twee keer gebouwd: als jongerenzang.nl en met de geefpagina's aan | Een foto die is weggehaald maar nog gebruikt wordt, een kapot JSON-bestand |
| Harde regels (`scripts/controleer-site.mjs`) | Alle pagina's bestaan, ook elke productpagina van de webwinkel met een geldige prijs; geen "undefined" of lege velden in de tekst; elke link en foto bestaat; elke foto heeft een beschrijving (alt); niets van andere domeinen (scripts, lettertypen, trackers); geen `style=""`; beveiligingsregels (CSP) staan er; scan-, beheer-, ticket- en reispagina's altijd verborgen voor Google; geen foto's met EXIF/GPS; geen bestand boven 25 MB | Een veld dat in Pages CMS leeg is gelaten, een plaatje van een andere site, een losse foto met locatiegegevens |
| Geen sleutels (`scripts/controleer-geheimen.mjs`) | Zoekt in alle bestanden naar sleutels van Mollie, Supabase, MailerSend, MailerLite en GitHub, en naar `.env`-bestanden | Een sleutel die per ongeluk is meegekopieerd |
| Browsertest (`scripts/browsertest.mjs`) | Opent elke pagina in Chrome, op een laptop en op een telefoon, met dezelfde beveiligingsregels als Cloudflare. Test ook de knop + op het bestelformulier en het mandje van de webwinkel (product erin, juiste totaal); staat online betalen uit (besluit 80), dan juist dat er geen formulier is. In GitHub draait hij in beide standen. In GitHub bouwt de browsertest met `VOLLEDIGE_SITE=aan` (alle pagina's) én zonder (save the date, besluit 82). `npm run controle` bouwt ook de testsite (`TESTSITE=aan`) en controleert dat die nergens in Google kan komen | JavaScript-fouten, bestanden die geblokkeerd worden, een pagina die op een telefoon te breed is |
| Achterkant (`supabase/tests/`) | Alle tests van tickets, giften, formulieren en de webwinkel tegen een lokale Supabase en een nagebootste Mollie. Alleen als er iets in `supabase/` of `package.json` is veranderd | Een fout in bestellen, betalen, de ticketmail, scannen, de beheerpagina, giften of de webwinkel |

## Wat te doen bij een rood kruis

**Kantoor (wijziging in Pages CMS):** je wijziging komt niet online; de site blijft zoals hij was. Cloudflare zet een mislukte bouw nooit online. Open in GitHub het tabblad **Actions**, klik op de rode regel en lees de regels met ✗. Daar staat in gewone woorden wat er mis is (bijvoorbeeld "bevat undefined: een veld in site/_data/ is leeg"). Herstel het in Pages CMS. Kom je er niet uit, maak dan je laatste wijziging ongedaan of vraag het technisch aanspreekpunt.

**Pull request:** de pull request kan niet worden samengevoegd tot alles groen is. Los het op in dezelfde branch; de controles draaien dan vanzelf opnieuw. Nooit een check uitzetten of een test weghalen om groen te krijgen.

## Zelf draaien (op je eigen computer)

| Opdracht | Wat |
| --- | --- |
| `npm run controle` | Bouwen, harde regels en sleutels, zoals GitHub dat doet (± 10 seconden) |
| `node scripts/browsertest.mjs` | De browsertest. Met formulieren: eerst `BETALEN=aan npx eleventy`, dan `BETALEN=aan node scripts/browsertest.mjs`. Eenmalig nodig: `npm install --no-save playwright@1.63.0 && npx playwright install chromium` (besluit 77) |
| `npm run test:tickets`, `test:giften`, `test:formulieren` | De achterkant; eerst `npm run db:start` en `npm run functies` (zie [ticketsysteem.md](ticketsysteem.md)) |

## Een nieuwe regel of pagina toevoegen

- De volledige homepage moet alle blokken hebben (`#bonisa`, `#programma`, `#byc` en meer); `controleer-site.mjs` controleert dat, omdat een fout in een sjabloon de pagina ongemerkt halverwege kan afkappen. Nieuw blok op de homepage: zet het in `site/_includes/blokken/homepage.njk` en in die lijst.
- Nieuwe pagina die er altijd moet zijn: zet hem in de lijst `verplicht` bovenaan `scripts/controleer-site.mjs`, en in `paginas` in `scripts/browsertest.mjs`.
- Nieuwe pagina met persoonsgegevens: voeg hem toe aan `altijdVerborgen` in `controleer-site.mjs` en geef hem `X-Robots-Tag: noindex` in `site/_headers.njk`.
- Nieuwe functie in de achterkant: schrijf er een test bij in `supabase/tests/`, in dezelfde pull request.

## GitHub-instellingen (eenmalig, door een beheerder van Stichting-Bonisa)

Deze instellingen staan niet in de repository. Ze kunnen alleen in GitHub zelf worden gezet.

### Organisatie Stichting-Bonisa (Settings)

1. **Authentication security:** zet *Require two-factor authentication* aan. Wie geen tweestapsverificatie heeft, wordt uit de organisatie gezet; controleer dus eerst de lijst met leden.
2. **Member privileges → Base permissions:** *Read*. Geef per repository alleen *Write* aan wie het nodig heeft.
3. **People:** minstens twee *Owners* (bijvoorbeeld Hugo en iemand van het bestuur of kantoor), zodat de stichting er altijd bij kan. Kantoor krijgt *Write* op de repositories (nodig voor Pages CMS).
4. **Code security:** *Dependabot alerts* en *Dependabot security updates* aan voor alle repositories. Ook *Secret scanning* en *Push protection* als je abonnement die heeft.

### Repository (Settings → Rules → Rulesets → New branch ruleset)

1. Naam: `main beschermen`. Enforcement status: **Active**. Target branches: **Include default branch**.
2. Vink aan:
   - **Restrict deletions**
   - **Block force pushes**
   - **Require a pull request before merging**, met *Require review from Code Owners* (zie `.github/CODEOWNERS`). Required approvals: 0 zolang Hugo de enige ontwikkelaar is (je kunt je eigen pull request niet goedkeuren); 1 zodra er een tweede is.
   - **Require status checks to pass**: voeg **Site** en **Achterkant** toe (ze verschijnen in de lijst nadat de controles één keer hebben gedraaid). Vink *Require branches to be up to date before merging* aan.
3. **Bypass list:** voeg alleen de app **Pages CMS** toe, met *Always allow* (besluit 76). Dan kan kantoor direct op `main` opslaan; de controles draaien daarna toch. Zet jezelf er niet op: ook beheerders werken via een pull request.
4. Opslaan. Controleer daarna in Pages CMS of opslaan nog werkt.

### Cloudflare

- **Notifications:** melding bij een mislukte bouw naar een algemeen adres (zie [onderhoud.md](onderhoud.md)).
