# Livegang van jongerenzang.nl

Stand 12 december 2026. De site gaat eerst online **zonder online betalen**: alle informatie, prijzen, voorwaarden en contactgegevens staan erop, maar er is nog geen bestel- of geefformulier. Bezoekers zien "binnenkort". Zodra Mollie live is, zet je één schakelaar om (besluit 80). Het workers.dev-adres blijft de testsite, mét formulieren.

## Save the date (besluit 83)

Zolang **"Volledige site op jongerenzang.nl"** (bewerkscherm, Instellingen site) uit staat, toont jongerenzang.nl alleen een save the date: titel, thema, datum, tijd, kerk, de tekst "Tekst op de save the date" en een knop naar Instagram. Geen menu, geen musici, geen tickets. De bestelpagina, de Sterrenavond en de Ontmoetingsreis worden op jongerenzang.nl niet gebouwd. Wel blijven `/beheer/`, `/scan/`, `/welkom/`, `/tickets/mijn/` en de bedankpagina's werken.

De testsite op workers.dev toont altijd de hele site. Aanzetten op jongerenzang.nl: de schakelaar aan, opslaan, een paar minuten wachten.

## De schakelaar "Online betalen staat aan"

In het bewerkscherm onder **Instellingen site**. Uit (nu):

- De ticketknoppen van de Jongerenzang gaan naar het ticketblok op de homepage, met de tekst "De ticketverkoop start binnenkort" (Tickets → "Tekst zolang de verkoop nog dicht is").
- `/tickets/` toont geen formulier, alleen die tekst en een knop naar Instagram.
- `/sterrenavond/` en de sponsorpagina's van de Ontmoetingsreis tonen de "Tekst zolang online betalen uit staat".
- De webwinkel (`/winkel/`) is te zien, maar zonder knoppen "In mandje" en zonder afrekenen. Bestellen kan pas als ook **Webwinkel staat open** aan staat (docs/winkel.md).

Aan: alles werkt weer zoals op de testsite, voor zover "Ticketverkoop is open" (Jongerenzang) en "Bestelformulier tonen" (Sterrenavond) ook aan staan.

De controles in GitHub testen de site in beide standen (docs/controles.md). Lokaal met formulieren werken: `BETALEN=aan npm start`. De testsite op workers.dev wordt gebouwd met `TESTSITE=aan`: alle formulieren, en nooit in Google (`site/_data/testsite.js`).

## Wie doet wat

### 1. Hugo, nu (accounts, domein, Supabase)

Er komen twee sites uit dezelfde repository (besluit 80):

| | Testsite | Live site |
| --- | --- | --- |
| Adres | bonisa-youth-club.hugoreijersen.workers.dev | jongerenzang.nl |
| Worker in Cloudflare | `bonisa-youth-club` (bestaat al) | `bonisa-youth-club-live` (nieuw) |
| Bouwvariabele `TESTSITE` | `aan` | niet zetten |
| Formulieren | altijd (Mollie-testsleutel) | pas als "Online betalen staat aan" aan staat |
| Google | nooit (`noindex`) | ja |

1. De pull request "online zonder betalen" mergen.
2. **Testsite:** bij de Worker `bonisa-youth-club` onder Settings → Build → Build variables and secrets de variabele `TESTSITE` = `aan` toevoegen (tabblad Production) en opnieuw bouwen. Daarna toont de testsite weer alle formulieren, zoals nu.
3. **Live Worker aanmaken:** Workers & Pages → Create → *Import a repository* → `Stichting-Bonisa/Bonisa-Youth-Club`.
   - Naam: `bonisa-youth-club-live` (precies zo; Cloudflare eist dat de naam begint met `bonisa-youth-club`).
   - Build command: leeg laten (staat in `wrangler.jsonc`). Deploy command: `npx wrangler deploy --env live`.
   - Build variables: `FUNCTIES_URL` en `SUPABASE_PUBLIEKE_SLEUTEL`, dezelfde waarden als bij de testsite. **Geen** `TESTSITE`.
   - Onder Settings → Build → Branch control: builds voor andere branches (pull requests) **uit**; die maakt de testsite al.
