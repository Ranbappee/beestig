# Een Beestig Warme Winter — afspraken voor Claude

Website voor de kerstserre op de Oude Beestenmarkt in Gent (18–22 december 2026). Lees eerst `README.md`: daar staat hoe alles werkt (pagina's, backend, Stripe, Resend, MCP, lanceringschecklist).

## Werken in deze repo

- Er werken meerdere mensen tegelijk aan. Werk nooit rechtstreeks op `site/warme-winter` (de hoofdbranch): maak een eigen branch vanaf de laatste `origin/site/warme-winter` (bv. `ran/programma-teksten`) en open een pull request naar `site/warme-winter`.
- Haal eerst de laatste versie op (`git pull`) voor je begint, en hou pull requests klein.
- Wat op `site/warme-winter` komt, staat binnen een minuut live op www.beestig.gent: Vercel bouwt de site vanzelf na elke merge. Deploy dus niet met de Vercel-CLI, en verander geen Vercel-instellingen of omgevingsvariabelen.
- Andere branches krijgen een testversie (preview) op Vercel. Die gebruikt de **live database**: code die bij het opstarten gegevens wegschrijft, draait daar ook.
- Test voor je een pull request opent en voor je merget: `npm test` (geen frameworks, `node --test`).

## Lokaal draaien

- `npm install`, daarna `bun dev.mjs 3230` → http://localhost:3230 (Bun nodig). Open de pagina's altijd via die server, niet als los HTML-bestand: dan ontbreekt de opmaak.
- De API heeft een database nodig (`DATABASE_URL` in `.env.local`, zie `.env.example`). Zonder die variabele werken de statische pagina's wel, de formulieren en tellers niet.

## Nooit doen

- Geen geheimen in de repo zetten: `.env.local`, wachtwoorden, API-keys, tokens. De repo is **publiek**.
- Geen privé-telefoonnummers of privé-adressen van organisatoren op de site.
- `X-Robots-Tag: noindex` in `vercel.json` niet weghalen zonder akkoord van het team.
- Geen foto's van Google Maps of andere bronnen zonder toestemming of open licentie.

## Stijl

- Alle teksten in het Nederlands (Vlaams), kort en concreet. Spreek bezoekers aan met "je".
- Geen nieuwe frameworks of build-stap: gewone HTML, CSS en JavaScript in `public/`, Vercel-functies in `api/`.
- Hou het ontwerp rustig: liever tekst en dunne lijnen dan veel kaartjes. Kleuren en lettertype staan als variabelen bovenaan `public/styles.css`.
