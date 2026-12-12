# Ticketsysteem

Voor het technisch aanspreekpunt en een opvolger. Laatst bijgewerkt: 12 december 2026.

Fase 2 (bestellen en betalen) en fase 3 (ticketmail, ticketpagina, scannen, beheer, nieuwsbrief) zijn gebouwd en lokaal getest. Handleiding voor kantoor: [beheer-tickets.md](beheer-tickets.md).

## 1. Hoe een bestelling loopt

```
Bezoeker op /tickets/
   │  formulier (naam, e-mail, woonplaats, aantal, akkoord, nieuwsbrief)
   v
create-order  (Supabase-functie, Frankfurt)
   │  1. controleert de velden en het spamveld
   │  2. maak_bestelling() in de database: verkoop open? genoeg plaatsen? bedrag berekenen
   │  3. maakt een betaling aan bij Mollie
   v
Mollie (iDEAL)  ── betaald / mislukt / verlopen ──>  mollie-webhook
   │                                                  │ vraagt de betaling zélf op bij Mollie
   │                                                  │ verwerk_betaling(): status + tickets
   v                                                  v
/tickets/bedankt/?bestelling=…  ── ticketinfo ──>  status uit de database

Na "betaald" (in dezelfde stap, via _shared/betaling.ts):
   ├─ ticketmail via MailerSend: één QR-code per ticket + link naar /tickets/mijn/#<geheim>
   └─ nieuwsbrief: alleen met het aparte vinkje, naar MailerLite

Bij de deur: /scan/ (inloggen) ── scan ──> scan_ticket(): elk ticket maar één keer
Kantoor:     /beheer/ (inloggen) ── beheer ──> cijfers, bestellingen, export, evenement, accounts
```

Lukt de ticketmail niet (MailerSend onbereikbaar), dan antwoordt de webhook met een fout en probeert Mollie het later opnieuw; de mail gaat dan alsnog. Een betaalde bestelling krijgt nooit twee keer automatisch een mail: een korte "claim" in de database voorkomt dat de webhook en de bedankpagina tegelijk mailen.

Afspraken uit `beveiliging.md` en hoe ze hier geregeld zijn:

| Afspraak | Zo geregeld |
| --- | --- |
| Bedragen op de server berekenen | `maak_bestelling()` rekent `aantal × prijs_cent` uit de tabel `events`. Wat het formulier meestuurt over prijzen wordt genegeerd (getest) |
| Mollie-meldingen nacontroleren | Mollie stuurt alleen een betaal-id. `mollie-webhook` vraagt de betaling zelf op met onze sleutel en vergelijkt ook het bedrag |
| Bezoekers kunnen niets lezen | Row Level Security op elke tabel, zonder regels voor bezoekers; ook de SQL-functies zijn alleen voor de functies (getest) |
| QR-codes niet te raden | Elke ticketcode is 128 willekeurige bits (32 tekens). De QR-code bevat alleen die code |
| Een ticket maar één keer binnen | `scan_ticket()` zet "gescand" in één databasestap; twee scanners tegelijk laten maar één persoon binnen (getest) |
| Ticketpagina alleen voor de koper | De link bevat een aparte geheime sleutel (`orders.toegang`, 128 bits) achter het `#`-teken; die gaat niet naar de server van de site. De pagina toont alleen de voornaam |
| Scannen en beheer alleen met login | Supabase Auth met wachtwoord; rol `scanner` of `kantoor` in de tabel `beheerders`. Zelf een account aanmaken kan niet (`enable_signup = false`); kantoor maakt accounts aan op de beheerpagina, of nodigt iemand uit via het Supabase-dashboard (die kiest zelf een wachtwoord op `/welkom/`) en geeft het account daarna een rol op de beheerpagina |
| Spam en misbruik | Verborgen spamveld; maximaal 5 bestellingen per e-mailadres per uur |
| Persoonsgegevens alleen in de EU | Functies en database bij Supabase in Frankfurt; de site vraagt `x-region: eu-central-1`, de webhook `forceFunctionRegion=eu-central-1` |
| Logboeken zonder persoonsgegevens | De functies loggen alleen id's en foutcodes |

## 2. Nooit te veel tickets

