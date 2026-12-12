# Ontwerp

Hier staan de huisstijl en het ontwerp, **alleen als referentie**. Deze bestanden zijn niet de website zelf: de echte site wordt gebouwd in `site/` met Eleventy.

## bonisa-huisstijl/

De huisstijl van Bonisa (5 november 2026): de gids als PDF, de logo's als `.svg` en een uitleg hoe de site hem toepast. **De huisstijl gaat voor**: kleuren, lettertypen en vormen op de site komen hieruit. Zie [bonisa-huisstijl/README.md](bonisa-huisstijl/README.md).

## jongerenzang-2027/

Gemaakt in Claude (ontwerpcanvas), geëxporteerd op 4 november 2026.

| Bestand | Wat |
| --- | --- |
| `website.html` | De hele jongerenzang-pagina, van boven naar beneden |
| `ticketformulier.html` | Het bestelformulier met teller en bevestiging |
| `instagram-post.html` | Post/poster, 1080 × 1350 px |
| `assets/` | Alle foto's, logo's en de drie juridische PDF's, met leesbare namen |

**Let op bij het lezen:** de HTML gebruikt het formaat van het ontwerpcanvas. `<x-dc>`, `<helmet>`, `<sc-if>`, `{{groenDonker}}` en het script onderaan zijn geen gewone HTML. Ze openen niet goed in een browser. Lees ze als specificatie: de inline `style`-attributen geven de exacte maten, kleuren en lettertypen.

## Ontwerpregels (vervangen)

**Vervangen door de huisstijl van Bonisa** (besluit 57). Hieronder de oorspronkelijke regels van het ontwerp, ter referentie. De opbouw van de pagina klopt nog wel.

| | Waarde |
| --- | --- |
| BYC-groen | `#4C8C40` (uit het BYC-logo) |
| BYC-oranje | `#F28C1E` (voorlopig, nog bevestigen) |
| Donkergroen (knoppen, tekst op licht) | groen 24% naar zwart ≈ `rgb(58,106,49)` |
| Lichtgroen vlak | groen 80% naar wit ≈ `rgb(219,232,217)` |
| Lichtoranje vlak | oranje 80% naar wit ≈ `rgb(252,232,210)` |
| Tekst | `#1C1F1A`, gedempt `#3D4639` |
| Achtergrond pagina | `#F3F8EF` |
| Koppen | Bricolage Grotesque, 700–800 |
| Tekst | DM Sans, 18 px, regelhoogte 1,6 |
| Afronding | knoppen volledig rond; kaarten 20–28 px |
| Knoppen | min. 44 px hoog (aanraakdoel) |

De tinten worden in het ontwerp berekend uit groen en oranje (functie `mix` in het script). Neem ze over als CSS-variabelen.

## Gescheurde randen

Tussen de secties van elke pagina zit een gescheurde rand, net als in de webwinkel (december 2026, op verzoek van Hugo). Elke sectie schuift 12 px over de vorige; drie varianten van de rand wisselen elkaar af. De regels staan onderaan `site/assets/css/site.css` (blok "Gescheurde rand tussen secties"). Een nieuwe sectie in een pagina krijgt de rand vanzelf, als hij direct in `<main>` staat. De Sterrenavond (`paginaKlasse: nacht`) doet niet mee: die houdt haar eigen donkere kleuren.

## Opbouw van de pagina (website.html)

1. Vaste menubalk met "Bestel je ticket"
2. Hero: titel, thema, datum, knoppen, foto 2025
3. Groene banner met Romeinen 14:17 (Statenvertaling)
4. Drie kaarten: Recht, Vrede, Blijdschap
5. Terugblik: fotomozaïek met citaat van een bezoeker
6. Stichting Bonisa: "Zingen in Katwijk, helpen in Azië" + collecteprojecten
7. Over de avond
8. Programma
9. Hosts & musici (één host nog geheim)
10. Tickets (€ 4,50) en locatie
11. Kingfisher-kleding (4 shirts)
12. Notitieboekjes van Bonisa (rij die opzij scrolt; staat niet in het ontwerp)
13. Wie zijn wij (Bonisa Youth Club)
14. Oranje balk "Ben jij erbij op vrijdag 21 mei?"
15. Footer met Bonisa-contactgegevens en juridische PDF's
16. Zwevende ronde knop "Bestel je ticket" rechtsonder

Teksten tussen `[haken]` zijn nog in te vullen (zie `docs/open-vragen.md`).
