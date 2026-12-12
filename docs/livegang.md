# Livegang van jongerenzang.nl

Stand 12 december 2026. De site gaat eerst online **zonder online betalen**: alle informatie, prijzen, voorwaarden en contactgegevens staan erop, maar er is nog geen bestel- of geefformulier. Bezoekers zien "binnenkort". Zodra Mollie live is, zet je één schakelaar om (besluit 80).

## De schakelaar "Online betalen staat aan"

In het bewerkscherm onder **Instellingen site**. Uit (nu):

- De ticketknoppen van de Jongerenzang gaan naar het ticketblok op de homepage, met de tekst "De ticketverkoop start binnenkort" (Tickets → "Tekst zolang de verkoop nog dicht is").
- `/tickets/` toont geen formulier, alleen die tekst en een knop naar Instagram.
- `/sterrenavond/` en de sponsorpagina's van de Ontmoetingsreis tonen de "Tekst zolang online betalen uit staat".

Aan: alles werkt weer zoals op de testsite, voor zover "Ticketverkoop is open" (Jongerenzang) en "Bestelformulier tonen" (Sterrenavond) ook aan staan.

De controles in GitHub testen de site in beide standen (docs/controles.md). Lokaal met formulieren werken: `BETALEN=aan npm start`.

## Wie doet wat

### 1. Hugo, nu (accounts, domein, Supabase)

1. De pull request "online zonder betalen" mergen. Cloudflare zet de site daarna op het workers.dev-adres.
2. **Domein:** jongerenzang.nl (en www) als *Custom domain* aan de Worker `bonisa-youth-club` koppelen (Cloudflare → Workers & Pages → bonisa-youth-club → Settings → Domains & Routes). Daarvoor moet het domein in Cloudflare staan: bij de huidige registrar de nameservers op die van Cloudflare zetten. **Neem eerst de bestaande DNS-records over, vooral MX** (mail), anders stopt de mail op het domein.
3. **Supabase** (zie ook beveiliging.md, "Controle vóór livegang"):
   - Secrets: `SITE_URL=https://jongerenzang.nl` en `SITE_ORIGINS=https://jongerenzang.nl,https://www.jongerenzang.nl` (het workers.dev-adres mag erbij zolang je dat nog gebruikt).
   - Authentication → URL Configuration: Site URL en Redirect URLs op jongerenzang.nl (`/welkom/`).
   - De overige punten 1–4 uit die controle.
4. **Verkoop dicht op `/beheer/`** voor de Jongerenzang en de Sterrenavond, zolang de Mollie-sleutel nog een `test_`-sleutel is. De formulieren staan niet op de site, maar zo kan ook niemand met de testsleutel gratis tickets bestellen.
5. Controleren of de ticketmail en de uitnodigingsmail echt aankomen (MailerSend: domein jongerenzang.nl geverifieerd; Supabase Auth: eigen SMTP), als dat bij de eindtest nog niet gebeurde.

"Zichtbaar in Google" staat al aan. Het adres in Google wordt jongerenzang.nl.

### 2. Kantoor (Mollie)

1. In het bestaande Mollie-account van Bonisa een **websiteprofiel voor jongerenzang.nl** aanmaken, met iDEAL (besluit 39). Mollie bekijkt daarvoor de site: die moet dan online staan (stap 1.2), met prijzen, voorwaarden en contactgegevens. Dat staat er.
2. Voor de giften van de Ontmoetingsreis: hetzelfde profiel gebruiken of een eigen profiel; overleg met Hugo.
3. De **live API-sleutels** (`live_...`) veilig aan Hugo geven, of zelf in Supabase zetten. Nooit per gewone mail of in de repository.

### 3. Hugo, na Mollie

1. In Supabase de sleutels vervangen: `MOLLIE_API_KEY=live_...` (tickets) en `MOLLIE_GIFTEN_API_KEY=live_...` (giften).
2. Eén echte bestelling van € 4,50 doen en terugbetalen in Mollie (ticketsysteem.md §5).
3. Op `/beheer/` de verkoop openen (en het aantal plaatsen goedzetten).
4. In het bewerkscherm **"Online betalen staat aan"** aanzetten. Na de bouw (een paar minuten) staan de formulieren op de site.

## Nog niet nodig voor de livegang, wel vóór de echte verkoop

Uit open-vragen.md, kort: privacyverklaring en voorwaarden laten nakijken, bewaartermijn van bestellingen, verwerkersovereenkomsten (Supabase, Mollie, MailerSend, MailerLite, Cloudflare), wie een datalek meldt, toestemming voor foto's van jongeren, startdatum en maximum aantal tickets.