Bij elke bestelling wordt de rij van het evenement in de database even "op slot" gezet (`for update`). Twee mensen die tegelijk de laatste plaats kopen, worden zo na elkaar afgehandeld; de tweede krijgt "niet genoeg plaatsen". Getest met 8 gelijktijdige bestellingen voor 3 plaatsen.

Een bestelling die nog niet betaald is, houdt de plaatsen 30 minuten vast (de tijd om bij Mollie te betalen). Daarna komen ze vanzelf weer vrij. Lukt het aanmaken van de betaling bij Mollie niet, dan komen ze direct vrij.

## 3. De onderdelen

| Waar | Wat |
| --- | --- |
| `supabase/migrations/…_tickets.sql` | Tabellen `events`, `orders`, `tickets`, `beheerders`, de toegangsregels en de SQL-functies |
| `supabase/seed.sql` | Testevenement, alleen voor lokaal gebruik |
| `supabase/functions/create-order` | Bestelling opslaan en betaling starten. Werkt met en zonder JavaScript |
| `supabase/functions/mollie-webhook` | Betaalstatus verwerken |
| `supabase/functions/ticketinfo` | Openbare info: prijs en status van de verkoop, en de status van één bestelling voor de bedankpagina. Vraagt bij een open bestelling zelf bij Mollie na, voor als de webhook laat is |
| `supabase/functions/mijn-tickets` | Ticketpagina: tickets met QR-code bij de geheime sleutel |
| `supabase/functions/scan` | Scanpagina: controleert een ticket (alleen met login) |
| `supabase/functions/beheer` | Beheerpagina: cijfers, bestellingen, export, ticketmail opnieuw, evenement instellen, teksten van de ticketmail, herinnering met tickets, accounts en hun rol (alleen rol `kantoor`) |
| `supabase/functions/_shared/ticketmail.ts`, `mail.ts`, `nieuwsbrief.ts` | Ticketmail en herinnering (MailerSend), met de standaardteksten, en nieuwsbrief (MailerLite) |
| `supabase/functions/_shared/maillogos.ts` | Logo's van de BYC en Bonisa in de ticketmail (PNG als base64). Gemaakt met `node scripts/maillogos.mjs` uit `site/assets/img/`; opnieuw draaien als een logo verandert |
| `supabase/functions/_shared/vendor/qrcode.mjs` | QR-codes maken (qrcode-generator 2.0.4, MIT), als GIF |
| `site/assets/js/vendor/jsQR.js` | QR-codes lezen met de camera (jsQR 1.4.0, Apache-2.0) |
| `site/tickets/mijn.njk`, `site/scan.njk`, `site/beheer.njk` | Ticketpagina, scanpagina, beheerpagina |
| `site/assets/js/inloggen.js` | Inloggen voor scan- en beheerpagina (sessie alleen in het geopende tabblad) |
| `supabase/functions/_shared` | Gedeelde code; geen externe pakketten |
| `supabase/config.toml` | Instellingen; de drie functies hebben geen Supabase-login nodig (ze controleren alles zelf) |
| `site/tickets/` | Bestelpagina en bedankpagina |
| `site/assets/js/bestellen.js`, `bedankt.js` | Teller, totaal, versturen, status tonen |
| `site/_data/ticketsysteem.js` | Adres van de functies (instelling `FUNCTIES_URL`) |
| `site/_headers.njk` | Beveiligingsregels; staat het ticketsysteem en Mollie toe |
| `supabase/tests/` | Automatische tests, en `nep-diensten.mjs`: een nagebootste Mollie, MailerSend en MailerLite |

### Statussen van een bestelling

| Status | Betekenis |
| --- | --- |
| `open` | Wacht op betaling |
| `betaald` | Betaald; de tickets zijn aangemaakt |
| `mislukt` | Geannuleerd of mislukt bij Mollie |
| `verlopen` | Niet op tijd betaald |
| `terugbetaald` | Volledig terugbetaald (via het Mollie-dashboard); tickets zijn niet meer geldig |

Een betaalde bestelling gaat nooit meer terug naar mislukt of verlopen.

## 4. Lokaal draaien en testen

Nodig: Docker Desktop (voor de lokale Supabase) en Node.

```
npm run db:start          # lokale Supabase met de tabellen en het testevenement
cp supabase/functions/.env.example supabase/functions/.env.local
npm run functies          # de functies (laat dit venster open)
npm run test:tickets      # in een tweede venster: alle tests
```

