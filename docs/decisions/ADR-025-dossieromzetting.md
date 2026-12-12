# ADR 025 — Projecten en topics omzetten

## Beslissing

Een omzetting bouwt een volledig voorstel buiten de actieve sessie. De gebruiker ziet de bestemming, aantallen en eventuele hernummeringen. Annuleren laat de bron intact. Bevestigen vervangt de sessiestatus in één stap en opent het bestemmingsjournaal. Na een tussentijdse wijziging is een nieuw voorstel nodig. Terugzetten kan met een eerder opgeslagen JSON-kopie.

### Topic naar project

Een open projecttopic kan een zelfstandig dossier in voorbereiding worden. De gebruiker kiest een vrije projectcode en het hoofdstuk. Binnen hetzelfde hoofdstuk blijft de cluster behouden. Het oorspronkelijke topic verhuist mee met behoud van ID en inhoud. Een topic uit P-000 kan zo worden toegewezen. T-000 is een weergave van de projectbijdragen en heeft zelf geen topic-ID.

### Project naar topic

Het doel is een ander actief regulier project. Het algemene journaal van de bron wordt een nieuw topic. Bestaande topics verhuizen als aparte topics, inclusief afgesloten topics. Bij een dubbele code krijgt het inkomende topic een vrij nummer. De oude projectkaart krijgt de status Afgesloten en een verwijzing naar het nieuwe topic. Projectvelden, documentverwijzingen op projectniveau en eerdere clusterhistoriek blijven bij de bron. P-000 kan zelf niet worden omgezet.

## Integriteit

- Acties, updates, beslissingen en vragen behouden hun ID. Bronverwijzingen en de projectcontext van vragen en overlegkoppelingen veranderen mee. Foto's op bijdragen blijven gekoppeld.
- Topicgebonden planning en budget verhuizen mee. Bij een afhankelijkheid tussen twee projecten stopt de omzetting. De melding benoemt de taken.
- Een project met eigen planning, fasen, mijlpalen, resourceopdrachten of projectbudget vereist afzonderlijke verwerking. Hetzelfde geldt voor projectgebonden conceptoverleg bij omzetting van het hele project.
- Conceptpunten en de wachtrij van het af te sluiten project verwijzen daarna naar het nieuwe algemene topic. De bestaande integriteitscontrole blokkeert ongeldige scopes. Definitieve verslagregels blijven historische momentopnames.
- Een verwijzing naar een verplaatst topic opent het huidige project op basis van de topic-ID. De oorspronkelijke projectcode wordt niet vrijgegeven.
