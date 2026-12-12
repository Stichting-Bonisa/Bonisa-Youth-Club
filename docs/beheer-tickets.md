# Tickets beheren

Voor kantoor en de vrijwilligers bij de deur. Laatst bijgewerkt: 12 december 2026.

Technische uitleg staat in [ticketsysteem.md](ticketsysteem.md).

## De beheerpagina: jongerenzang.nl/beheer/

Log in met je eigen account. Bovenaan staat een groen blok met het evenement waar je mee bezig bent. Heb je meer evenementen (bijvoorbeeld vorig jaar), kies dan bovenin dat blok een ander evenement. Alles op de pagina gaat over het gekozen evenement.

| Onderdeel | Wat je er doet |
| --- | --- |
| **Ticketverkoop** (groene blok) | Eén knop: **Verkoop openen** of **Verkoop sluiten**. Daarboven staat of de verkoop nu open of dicht is. Is het evenement al begonnen of voorbij, dan is de knop weg; staat er een verkeerd jaartal bij "Begint op", pas dat dan aan |
| **Aantal tickets** (groene blok) | Pas het getal aan en klik **Opslaan**. Lager dan wat al verkocht is kan niet |
| **Cijfers** | Verkocht, opbrengst, bestellingen, en op de avond zelf hoeveel mensen binnen zijn |
| **Bestellingen** | Zoeken op naam, e-mail of woonplaats. Kreeg iemand geen mail? Klik bij die bestelling op **Opnieuw** |
| **Exporteer (CSV)** | Twee bestanden voor de wekelijkse back-up (zie [back-up.md](back-up.md)). Opent in Excel |
| **Gegevens van dit evenement** | Naam, datum, locatie, prijs en maximum per bestelling. De prijs is wat mensen echt betalen: zet dezelfde prijs ook in het bewerkscherm van de site. Onder **Verkoop automatisch openen of sluiten** kun je de verkoop op een vast moment laten openen of sluiten |
| **Herinnering met tickets** | Vlak voor het evenement iedereen de tickets nog een keer sturen; zie hieronder |
| **Teksten van de ticketmail** | Onderwerp, kop, alinea's, knoptekst en onderaan van de ticketmail en de herinnering, per evenement; zie hieronder |
| **+ Nieuw evenement** (bovenaan) | Opent een apart formulier. De **vaste naam** (bijvoorbeeld `jongerenzang-2028`) kies je één keer: de site zoekt het evenement daarmee op. Een nieuw evenement begint met de verkoop dicht |
| **Accounts** | Mensen uitnodigen als scanner (alleen de scanpagina) of kantoor (alles); zie hieronder. Bij elk account kies je de **rol**: Geen rol, Scanner of Kantoor. Verwijder accounts na het evenement |

**Let op:** de knop **Ticketverkoop** hier regelt of bestellen kan. De knop "Bestel je ticket" op de homepage zet je apart aan of uit in het bewerkscherm van de site ("Ticketverkoop is open"). Zet ze samen open en dicht.

Terugbetalen gaat in het dashboard van **Mollie** (Betalingen → de betaling → Terugbetalen). De bestelling staat daarna vanzelf op "Terugbetaald" en de tickets werken niet meer bij de deur.

## Herinnering met tickets, vlak voor het evenement

Mensen kopen hun ticket soms maanden van tevoren. Stuur daarom een paar dagen voor het evenement iedereen met een betaalde bestelling de tickets nog een keer, met een herinnering erbij. De tickets (QR-codes) zijn dezelfde als in de eerste mail.

1. Kijk eerst bij **Teksten van de ticketmail** of de tekst van de herinnering goed is, en klik **Proefmail herinnering naar mij**. Bekijk die mail.
2. Klik bij **Herinnering met tickets** op **Herinnering met tickets versturen**, en daarna op **Ja, verstuur nu**.
3. Laat de pagina open tot er staat dat de herinnering is verstuurd. Het gaat in delen van 25 mails.

Is de pagina toch dicht gegaan, of meldt hij dat MailerSend zijn limiet heeft bereikt? Klik dan later op **Verder versturen**. Niemand krijgt de herinnering twee keer. Onder de knop staat wie de laatste herinnering verstuurde, wanneer, en hoeveel mails er zijn verstuurd. "Mislukt" betekent meestal dat het e-mailadres niet bestaat; die mensen kun je zelf mailen of bellen.

**Let op: het aantal mails.** MailerSend is gratis tot 500 mails per maand en 100 per dag. Elke bestelling krijgt één mail (met al haar tickets), bij het kopen én bij de herinnering. Zijn er meer dan ongeveer 80 bestellingen, neem dan voor de maand van het evenement het betaalde abonnement Hobby (5.000 mails per maand, 1.000 per dag, ongeveer 7 dollar per maand; in MailerSend onder Plans and billing). Daarna kun je het weer stopzetten. Ook als de verkoop opengaat kunnen het op één dag meer dan 100 mails zijn.

## Teksten van de ticketmail