De tests starten zelf de nagebootste diensten. Draait `npm run nep` nog, stop die dan eerst (Ctrl+C).

De tests gebruiken nagebootste diensten (`supabase/tests/nep-diensten.mjs`) en beginnen elke keer met een lege bestellijst voor het testevenement. Ze controleren onder andere: het bedrag komt uit de database, de webhook vertrouwt de melding niet, dubbele meldingen maken geen dubbele tickets of mails, uitverkocht en gelijktijdig bestellen, verkoop dicht, Mollie of MailerSend onbereikbaar, het maximum per e-mailadres, de ticketpagina, scannen (ook twee scanners tegelijk), de rechten op de beheerpagina, en dat bezoekers niets kunnen lezen. Stand op 4 november 2026: 22 geslaagd, 1 overgeslagen (CORS kan alleen online getest worden, omdat de lokale Supabase daar altijd `*` geeft).

Wil je alles zelf doorklikken, zet dan naast `npm run functies` nog twee vensters aan:

```
npm start      # de site
npm run nep    # nagebootste Mollie, MailerSend en MailerLite
```

1. Ga naar http://localhost:8080/tickets/ en bestel. Je komt op de betaalpagina van de nagebootste Mollie. Kies Betaald, Mislukt, Geannuleerd of Verlopen; je gaat terug naar de bedankpagina. (Lokaal kan Mollie de webhook niet bereiken; de bedankpagina vraagt de status daarom zelf na via `ticketinfo`, net als online wanneer de webhook laat is.)
2. De ticketmail zie je op http://localhost:54399/mails. De knop in de mail opent je ticketpagina.
3. Een account voor de beheerpagina maak je lokaal één keer in Supabase Studio: **Authentication → Add user** (vink "Auto Confirm" aan), en daarna in de **SQL Editor**:
   ```sql
   insert into public.beheerders (user_id, rol)
   select id, 'kantoor' from auth.users where email = 'jij@voorbeeld.nl';
   ```
   Daarna kun je inloggen op http://localhost:8080/beheer/ en daar verdere accounts (ook scanners) aanmaken.
4. Scannen: http://localhost:8080/scan/. De camera werkt op `localhost` en online (https); op een telefoon in je eigen netwerk niet, omdat dat geen https is. Lokaal kun je de code ook met de hand invoeren.

Na het wijzigen van `supabase/config.toml` (bijvoorbeeld na het binnenhalen van deze versie): `npm run db:stop` en `npm run db:start`. Nieuwe migraties zonder je testgegevens te wissen: `npx supabase@3.0.0 migration up`.

Wat er in de lokale database staat, zie je in Supabase Studio op http://localhost:54323 (Table Editor). Het adres http://127.0.0.1:54321 is geen pagina maar het adres waarmee de site en de functies met de database praten.

Testen met de echte Mollie-testomgeving: haal in `.env.local` de regel `MOLLIE_API_URL` weg en zet je `test_`-sleutel bij `MOLLIE_API_KEY`.

## 5. Online zetten (eenmalig)

1. **Supabase-project** in regio Frankfurt (`eu-central-1`). Tijdens de bouw in je eigen organisatie (besluit 22).
2. Koppelen en de database opzetten, vanuit de map Website:
   ```
   npx supabase@3.0.0 login
   npx supabase@3.0.0 link --project-ref <project-ref>
   npx supabase@3.0.0 db push --remote
   ```
   Let op `--remote`: zonder die vlag zet `db push` de tabellen in je lokale testdatabase, niet online. Controleren kan met `npx supabase@3.0.0 migration list --remote`. De commando's `secrets set` en `functions deploy` hieronder werken altijd op het online project.
3. **Geheimen** instellen (nooit in een bestand in de repository):
   ```
   npx supabase@3.0.0 secrets set MOLLIE_API_KEY=test_... SITE_URL=https://<testsite> SITE_ORIGINS=https://<testsite> PUBLIC_FUNCTIONS_URL=https://<project-ref>.supabase.co/functions/v1
   npx supabase@3.0.0 secrets set MAIL_API_KEY=<MailerSend-token> MAIL_FROM=tickets@jongerenzang.nl MAIL_FROM_NAAM="Katwijkse Jongerenzang" MAIL_REPLY_TO=<adres van de BYC>
   npx supabase@3.0.0 secrets set MAILERLITE_API_KEY=<MailerLite-token> MAILERLITE_GROEP=<id van de groep>
   ```
   MailerSend verstuurt alleen vanaf een domein dat je daar hebt geverifieerd (een paar DNS-records bij jongerenzang.nl). Zonder `MAILERLITE_API_KEY` staat de nieuwsbrief-aanmelding uit. Het vinkje blijft wel bewaard (kolom `nieuwsbrief` in de export), zodat je die adressen later zelf in MailerLite kunt zetten.
