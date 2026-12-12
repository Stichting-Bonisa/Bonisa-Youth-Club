# Ontmoetingsreis: sponsorpagina's

Voor kantoor, het technisch aanspreekpunt en een opvolger. Laatst bijgewerkt: 5 december 2026.

De Ontmoetingsreis is de jongerenreis van Bonisa naar Azië, D.V. in de zomer van 2027. Elke deelnemer haalt minimaal € 5.000 aan sponsorgeld op, voor projecten van Bonisa en voor de reis. De deelnemers gebruiken deze pagina's om sponsors te vragen.

## Wat er staat

| Adres | Wat |
| --- | --- |
| `/ontmoetingsreis/` | Grote foto met titel en knoppen, uitleg over de reis, de stand van de hele groep, foto's van het werk van Bonisa en een zoekvak om een deelnemer op naam te vinden |
| `/ontmoetingsreis/<vaste naam>/` | De pagina van één deelnemer: foto, eigen tekst, teller tot € 5.000, geefformulier (iDEAL) en een knop om de pagina te delen |

Tijdelijk staan de pagina's op **jongerenzang.nl** (besluit 79), tot bonisa.nl online is. Ze worden altijd gebouwd, ook zonder `GIFTEN_PAGINAS=aan`, samen met `/geven/bedankt/` en `/geven/projecten.json`, die de giften nodig hebben. De rest van `/geven/` blijft uit. Ze staan niet in het menu en niet in Google. Lokaal bekijken: `npm start` en dan http://localhost:8080/ontmoetingsreis/.

Dezelfde pagina's staan ook in de repository van bonisa.nl. Wijzig ze tot de verhuizing hier, en neem de wijzigingen mee als bonisa.nl online gaat ([twee-sites.md](twee-sites.md)).

## Veiligheid: wat nooit op de pagina mag

De veiligheid van werkers en partners gaat voor (zie ook [beveiliging.md](beveiliging.md), "Bescherming van partners in Azië"). Daarom:

- **Nooit het land noemen.** Ook geen steden, bezienswaardigheden, taal, munt of andere dingen waaraan je het land herkent. Schrijf alleen "Azië". Dit geldt ook voor namen van foto's, de beschrijving van foto's, commitberichten en pull requests.
- **Geen precieze datums.** Schrijf "zomer 2027".
- **Geen namen of foto's van partners en werkers**, en geen foto's van de reis zonder toestemming van Bonisa.
- **Deelnemers alleen met voornaam.** Een foto is van de deelnemer zelf, gemaakt in Nederland.
- **Niet in zoekmachines.** De pagina's vragen zoekmachines altijd om ze over te slaan, ook als de rest van de site wel zichtbaar is. Deelnemers delen zelf de link.
- Controleer de persoonlijke tekst van elke deelnemer op deze punten voordat je hem plaatst.

## Voor kantoor

Alles staat in Pages CMS onder **Ontmoetingsreis (sponsorpagina)**.

- **Deelnemer toevoegen**: bij Deelnemers een nieuwe regel. Alleen de voornaam is verplicht; foto, één zin voor het overzicht en persoonlijke tekst kunnen later. Zonder foto staat er de eerste letter van de naam, zonder tekst "stelt zich hier binnenkort voor". Laat je de vaste naam leeg, dan wordt dat de voornaam in kleine letters (Zoë wordt `zoe`). De pagina staat er na een paar minuten.
- **Vaste naam niet meer wijzigen** zodra er giften binnenkomen: giften zijn eraan gekoppeld.
- **Giften via de bank en acties**: geld dat buiten de site om binnenkomt (overschrijving, opbrengst van een actie) vul je per deelnemer in als totaal. De teller telt dat op bij de giften via de site. Giften via de site niet nog eens invullen.
- **Deelnemer weghalen**: zet "Toon deze deelnemer en neem giften aan" uit. De pagina verdwijnt en er komen geen giften meer binnen.
- **Overzicht en export**: `/beheer/` → **Giften**. Elke deelnemer staat daar als project "Ontmoetingsreis: <voornaam>".
- Er staan nu drie deelnemers: Adrienne, Annemarie en Hugo. Hun persoonlijke tekst is nog een plaatshouder. Nieuwe deelnemers voeg je toe zoals hierboven; ze komen vanzelf in het zoekvak.
- **Grote foto bovenaan**: "Grote foto bovenaan", een liggende foto van minstens 1600 pixels breed. Leeg = groen vlak. Over de foto komt een donker verloop, zodat de witte tekst altijd leesbaar blijft.
- **Foto's van het werk van Bonisa**: een groen blok onder "Waarom deze reis", met bovenaan de titel en tekst naast elkaar en daaronder een strak raster van vier foto's (de eerste groot links, de andere drie rechts ernaast), zonder onderschriften. Liggende foto's werken het best. Zolang er geen foto's zijn, staan er vier lege vakken "Foto volgt". Voor deze foto's gelden de regels hierboven: geen herkenbare partners, geen plaatsnamen of borden, niets in de bestandsnaam, tenzij Bonisa een foto bewust heeft goedgekeurd. In de map met foto's staan er meer (zoals `reis-accordeon.jpg` en `reis-dozen-bijbels.jpg`) om mee te wisselen.

## Hoe het werkt (techniek)

Er is niets nieuws gebouwd aan de achterkant: de sponsorpagina's gebruiken het geefsysteem uit [giften.md](giften.md).

- Inhoud: `site/_data/ontmoetingsreis.json`. Sjablonen: `site/ontmoetingsreis/`. Opmaak: onderaan `site/assets/css/site.css`.
- `site/_data/giften.js` maakt van elke open deelnemer een geefproject met de vaste naam `reis-<vaste naam>` en de naam "Ontmoetingsreis: <voornaam>". Die projecten staan ook in `/geven/projecten.json`, zodat `create-gift` ze accepteert. Ze staan niet in het overzicht op `/geven/`.
- Het geefformulier stuurt naar `create-gift`, altijd als eenmalige gift. Daarna loopt alles zoals bij elke gift: Mollie, nacontrole, bedankmail, `/geven/bedankt/`.
- Het zoekvak (`reis-zoeken.js`) filtert de kaarten op voornaam, zonder hoofdletters, streepjes of accenten. Zonder JavaScript staat er geen zoekvak en zie je alle deelnemers.
- De tellers komen uit `giftinfo` (`geven.js`). De teller van de groep telt de deelnemers bij elkaar op.
- Persoonsgegevens van gevers staan alleen in Supabase (Frankfurt). Namen van gevers komen niet op de site.
- `GIFTEN_SITE_URL` in Supabase moet zolang naar jongerenzang.nl wijzen: daar haalt `create-gift` de lijst `/geven/projecten.json` op, en daar komt de gever na het betalen terug op `/geven/bedankt/`.
- Gaat er bij het betalen iets mis zonder JavaScript, dan komt de gever op `/geven/` uit met de foutmelding. Op jongerenzang.nl bestaat die pagina niet; de gever ziet dan de 404-pagina. Met JavaScript (bijna altijd) staat de melding gewoon op de pagina van de deelnemer.
