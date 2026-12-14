# ADR-030 · Opnieuw beginnen met een leeg journaal

14 december 2026 · Ontwikkeltak `next/architecture-v2`

## Besluit

De gebruiker bouwt de gegevens opnieuw op. Versie 2 hoeft het formaat, de velden en de uitzonderingen van eerdere bestanden niet te ondersteunen. De gepubliceerde versie op `main` blijft de bestaande bestanden lezen en schrijven. De nieuwe kern leest geen bestanden of browsersessies uit versie 1. Er is geen migratie en er worden geen bestaande gegevens verwijderd.

Het journaal is de bron voor updates, acties, vragen en beslissingen. De inhoud van een bijdrage heeft één vaste identificatie en een opeenvolging van versies. Projectcode, topiccode, naam en positie zijn geen sleutel. Verplaatsen en bewerken maken een nieuwe versie met auteur en tijdstip. Een verouderde bewerking wordt geweigerd. Dat voorkomt lokaal overschrijven bij een verkeerde versie. Bij latere gedeelde opslag moet de opslaglaag die controle zelf atomair uitvoeren.

## Eerste implementatie

- `src/v2/domain/journal.ts` beheert de regels voor hoofdstukken, projecten, topics, personen en bijdragen. Een nieuw dossier bevat de opgegeven eerste gebruiker, een hoofdstuk Algemeen, project 000 en topic 000. Elk extra project krijgt zijn eigen topic 000.
- `src/v2/application/workspace.ts` ondersteunt snelle invoer, verplaatsen, acties afsluiten en een overlegweergave. Een losse notitie gaat naar 000/000. Een notitie met enkel een project komt in het algemene topic van dat project.
- De aanroeper kiest welke bijdragen bij een overleg horen. De weergave ontdubbelt op ID en plaatst de geselecteerde open acties achteraan per persoon. Een bestaande weergave blijft onafhankelijk van latere wijzigingen. Definitief vastleggen, versiebeheer van verslagen en heropenen moeten nog worden gebouwd.
- De kern draait in het geheugen. Er zijn geen imports uit de oude app, geen browseropslag en geen UI-koppelingen. De productieversie gebruikt deze code nog niet.

## Volgorde van de herbouw

| Stap | Werk | Controle voor ingebruikname |
| --- | --- | --- |
| 1. Gegevens en herstel | Aparte opslag voor v2, herstel na afsluiten, veilige lokale back-up en validatie van de nieuwe structuur | Onderbreek een opslag, heropen de laatste geldige versie en herstel een back-up in een aparte werkruimte. Een v1-bestand of foutieve invoer overschrijft niets. |
| 2. Projecten en journaal | Lege start, compacte projecttabel, hoofdstukken, clusters, topics, vastzetten, verplaatsen, foto's en documenten | Maak op telefoon en desktop een losse bijdrage en rangschik die later. Controleer historiek, koppelingen en terugnavigatie. |
| 3. Mijn werk en overleg | Personen en organisaties, verantwoordelijkheid, deadlines, terugkerend overleg, redactie, agenda, definitief verslag en export | Wijzig een concept vanuit het verslag en controleer het journaal. Wijzig daarna de bron en controleer dat een definitief verslag onveranderd blijft. |
| 4. Planning en overzicht | Fasen, afhankelijkheden, capaciteit, afwijkingen en compacte overzichten | Vergelijk een verschuiving in de fasetabel, de Gantt en de capaciteitsberekening. Test de werklast met 500 synthetische projecten. |
| 5. Vrijgave | Volledige browserproeven, toegankelijkheid, afdruk, snelheid, herstel en gecontroleerde wissel van versie | De gebruiker kan een nieuw dossier aanmaken, sluiten, herstellen en gebruiken zonder enig oud bestand. Versie 1 blijft afzonderlijk bereikbaar tot de overstap is bevestigd. |

Financiële opvolging blijft in Excel. De keuze voor een eventuele gedeelde opslag volgt later. De nieuwe domeinregels blijven onafhankelijk van de opslagtechniek.