4. **Functies** online zetten: `npx supabase@3.0.0 functions deploy`
5. **Inloggen beveiligen** in het Supabase-dashboard, onder Authentication: "Allow new users to sign up" **uit**, en bij URL Configuration de Site URL op het adres van de site. Zet onder **Redirect URLs** ook `https://<adres van de site>/welkom/`. Links voor een uitnodiging of een nieuw wachtwoord komen op `/welkom/` uit; komen ze op de homepage uit (de Site URL), dan stuurt `naar-welkom.js` ze door naar `/welkom/`. De uitnodigingsmail verstuurt Supabase Auth zelf. De ingebouwde mailserver van Supabase is alleen om te testen: hij stuurt maar een paar mails per uur en alleen naar adressen van het Supabase-team. Stel daarom vóór echt gebruik onder **Authentication → Emails → SMTP Settings** eigen SMTP in, bijvoorbeeld van MailerSend (die al de ticketmail verstuurt; SMTP-gegevens staan in MailerSend onder Domains → SMTP). Onderwerp en tekst van de mail pas je aan onder **Authentication → Emails → Invite user**.
6. **Eerste kantooraccount**: Authentication → Add user (met "Auto Confirm"), daarna in de SQL Editor:
   ```sql
   insert into public.beheerders (user_id, rol)
   select id, 'kantoor' from auth.users where email = '<e-mailadres>';
   ```
   Alle volgende accounts maakt kantoor zelf aan op `/beheer/`.
7. **Evenement** aanmaken op `/beheer/` → **+ Nieuw evenement** (naam, vaste naam `jongerenzang-2027`, datum, prijs, aantal tickets). Daarna de verkoop openen met de knop in het groene blok.
8. **Cloudflare**: zet onder Settings → Build → **Build variables and secrets** de variabelen `FUNCTIES_URL` (`https://<project-ref>.supabase.co/functions/v1`) en `SUPABASE_PUBLIEKE_SLEUTEL` (de "publishable key" uit Project Settings → API Keys; die is openbaar bedoeld) en bouw opnieuw. Die kaart heeft twee tabbladen, **Production** (de site op `main`) en **Previews Base** (testversies per pull request): zet de variabelen in allebei. "Retry" van een oude bouw gebruikt soms nog de oude instellingen; start bij twijfel een nieuwe bouw.
9. Op de site: in het bewerkscherm "Ticketverkoop is open" aanzetten, met als link `/tickets/`, en onder Instellingen site "Online betalen staat aan" (besluit 80, [livegang.md](livegang.md)).

### Eindtest op de testsite

Stand op 25 november 2026: de functies staan online, de verkoop is open op `/beheer/`, "Ticketverkoop is open" staat aan, en alle ticketknoppen (ook "Tickets" in het menu en de ronde knop) gaan naar `/tickets/`. Een bestelling maakt een betaling aan bij de echte Mollie. Loop deze stappen één keer helemaal door:

1. Homepage: elke ticketknop opent `/tickets/`.
2. `/tickets/`: bestel 2 tickets met je eigen e-mailadres, met en zonder het nieuwsbriefvakje.
3. Mollie-testpagina: kies **Paid**. Je komt terug op de bedankpagina, die "betaald" toont. Probeer ook een keer **Failed**, **Canceled** en **Expired**.
4. Ticketmail: komt binnen met één QR-code per ticket; de knop opent `/tickets/mijn/`.
5. `/scan/`: log in, scan een QR-code (eerste keer groen, tweede keer "al gescand").
6. `/beheer/`: de bestelling staat erin, export werkt, "ticketmail opnieuw" werkt.
7. Nieuwsbrief: met het vakje aan staat je adres in de MailerLite-groep.
8. Opruimen: bestellingen van de test op `/beheer/` laten staan of terugbetalen in het Mollie-testdashboard; zet vóór de echte verkoop het aantal vrije plaatsen goed.