4. **Domein:** jongerenzang.nl en www.jongerenzang.nl als *Custom domain* aan `bonisa-youth-club-live` koppelen (Settings → Domains & Routes). Daarvoor moet het domein in Cloudflare staan: bij de huidige partij de nameservers op die van Cloudflare zetten. **Neem eerst alle bestaande DNS-records over, vooral MX, SPF en DKIM** (mail), anders stopt de mail op het domein.
5. **Supabase** (zie ook beveiliging.md, "Controle vóór livegang"):
   - Secret `SITE_ORIGINS=https://jongerenzang.nl,https://www.jongerenzang.nl,https://bonisa-youth-club.hugoreijersen.workers.dev`, zodat inloggen op `/beheer/` en `/scan/` op beide adressen werkt.
   - Authentication → URL Configuration → Redirect URLs: `/welkom/` op alle drie de adressen.
   - `SITE_URL` (terug na Mollie, links in de ticketmail) mag op de testsite blijven tot Mollie live is; zet hem dan op `https://jongerenzang.nl`, net als de Site URL bij Authentication.
   - De overige punten 1–4 uit die controle.
6. Controleren of de ticketmail en de uitnodigingsmail echt aankomen (MailerSend: domein jongerenzang.nl geverifieerd; Supabase Auth: eigen SMTP), als dat bij de eindtest nog niet gebeurde.

"Zichtbaar in Google" staat aan. Alleen de live site komt in Google; de testsite weert zoekmachines altijd.

**Let op:** beide sites gebruiken dezelfde database en dezelfde Mollie-sleutel. Staat straks de `live_`-sleutel in Supabase, dan betaalt een bestelling op de testsite ook echt, en staat hij tussen de echte bestellingen. Test daarna dus op de testsite alleen met een echte bestelling die je terugbetaalt.

### 2. Kantoor (Mollie)

1. In het bestaande Mollie-account van Bonisa een **websiteprofiel voor jongerenzang.nl** aanmaken, met iDEAL (besluit 39). Mollie bekijkt daarvoor de site: die moet dan online staan op jongerenzang.nl (stap 1.4), met prijzen, voorwaarden en contactgegevens. Dat staat er.
2. Voor de giften van de Ontmoetingsreis: hetzelfde profiel gebruiken of een eigen profiel; overleg met Hugo.
3. Voor de webwinkel: een extra **saldo** met de bankrekening van de BYC en een eigen **websiteprofiel** dat daaraan gekoppeld is (besluit 84, docs/winkel.md §5).
4. De **live API-sleutels** (`live_...`) veilig aan Hugo geven, of zelf in Supabase zetten. Nooit per gewone mail of in de repository.

### 3. Hugo, na Mollie

1. In Supabase de sleutels vervangen: `MOLLIE_API_KEY=live_...` (tickets), `MOLLIE_GIFTEN_API_KEY=live_...` (giften) en `MOLLIE_WINKEL_API_KEY=live_...` (webwinkel).
2. Eén echte bestelling van € 4,50 doen en terugbetalen in Mollie (ticketsysteem.md §5).
3. `SITE_URL` en de Site URL bij Authentication op `https://jongerenzang.nl` zetten (stap 1.5).
4. Op `/beheer/` het aantal plaatsen goedzetten en de verkoop open laten of op de startdatum zetten.
5. In het bewerkscherm **"Online betalen staat aan"** aanzetten. Na de bouw (een paar minuten) staan de formulieren op de site.

## Nog niet nodig voor de livegang, wel vóór de echte verkoop

Uit open-vragen.md, kort: privacyverklaring en voorwaarden laten nakijken, bewaartermijn van bestellingen, verwerkersovereenkomsten (Supabase, Mollie, MailerSend, MailerLite, Cloudflare), wie een datalek meldt, toestemming voor foto's van jongeren, startdatum en maximum aantal tickets.
