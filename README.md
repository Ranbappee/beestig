# Een Beestig Warme Winter

Site van de kerstserre op de Oude Beestenmarkt in Gent (vr 18 t.e.m. di 22 december 2026), met online doneren voor Gentse jongeren zonder thuis.

Een statische site (`public/`) met een paar functies (`api/`) op Vercel, een Neon-database en Stripe voor de giften. Geen framework en geen build-stap: wat in `public/` staat, is de site.

## Wat zit erin

| Pagina | Wat |
|---|---|
| `/` | Alles: uitleg, programma, grondplan, eten en drinken, goede doel, doneren, acties, inschrijven, buren, praktisch, sponsors, FAQ, EN/FR |
| `/actie/<naam>` | Eigen pagina per actie, met teller, deelknoppen en giften voor die actie |
| `/bedankt` | Na het betalen: kijkt de betaling na, telt ze meteen mee, deelknoppen |
| `/teller` | Voor het LED-scherm in de serre: groot totaal, QR-code, laatste giften. `?voor=<actie>` voor één actie, `?qr=0` zonder QR |
| `/admin` | Beheer (wachtwoord): kassa, acties, inschrijvingen, giften, CSV, QR-codes, testmail |
| `/privacy` | Privacyverklaring |
| `/een-beestig-warme-winter.ics` | Alle vijf de dagen in je agenda |

## Zo werkt doneren

1. De bezoeker kiest een bedrag en een actie (`De Warme Pot` of een andere) en gaat naar **Stripe Checkout** (Bancontact, kaart, Apple Pay, Google Pay).
2. Na betalen komt hij op `/bedankt`. Die pagina vraagt Stripe of de betaling rond is en telt de gift meteen mee.
3. De **webhook** (`/api/stripe-webhook`) doet hetzelfde. Wie eerst komt, telt. Een gift wordt nooit dubbel geteld en er gaat maar één bedankmail uit.
4. De gift komt in Neon. De teller, de warme muur en het LED-scherm tonen hem binnen ongeveer 10 seconden.

Geld van ter plekke (5% van bar en food, het donatievarken, quiz, bingo, soep, cash van eigen acties) geef je in via **/admin → Kassa**. Dat telt mee op de teller, maar komt niet op de warme muur.

## Instellen

Alle sleutels staan in Vercel → Settings → Environment Variables (lokaal in `.env.local`, zie `.env.example`).

| Variabele | Waarvoor | Status |
|---|---|---|
| `DATABASE_URL` | Neon (pooled connection string). De tabellen maken zichzelf aan. | ingesteld |
| `ADMIN_PASSWORD` | Wachtwoord voor `/admin` | ingesteld |
| `STRIPE_SECRET_KEY` | Stripe → Developers → API keys. Eerst `sk_test_...`, bij de lancering `sk_live_...` | **nog te doen** |
| `STRIPE_WEBHOOK_SECRET` | Zie hieronder | **nog te doen** |
| `RESEND_API_KEY` | Resend → API keys, voor bevestigings- en bedankmails | **nog te doen** |
| `MAIL_FROM` | Bv. `Een Beestig Warme Winter <hallo@jouwdomein.be>`. Het domein moet geverifieerd zijn in Resend | **nog te doen** |
| `MAIL_REPLY_TO` | Waar antwoorden op mails heen gaan | `dekenijbeestig@gmail.com` |
| `NOTIFY_EMAIL` | Krijgt een melding bij elke inschrijving | `dekenijbeestig@gmail.com` |
| `SITE_URL` | Het definitieve domein, bv. `https://beestig.gent` (voor links in mails) | **zodra er een domein is** |

Zonder Stripe-key toont de site "online doneren gaat binnenkort open". Zonder Resend werkt alles, alleen zonder mails. In `/admin` zie je bovenaan welke koppelingen al werken.

### Stripe

1. Maak (of gebruik) het Stripe-account van de organisator, **Dekenij Beestig vzw**.
2. Zet onder Settings → Payment methods **Bancontact** aan (en eventueel Apple Pay en Google Pay).
3. Kopieer de secret key naar `STRIPE_SECRET_KEY`.
4. Developers → Webhooks → Add endpoint: `https://<domein>/api/stripe-webhook`, met de events
   `checkout.session.completed` en `checkout.session.async_payment_succeeded`.
   Kopieer de signing secret (`whsec_...`) naar `STRIPE_WEBHOOK_SECRET`.
5. Doe een testgift met testkaart `4242 4242 4242 4242`, kijk na of hij op de teller en in `/admin` verschijnt, en wis hem daarna in Neon.
6. Wissel naar de live keys.

### Resend (mails)

1. Voeg het domein toe in Resend en zet de DNS-records die Resend geeft.
2. Vul `RESEND_API_KEY` en `MAIL_FROM` in.
3. In `/admin` → "Stuur een testmail".

Welke mails er vertrekken:
- **Na een gift:** een bedankmail aan de gever, met wat er met het geld gebeurt.
- **Bij een gift voor een eigen actie:** een melding aan de organisator van die actie.
- **Bij een inschrijving:** een bevestiging aan de inschrijver en een melding aan `NOTIFY_EMAIL`.
- **Als een eigen actie online komt:** een mail aan de indiener met de link naar de eigen pagina.

## Lancering: checklist

- [ ] Teksten nagekeken en goedgekeurd (programma, artiesten, goede doelen, FAQ).
- [ ] Stripe live keys en webhook ingesteld; één echte testgift gedaan en teruggestort.
- [ ] Resend ingesteld; testmail ontvangen.
- [ ] Domein gekoppeld in Vercel en `SITE_URL` ingevuld.
- [ ] De regel `X-Robots-Tag: noindex` uit `vercel.json` gehaald, zodat Google de site mag tonen (staat er nu zolang de inhoud niet goedgekeurd is).
- [ ] QR-codes voor affiches gemaakt via `/admin` (met het definitieve domein).

## Beheer (`/admin`)

- **Kassa:** bedragen van ter plekke ingeven of wissen.
- **Acties:**
  - ingestuurde acties nakijken en met één klik online zetten (de indiener krijgt een mail);
  - acties aanpassen, sluiten of zelf aanmaken.
- **Inschrijvingen:** per soort (brunch, quiz, bingo, makersmarkt, vrijwilligers, acties, sponsors, berichten), met het aantal personen, een status (nieuw, bevestigd, wachtlijst, ...) en een CSV-download.
- **Giften:** alle giften, met CSV voor de boekhouding.
- **QR-codes:** voor affiches en tafels, te downloaden als SVG.

## Teksten aanpassen

- **Programma, uitleg en FAQ:** `public/index.html`.
- **Formulieren:**
  - velden, uitleg, deadlines en bevestigingsteksten staan in `api/_lib/forms.js`;
  - de site bouwt de formulieren daaruit op.
- **Mails:** `api/_lib/mail.js`.
- **Doel (€ 15.000):** `GOAL_CENTS` in `api/_lib/donation.js`.

## Lokaal draaien

```powershell
npm install
copy .env.example .env.local   # en vul DATABASE_URL en ADMIN_PASSWORD in
bun run dev                    # http://localhost:3000
npm test
```

`dev.mjs` doet lokaal wat Vercel doet: `public/` serveren (met nette URL's en `/actie/<naam>`) en de functies in `api/` draaien. Na een wijziging in `api/` herstart je de server.