Live gaan met echte betalingen: alleen de `MOLLIE_API_KEY` vervangen door de `live_`-sleutel van het Mollie-account van de stichting. Eerst een paar echte bestellingen van € 4,50 doen en terugbetalen (fase 4).

**Let op:** de prijs op de site (bewerkscherm) is alleen om te tonen. Het bedrag dat mensen betalen staat in `events.prijs_cent` (op `/beheer/` bij Gegevens van dit evenement). De bestelpagina haalt de echte prijs op en toont die, maar houd ze gelijk.

## 6. Teksten van de ticketmail en de herinnering (besluit 81)

**Teksten.** Kantoor past per evenement de teksten van de ticketmail aan op `/beheer/` (handleiding: [beheer-tickets.md](beheer-tickets.md)). Aanpasbaar zijn de kop en de inhoud (`kop`, `inhoud`), in `events.mailteksten` voor de ticketmail en `events.herinnering` voor de herinnering, als JSON. Onderwerp, knoptekst en voettekst staan vast in de code (`vasteTeksten`). Alleen wat afwijkt van de standaardtekst wordt bewaard; de standaardteksten staan in `_shared/ticketmail.ts` (met "je" voor jongerenzang.nl, met "u" voor bonisa.nl). Niet in Pages CMS: de mail wordt door de functies in Supabase gemaakt, niet bij het bouwen van de site, en zo werkt een wijziging direct. Alle tekst wordt als gewone tekst in de mail gezet (HTML wordt niet uitgevoerd).

**Logo's en donkere modus.** Bovenaan de mail staan de logo's van de BYC en Bonisa, als doorzichtige PNG, meegestuurd als ingesloten afbeelding (`cid:`), net als de QR-codes. Zo laden ze ook als een mailprogramma externe afbeeldingen blokkeert. Elk logo gaat twee keer mee: in kleur en wit. Mailprogramma's die doorgeven dat iemand donkere modus gebruikt (`prefers-color-scheme`, onder meer Apple Mail en Outlook), tonen de mail in eigen donkere kleuren en met de witte logo's. Gmail geeft dat niet door; daar blijven de kleurlogo's staan.

**Herinnering.** Met de knop **Herinnering met tickets versturen** krijgt elke betaalde bestelling van het evenement de ticketmail nog een keer, met de teksten van de herinnering.

- Elke keer is een "ronde" in de tabel `herinneringen`: wie hem startte (`gestart_door`, e-mailadres van het kantooraccount), wanneer, hoeveel verstuurd en mislukt, en wanneer klaar.
- `orders.herinnering_id` zegt in welke ronde een bestelling de herinnering kreeg. Zo krijgt niemand hem twee keer in één ronde, ook niet als de pagina halverwege dicht gaat of twee mensen tegelijk klikken (dezelfde korte claim als bij de ticketmail).
- De pagina vraagt de functie steeds om een volgende portie van maximaal 25 mails (`herinnering_verder`), tot niemand meer over is. Een nieuwe ronde kan pas als de vorige klaar is.
- MailerSend antwoordt 429 (limiet bereikt) of is onbereikbaar: de portie stopt en de pagina meldt het; **Verder versturen** gaat later verder. Weigert MailerSend één adres (bijvoorbeeld 422, bestaat niet), dan telt die bestelling als "mislukt" (`orders.herinnering_mislukt`) en gaat de rest door.