Per evenement pas je de teksten van de ticketmail aan: onderwerp, kop, eerste alinea, datum en plaats, uitleg bij de ingang, tekst op de knop en de regels onderaan. Voor de herinnering zijn alleen het onderwerp, de kop en de eerste alinea anders. De logo's van de BYC en Bonisa, de QR-codes, de knop naar de tickets en het betaalde bedrag staan er altijd in.

- Woorden tussen accolades worden ingevuld: `{voornaam}`, `{evenement}`, `{datum}`, `{tijd}`, `{locatie}`, `{aantal}` en `{tickets}` ("ticket" of bijvoorbeeld "3 tickets"). Datum, tijd en locatie komen uit **Gegevens van dit evenement**: klopt de tijd in de mail niet, pas hem daar aan.
- Een lege regel begint een nieuwe alinea.
- **Teksten opslaan** bewaart ze. Een **proefmail** gaat naar je eigen e-mailadres, met twee voorbeeldtickets die bij de deur niet werken.
- **Standaardteksten terugzetten** zet de oorspronkelijke teksten terug in het formulier; klik daarna op **Teksten opslaan**.

## Andere evenementen, zoals de Sterrenavond

Ook andere evenementen beheer je hier: kies het evenement in de lijst bovenaan. Bij **Gegevens van dit evenement** staan **Verkocht op** (jongerenzang.nl) en het **Adres van de bestelpagina**, voor de Sterrenavond `/sterrenavond/`. Laat die twee staan zoals ze zijn. Uitleg: [sterrenavond.md](sterrenavond.md).

## Iemand uitnodigen

Nieuwe mensen nodig je uit per mail. Diegene kiest zelf een wachtwoord; jij hoeft geen wachtwoord te bedenken of door te geven.

1. Ga op de beheerpagina naar **Accounts → Iemand uitnodigen**. Vul het e-mailadres in, kies de rol (**Scanner** of **Kantoor**) en klik **Uitnodiging versturen**.
2. Diegene krijgt een mail met een link, komt op de pagina **Welkom** (`/welkom/`) en kiest daar een wachtwoord van minstens 10 tekens, met letters en cijfers. Daarna kan diegene meteen inloggen.
3. Zolang de link nog niet gebruikt is, staat er bij het account "Uitgenodigd, nog niet aangemeld". Geen mail gekregen, of is de link verlopen? Klik **Opnieuw uitnodigen** (en laat in de spammap kijken).

Bestaat het e-mailadres al als account? Dan krijgt dat account alleen de gekozen rol, zonder nieuwe mail.

Je kunt ook iemand uitnodigen via het Supabase-dashboard (**Authentication → Users → Add user → Send invitation**). Dat account staat daarna met **Geen rol** in de lijst: kies dan bij **Rol** voor **Kantoor** of **Scanner**. Zonder rol kan een account niets: de beheerpagina en de scanpagina blijven dicht.

Je eigen rol kun je niet veranderen; vraag dat aan iemand anders van kantoor.

## Bij de deur: jongerenzang.nl/scan/

Voor elke vrijwilliger een eigen account (rol **Scanner**), aan te maken op de beheerpagina.

1. Open de scanpagina op je telefoon en log in.
2. Tik op **Start de camera** en geef toestemming.
3. Houd de QR-code voor de camera.
   - **Groen, "Welkom! Ticket geldig"**: laat de persoon binnen.
   - **Rood, "Al gescand"**: dit ticket is al gebruikt. Niet nog een keer binnenlaten; vraag naar het juiste ticket.
   - **Rood, "Onbekende code" of "Niet geldig"**: geen geldig ticket. Verwijs naar de ticketmail of naar iemand van kantoor.
4. Werkt de camera niet? Typ de code onder de QR-code over in het veld **Code met de hand invoeren**.

Bovenaan zie je hoeveel mensen al binnen zijn.

**Ander evenement scannen**, bijvoorbeeld de Sterrenavond: open `jongerenzang.nl/scan/?evenement=sterrenavond-2027` (de vaste naam van het evenement). Zonder dat stukje scant de pagina de Jongerenzang.

**Tips voor de avond**
- Test de dag ervoor met een eigen ticket of een testbestelling.
- Zorg voor goede wifi of mobiel internet bij de ingang: elke scan wordt direct gecontroleerd.
- Print de dag ervoor een export als terugvaloptie (zie [back-up.md](back-up.md)).

## Vragen van bezoekers

| Vraag | Antwoord |
| --- | --- |
| "Ik heb geen mail gekregen" | Zoek de bestelling op de beheerpagina. Staat hij op Betaald: klik **Opnieuw**, en vraag om in de spammap te kijken. Staat hij op Open of Mislukt: de betaling is niet gelukt; laat opnieuw bestellen |
| "Ik heb verkeerd besteld" | Terugbetalen in Mollie; daarna opnieuw laten bestellen |
| "Mag ik mijn ticket doorgeven?" | Ja, door de QR-code of de link uit de mail door te sturen. Elke code werkt maar één keer |
