# ADR-027 · Eén actie op de agenda

13 december 2026 · Aanvaard op de ontwikkeltak

## Aanleiding

De bestaande koppeling via het topic kan meerdere open acties in het overleg tonen. Wie vanuit Mijn werk één offerte wil bespreken, moet de andere acties uit dat topic apart kunnen laten.

## Besluit

Een agendapunt met objecttype Action verwijst naar de bestaande actie. De agenda bewaart een eigen titel en reden. De actuele status en eigenaar komen uit de actie. De weergave opent geen volledig topic voor dit punt. De voorbereiding en vergadering gebruiken dezelfde lijst met gekoppelde open acties. De actiedienst blijft verantwoordelijk voor wijzigingen aan een actie.

De snelle keuze toont passende conceptvergaderingen vanaf vandaag. Bij opslaan wordt de keuze opnieuw getoetst aan de actuele sessie. Een expliciete koppeling heft een eerdere uitsluiting voor deze vergadering op. Een tweede actief punt voor dezelfde actie wordt geweigerd.

## Gevolgen

Een doorgeschoven of terugkerend actiepunt gaat alleen mee zolang de actie open is. Het definitieve verslag bewaart zijn eigen momentopname. De bestaande JSON-structuur blijft behouden. Voor een volgende vergadering zonder datum ondersteunt de wachtrij alleen projecten en topics.
