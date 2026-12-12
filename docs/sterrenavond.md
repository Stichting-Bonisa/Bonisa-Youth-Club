# Sterrenavond

Voor kantoor en het technisch aanspreekpunt. Laatst bijgewerkt: 5 december 2026.

De Sterrenavond is een avond van Stichting Bonisa met een boswachter en een sterrenkundige op de Veluwe: D.V. vrijdag 12 februari 2027, vanaf 19.00 uur in Ermelo. Het precieze adres (Veenweg 185) staat niet op de pagina, alleen in de ticketmail (locatie in /beheer/). € 15 per persoon. De opbrengst gaat naar Bonisa-project 63 (opvanghuis voor minderjarige vluchtelingen); dat staat in het bewerkscherm onder Sterrenavond → Opbrengst en → Waar de opbrengst naartoe gaat.

De pagina staat voorlopig op deze site: **jongerenzang.nl/sterrenavond/**. bonisa.nl komt later (besluit 78).

## Wat waar staat

| Wat | Waar |
| --- | --- |
| Alle teksten, programma, foto, "goed om te weten" | Bewerkscherm → **Sterrenavond** (`site/_data/sterrenavond.json`) |
| Echte prijs, aantal tickets, verkoop open of dicht | `/beheer/` → evenement **Sterrenavond op de Veluwe** |
| Bestellingen, export, ticketmail opnieuw | `/beheer/`, zoals bij de Jongerenzang ([beheer-tickets.md](beheer-tickets.md)) |
| Scannen bij aankomst | `jongerenzang.nl/scan/?evenement=sterrenavond-2027` |
| Opmaak (donker, bosgroen, sterren) | `site/assets/css/site.css`, onderdeel "Sterrenavond" |
| Pagina's | `site/sterrenavond/index.njk` (de pagina) en `bedankt.njk` (na het betalen) |

De prijs in het bewerkscherm is alleen om te tonen. Wat mensen betalen staat op `/beheer/`; houd ze gelijk.

## Online zetten (eenmalig)

1. Achterkant bijwerken: `npx supabase@3.0.0 db push --remote` en `npx supabase@3.0.0 functions deploy` (nieuwe migratie `…_evenementen_per_site.sql`).
2. Op `/beheer/`: **+ Nieuw evenement**. Naam "Sterrenavond op de Veluwe", vaste naam `sterrenavond-2027` (gelijk aan "Vaste naam van het evenement" in het bewerkscherm), begint op 12-02-2027 19:00, locatie "Veenweg 185, Ermelo", prijs 15,00, aantal tickets, **Verkocht op** jongerenzang.nl, adres `/sterrenavond/`.
3. De verkoop openen met de knop in het groene blok.
4. Eén keer zelf bestellen (Mollie-testmodus) en de ticketmail en het scannen proberen.

## Let op

- De ticketmail komt van dezelfde afzender als die van de Jongerenzang (`MAIL_FROM_NAAM`, nu "Katwijkse Jongerenzang"). Kies eventueel een algemenere naam, zoals "Bonisa Youth Club".
- De knop "Geef ook een pakket" verschijnt pas als bij **Waar de opbrengst naartoe gaat** een link staat, bijvoorbeeld naar de projectpagina op bonisa.nl.
- Geen herkenbare partners in Azië op foto's.
