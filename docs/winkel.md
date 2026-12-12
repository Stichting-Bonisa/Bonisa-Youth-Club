# Webwinkel Kingfisher

De webwinkel van de Bonisa Youth Club staat op **/winkel/**. Zolang jongerenzang.nl een save the date is (besluit 82), staat hij alleen op de testsite; met "Volledige site op jongerenzang.nl" komt hij ook op jongerenzang.nl. Je koopt er de Kingfisher-shirts en -sokken en de notitieboekjes van Bonisa. Betalen gaat met iDEAL via Mollie; het geld komt op de rekening van de BYC (besluit 84). Ophalen in Lisse of laten opsturen kan allebei.

De winkel is gebouwd op dezelfde manier als het ticketsysteem en de giften (besluit 83): geen aparte webshopdienst, de gegevens staan in Supabase in Frankfurt.

## 1. Hoe een bestelling loopt

1. De klant kiest producten (en een maat) op `/winkel/` of op de pagina van een product. Het mandje bewaart de browser zelf (geen gegevens naar de server).
2. Op `/winkel/mandje/` vult de klant naam, e-mail, afhalen of verzenden (met adres) in en klikt op **Betalen**.
3. De functie `winkel-bestelling` haalt de producten en prijzen op uit `/winkel/producten.json` (wat kantoor in Pages CMS invult), rekent het bedrag en de verzendkosten zelf uit, slaat de bestelling op en start de betaling bij Mollie. Prijzen uit de browser worden genegeerd.
4. Na het betalen komt de klant op `/winkel/bedankt/`. Mollie meldt de betaling aan `winkel-webhook`; die vraagt de betaling altijd zelf na bij Mollie en controleert het bedrag.
5. Is er betaald, dan krijgt de klant een bevestiging per mail, en de BYC een mail met de bestelling (adres `WINKEL_MAIL_NAAR`). "Beantwoorden" in die mail gaat naar de klant.
6. Op `/beheer/`, blok **Webwinkel Kingfisher**, staan alle betaalde bestellingen. Verstuur of geef de bestelling mee en klik op **Afgehandeld**. Met **Exporteer (CSV)** gaat de lijst naar Excel.

Bestelnummers beginnen met W, bijvoorbeeld W-1001.

## 2. Voor kantoor: producten en prijzen aanpassen

In Pages CMS: **Webwinkel Kingfisher**.

- **Webwinkel staat open**: uit = de winkel is te zien, maar bestellen kan niet. Bestellen kan ook alleen als bij "Instellingen site" **Online betalen staat aan** aan staat (besluit 80).
- **Producten**: naam, prijs, korte regel, omschrijving, foto's en maten. Een maat of een heel product kan op **Uitverkocht**. Met **Toon in de winkel** uit verdwijnt een product.
- **Adres van de pagina** (slug): niet meer veranderen als het product al verkocht is.
- **Sticker op de grote foto**: een korte zin op een groene sticker bovenaan, bijvoorbeeld "Al meer dan 100 shirts verkocht!". Zet er alleen iets in wat klopt, en pas het aan als het aantal groeit. Leeg laten = geen sticker.
- **Toon "Wie zijn wij" onderaan de winkel**: hetzelfde blok als op de homepage (tekst bij "Wie zijn wij (BYC)").
- **Verzendkosten** en **Gratis verzenden vanaf** (0 = nooit gratis). Met **Verzenden mogelijk** uit kan alleen afhalen.

Een wijziging staat na een paar minuten online. De server gebruikt dan ook de nieuwe prijs (hij leest de lijst opnieuw, hooguit een minuut later).

Er wordt geen voorraad bijgehouden. Is iets op, zet het dan op Uitverkocht.

## 3. De onderdelen

| Onderdeel | Waar |
| --- | --- |
| Pagina's | `site/winkel/` (collectie, productpagina's, mandje, bedankt, `producten.json`) |
| Gegevens uit Pages CMS | `site/_data/winkel.json`, verwerkt in `site/_data/webwinkel.js` |
| Mandje en afrekenen in de browser | `site/assets/js/winkel.js` |
| Opmaak | `site/assets/css/site.css`, blok "Webwinkel Kingfisher" |
| Database | `supabase/migrations/20261212120000_winkel.sql`: tabellen `winkelbestellingen` en `winkelregels` |
| Functies | `winkel-bestelling`, `winkel-webhook`, `winkelinfo`; gedeelde code in `supabase/functions/_shared/winkel.ts`; beheer in `beheer` (`winkel_bestellingen`, `winkel_afhandelen`) |
| Tests | `supabase/tests/winkel.test.mjs` (`npm run test:winkel`) en de browsertest |

Statussen: `open` (wacht op betaling), `betaald`, `mislukt`, `verlopen`, `terugbetaald`. Op `/beheer/` staan alleen betaalde en terugbetaalde bestellingen.

## 4. Lokaal draaien en testen

1. `npm run db:start`, daarna `npm run functies` (eerst `supabase/functions/.env.example` kopiëren naar `.env.local`).
2. `npm run nep`: nagebootste Mollie en MailerSend. De productlijst komt dan ook van de nagebootste dienst.
3. Testversie met de winkel open: `BETALEN=aan WINKEL=aan npm start`. Op de testsite (`TESTSITE=aan`) is de winkel altijd open.
4. `npm run test:winkel`: alle tests (duurt een paar minuten, omdat de productlijst een minuut bewaard wordt).

## 5. Online zetten (eenmalig)

1. **Mollie** (kantoor, in het account van Stichting Bonisa):
   - Maak een extra **saldo** aan met de bankrekening van de BYC.
   - Maak een nieuw **websiteprofiel** "Webwinkel Kingfisher" voor de site waar de winkel staat, en koppel het aan dat saldo.
   - Zet iDEAL aan voor dat profiel en neem de API-sleutel (eerst `test_`, na goedkeuring `live_`).
2. **Supabase** (Hugo), onder Edge Functions → Secrets:
   - `MOLLIE_WINKEL_API_KEY`: de sleutel van het websiteprofiel van de winkel.
   - `WINKEL_SITE_URL`: bijvoorbeeld `https://jongerenzang.nl` (leeg = `SITE_URL`).
   - `WINKEL_MAIL_NAAR`: het mailadres van de BYC voor nieuwe bestellingen.
   - `WINKEL_MAIL_FROM` en `WINKEL_MAIL_FROM_NAAM`: afzender (domein moet in MailerSend geverifieerd zijn).
   - `WINKEL_AFHAALTEKST` (mag leeg): de tekst over afhalen in de mail aan de klant.
3. Functies en database online zetten: `supabase db push` en `supabase functions deploy winkel-bestelling winkel-webhook winkelinfo beheer`.
4. Testbestelling op de testsite, met de testsleutel. Daarna in Pages CMS **Webwinkel staat open** aanzetten.

## 6. Nog te beslissen

Zie `docs/open-vragen.md`: maten van de sokken, verzendkosten, algemene voorwaarden van de winkel en de bewaartermijn van adressen.