**Aantal mails.** Het gratis abonnement van MailerSend geeft 500 mails per maand en 100 per dag (stand december 2026: [Plans, features and limits](https://www.mailersend.com/help/plans-features-and-limits), [rate limits](https://www.mailersend.com/help/rate-limits-how-to-reduce-403-422-429-errors)). Eén mail per bestelling, bij kopen en bij de herinnering. Voor de Jongerenzang is dat te weinig: neem voor de maand van het evenement (en eventueel bij de start van de verkoop) het abonnement Hobby, 5.000 per maand en 1.000 per dag. Komt de daglimiet toch, dan krijgen nieuwe kopers hun ticketmail later: Mollie probeert de webhook opnieuw, en kantoor kan **Opnieuw** gebruiken.

## 7. Nieuw jaar

1. Op `/beheer/`: **+ Nieuw evenement**, bijvoorbeeld vaste naam `jongerenzang-2028`.
2. In Cloudflare (Settings → Build → Build variables and secrets) de variabele `EVENEMENT` op die vaste naam zetten en opnieuw bouwen. De bestel- en scanpagina gebruiken dan het nieuwe evenement.
3. Tickets van vorig jaar worden bij het scannen herkend als "ander evenement".

## 8. Meer evenementen, elk met een eigen pagina

Sinds 5 december 2026 (besluit 78) verkoopt het ticketsysteem naast de Jongerenzang ook andere evenementen, elk op een eigen pagina. De eerste is de Sterrenavond op `/sterrenavond/` van deze site (uitleg: [sterrenavond.md](sterrenavond.md)). Database, Mollie, ticketmail, scannen en beheer zijn hetzelfde.

Per evenement staan in de tabel `events` twee extra velden, in te stellen op `/beheer/` bij **Gegevens van dit evenement**:

| Veld | Betekenis |
| --- | --- |
| **Verkocht op** (`site`) | `jongerenzang` (deze site) of `bonisa` (bonisa.nl, voor later) |
| **Adres van de bestelpagina** (`pagina`) | Waar het bestelformulier staat, bijvoorbeeld `/tickets/` of `/sterrenavond/`. Na het betalen stuurt Mollie de koper naar `<pagina>bedankt/` (dus `/sterrenavond/bedankt/`); een formulier zonder JavaScript met een fout komt terug op de pagina zelf |

De ticketpagina `/tickets/mijn/` is voor alle evenementen dezelfde; hij toont de naam, datum en plaats van het evenement van de koper.

### Later: evenementen op bonisa.nl

Staat **Verkocht op** op bonisa.nl, dan volgen de site en de afzender van de ticketmail uit `supabase/functions/_shared/sites.ts`:

| | jongerenzang.nl | bonisa.nl |
| --- | --- | --- |
| Site (terug na Mollie, links in de mail) | `SITE_URL` | `BONISA_SITE_URL`, leeg = `GIFTEN_SITE_URL` |
| Afzender ticketmail | `MAIL_FROM`, `MAIL_FROM_NAAM` | `BONISA_MAIL_FROM` (leeg = `GIFTEN_MAIL_FROM`), `BONISA_MAIL_FROM_NAAM` (leeg = "Stichting Bonisa"), `BONISA_MAIL_REPLY_TO` |
| Toon van de mail | "je" | "u" |

De site van bonisa.nl heeft daarvoor dan een bestelpagina, `<pagina>bedankt/` en `/tickets/mijn/` nodig (zoals hier). Voor de Sterrenavond is dat nu niet zo: die staat op jongerenzang.nl.

### Inloggen lukt niet

| Melding op `/beheer/` of `/scan/` | Oorzaak |
| --- | --- |
| "E-mailadres of wachtwoord klopt niet." | Verkeerd wachtwoord of e-mailadres |
| "Je wachtwoord klopt, maar de functies zijn vanaf dit adres niet bereikbaar…" | Het adres van de site staat niet in de secret `SITE_ORIGINS` (komma's ertussen, geen `/` aan het eind). Testversies per pull request (`<code>-bonisa-youth-club…workers.dev`) staan er nooit in: gebruik het vaste adres. Of een functie start niet: kijk in Supabase bij Edge Functions → beheer → Logs |
| "Inloggen lukt nu niet. Controleer je internetverbinding." | Supabase is helemaal niet bereikbaar: geen internet, of `FUNCTIES_URL` in Cloudflare klopt niet |
| Idem, en in de console staat `127.0.0.1:54321` | De site is gebouwd zonder `FUNCTIES_URL` (of je bent op `localhost`). Zet de bouwvariabelen in Cloudflare (stap 8 hierboven) en bouw opnieuw. Sinds 5 december stopt een bouw op Cloudflare zonder deze variabelen met een duidelijke melding |

### Scannen

Een ander evenement dan dat van dit jaar scan je met `/scan/?evenement=<vaste naam>`, bijvoorbeeld `/scan/?evenement=sterrenavond-2027`. Tickets van een ander evenement geven "Ander evenement".

### Mollie

Alle tickets lopen via hetzelfde websiteprofiel (`MOLLIE_API_KEY`). Op het afschrift staat de naam van dat profiel.
