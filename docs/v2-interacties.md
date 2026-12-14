# OLV v2 · Afspraken en vrijgaveproeven

14 december 2026. De nieuwe gegevensstructuur verandert de afspraken over bediening niet automatisch. Beoordeel een wijziging aan de hand van de onderstaande praktijksituaties en houd bij wat nog ontbreekt. De proef blijft gescheiden van main. Gebruik fictieve gegevens.

## Basis die bij elke wijziging moet blijven werken

| Onderdeel | Te controleren | Dekking |
| --- | --- | --- |
| Werkruimte | Desktop links, 176 of 60 px. Mobiel één rij onderaan met Meer voor Planning, Personen en favorieten. De keuze op desktop mag de mobiele labels niet verbergen. | v2-shell, v2-work |
| Terugkeren | Open de laatste uitgeklapte projectrij. Toon de projectkop en herstel filter, positie en open topics bij terugkeer. | v2-shell, v2-journal |
| Zoeken | Zoek een project, topic of bijdrage. Open de juiste bron. Favorieten blijven na herladen beschikbaar. | v2-shell |
| Eigenschappen | Details bij project, topic en bijdrage. Toon eigenaar, status, prioriteit en deadline bij een actie. Een wijziging schrijft naar de bron. Lees oudere versies zonder ze te wijzigen. | v2-shell en handmatige controle |
| Onderbreking | Typ een vraag bij een specifiek project in overleg. Ga naar Personen en terug, herlaad en controleer tekst, type en project. Controleer dat Mijn werk en Acties hun eigen concept behouden. | v2-shell |
| Acties | Voeg een taak toe vanuit Vandaag. Een melding maakt de nieuwe actie bereikbaar als ze buiten de filter valt. Eigenaar zoeken of toevoegen, status, prioriteit en datum direct wijzigen. | v2-shell, v2-journal |
| Project | Naam volstaat. Enter opent het journaal. Klik op de projectnaam klapt topics uit, dubbelklik opent. De code opent met één klik. Op mobiel opent een tik en klapt het pijltje uit. | v2-project, v2-journal en aanraakproef |
| Journaal | Update als standaard, type wisselen, lange tekst, topic vastzetten en bijdrage verplaatsen via slepen of keuzelijst. Losse notities kunnen in project 000 en topic 000. | v2-journal, v2-work |
| Overleg | Alleen geselecteerde open acties komen onderaan per persoon, ook bij afdrukken. Concept wijzigt bron, definitieve tekst blijft gelijk. | v2-work en afdrukproef |
| Opslag | Twee tabbladen mogen elkaars werk niet overschrijven. Controleer onderscheid tussen concept, opgeslagen bijdrage en onafhankelijke back-up. | v2-project, v2-shell, back-up nog open |

## Openstaande fasen

1. **Portfolio.** Test met 120 projecten. Maak een eigen veld, wijzig een cel, sorteer, sleep, kies kolommen, pas meerdere rijen aan en herstel de persoonlijke weergave. Behoud hoofdstukken en clusters. Controleer 22 volledige projectrijen op 1440 × 900 en vier korte acties op 390 × 844.
2. **Project en journaal.** Behoud Journaal als eerste scherm. Voeg Opvolging, Planning en Betrokkenen toe binnen de projectcontext. Ondersteun invoegen tussen topics met hover, toetsenbord en mobiel alternatief. Behoud volgorde en bied recente activiteit als aparte sortering. Sluit topics, toon ze onderaan en heropen ze. Zet bijdragen om en verplaats over projecten heen met herstel. Controleer omzetting topic ↔ project. Voeg camera, bijlagen, links, actuele stand, vermeldingen en contextuele opmaak toe. Leg vast wie tegen wanneer een beslissing neemt en toon de vraag naast het latere besluit.
3. **Overleg.** Voorbereiden, doorlopend notuleren en verslag nalezen gebruiken dezelfde bijdragen. Herstel vrije volgorde, herhaling, nieuwe markeringen, onverwachte punten, uitvoer en agendering van volledige topics of projecten. Bewaak relevante opvolging onderaan.
4. **Mijn werk, acties en personen.** Koppel persoonlijke filters, deze week, beslissingen en komend overleg. Herstel rollen per project, organisaties en doorklikken op aantallen.
5. **Planning.** Toon deadlines voor de lege periodes. Herstel topicplanning, mijlpalen, WBS, afhankelijkheden, Gantt en capaciteit in uren. Bewaar context tussen planning en journaal.
6. **Herstel en vrijgave.** Lees een v2-back-up met bijlagen en historiek terug in een lege browser. Controleer ongeldige invoer, verlies van opslagruimte, een echte telefoon met toetsenbord en camera en grote gegevenssets. Geen productiewissel zonder herstelproef.

Financiën blijven in Excel. Geen verplichte conversie van de oude JSON. Deelbare opslag, PlanPin en automatische mail horen niet bij deze fase.
