# Werkplan voor de overige tabbladen

14 december 2026 · Werkplan voor `next/work-tabs`

## Doel

Een medewerker kan vanuit Mijn werk een actie opvolgen, de reden terugvinden in het journaal en een probleem meenemen naar het volgende overleg. De coördinator kan met dezelfde gegevens de werkverdeling en de voortgang beoordelen. Journaal blijft de eerste projectweergave. Behoud de bestaande hoofdnavigatie.

Onderdelen 1 en 2 beschrijven de uitgangssituatie bij versie `9c3c6e2` en de oorspronkelijke voorstellen. De voortgang per fase staat onderaan. Noteer tijdens het gebruik van de liveversie per knelpunt de taak, het scherm, de verwachte uitkomst en de extra handelingen. Gebruik fictieve voorbeelden in de repository. Geef verlies van gegevens en foutieve berekeningen voorrang op visuele verbeteringen.

## 1. Acties en Mijn werk

### 1A. Van persoonlijke lijst naar bron en terug

`dashboard-query.ts` beperkt de persoonlijke lijst tot acht. De koppeling in `dashboard-page.tsx` opent momenteel de algemene lijst met open acties. `actions-page.tsx` ondersteunt al `scope=mine`. De projectlijst in `project-register.tsx` laat de gebruiker eigenaar en datum direct aanpassen. De centrale tabel toont beide als tekst. Status staat er tweemaal, als label en als keuzelijst.

- Toon ‘Mijn open acties · 8 van 13’ en ‘Alle 13 bekijken’ met dezelfde persoonlijke selectie en sortering. Zonder ingestelde actor blijft ‘Mijn naam kiezen’ beschikbaar.
- Gebruik één compacte rij met actie, project en topic, eigenaar, deadline, status en prioriteit. Behoud kolomkeuze, bulkacties, groepering en opgeslagen weergaven. De titel opent de details. De bron opent het juiste dossier of overleg. Herstel filters, rijpositie en focus bij terugkeer.
- Deel de invoervelden en één wijzigingsfunctie met het projectregister. Gebruik het laatste record, de bestaande actiedienst en één historiek per echte wijziging. Bewaar lange omschrijvingen, eigen velden en bron-ID. Toon fouten bij het veld.
- Op mobiel staan titel en context boven de bewerkbare gegevens. Ondersteun tikken en toetsenbord zonder hover. Een datum wijzigen mag geen volledige editor vereisen.

**Acceptatie.** Maak 13 persoonlijke en 2 andere open acties. De persoonlijke koppeling toont er 13. Verplaats een deadline, wijs één actie toe aan een collega en sluit één actie af. Er blijven 11 persoonlijke acties over. Controleer de historiek, afronddatum, projectlijst, Gantt en export met heropening. Test ook een actie zonder datum en een actie uit een cluster of overleg.

### 1B. De werkdag voorbereiden

Maak achterstallig, vandaag, later deze week en zonder datum direct bereikbaar binnen de persoonlijke selectie. Gebruik één lokale kalender en toon volgende weken via de volledige lijst. ‘Wacht op beslissing’ is een aparte filter die kan samenvallen met een datumgroep. Vervang interne filterwaarden door Nederlandse labels. Laat de gebruiker vanuit een actie de bestaande agendafunctie bereiken, met keuze van overleg en zonder dubbele actie. Toon bij komend overleg alleen de geselecteerde of gekoppelde acties.

**Acceptatie.** Test zondag, maandag, een gesloten actie met verlopen datum en een uitgesteld agendapunt. Een onderwerp toevoegen aan de agenda mag geen tweede actie creëren. Het definitieve verslag blijft historisch correct.

## 2. Planning en capaciteit

De Gantt, fasen, afhankelijkheden, week- en maandweergave en beschikbaarheidsuitzonderingen bestaan al. `buildResourceCapacity` in `planning-query.ts` begrenst de basiscapaciteit met weekuren gedeeld door 40. Elke overlappende toewijzing telt met haar volledige intensiteit voor de periode. Dat kan bruikbaar zijn voor piekbelasting. Een gemiddeld maandbudget vraagt een afzonderlijke berekening.

1. Leg met rekenvoorbeelden vast wat voltijds, projectaandeel, afwezigheid en fase-intensiteit betekenen. Maak de voltijdsnorm expliciet. Controleer of bestaande bestanden de norm toelaten en beslis over migratie vóór opslag van nieuwe velden.
2. Toon per persoon en week beschikbare uren, toegewezen uren en verschil. Klap een cel open voor projecten en fasen. Houd totale belasting zichtbaar bij een projectfilter. Scheid indicatieve projectomvang van echte toewijzingen.
3. Voeg daarna een compacte fasetabel naast de Gantt toe. Wijzig begin, einde en inzet via cellen. Voeg slepen toe met dezelfde validatie, een toetsenbordalternatief en een voorbeeld van de gevolgen voor afhankelijkheden. Wijzig steeds het bronrecord.

**Acceptatie.** Bij een gekozen voltijdsnorm van 38 uur en 50% projecttijd is de basis 19 uur. Een inzet van 22 uur toont 3 uur tekort. Test ook 80% tewerkstelling, verlof, een halve periode, nul beschikbare uren en een maandgrens. Een toewijzing van één dag mag geen volle maand aan uren opleveren. Blokkeer cycli. Controleer dat een actiedeadline één keer verschijnt.

## 3. Integratie · fase 7A

Financiële opvolging blijft in Excel. Op de ontwikkeltak combineren we de verborgen budgetmodule van `main` met acties, overleg en planning uit fasen 5 en 6. Oude bestanden behouden hun bedragen, correcties en onbekende velden. De regels in [Planning en budget](planning-and-budget.md) blijven achtergrondinformatie.

**Acceptatie.** Controleer dat oude budgetlinks veilig terugleiden en dat na een wijziging in de fasetabel de financiële gegevens bij export ongewijzigd zijn. Publicatie op `main` blijft een afzonderlijke beslissing.

## 4. Documenten, contacten en projectoverzicht

Onderzoek eerst samen hoe documenten en betrokkenen naar hun bron in het project verwijzen. Bouw de onderdelen daarna afzonderlijk.

### 7B · Documenten en externe verwijzingen

- Voeg zoeken, type- en topicfilter en een koppeling naar de bron toe. Controleer welke foto's en verwijzingen aan bijdragen of acties hangen. Neem ze op via hun bestaande relatie en ontdubbel op ID. Behandel een tekstverwijzing apart van een te openen URL.

**Acceptatie.** Verplaats een bijdrage met foto naar een ander topic. De verwijzing blijft bereikbaar bij de juiste bron en verschijnt één keer. Een afgesloten verslag blijft ongewijzigd.

### 7C · Contacten en organisaties

Toon per project wie betrokken is, in welke rol en namens welke organisatie. Hergebruik bestaande personen en organisaties waar mogelijk. Controleer dat een wijziging aan contactgegevens de deelnemers in een afgesloten verslag ongemoeid laat.

### 7D · Projectoverzicht

- Maak het overzicht een korte lijst van afwijkingen met rechtstreekse navigatie naar gefilterde acties, planning of documenten. Hergebruik dezelfde tellingen. Houd het volledige verhaal in het journaal.

## 5. Instellingen en oplevering

Voeg instellingen voor kalender en standaardweergaven alleen toe zodra de bijbehorende functie ze nodig heeft. Leg per voorkeur vast of ze lokaal, per actor of in het gedeelde bestand thuishoort. Deel 1A vereist geen nieuw JSON-schema.

Lever elk deel afzonderlijk op. Gebruik gescheiden testopslag en synthetische gegevens. Controleer desktop, tablet en telefoon inclusief 320 en 390 pixels. Meet bij 500 projecten de tijd tot de eerste bruikbare lijst en de verwerking van een wijziging. Vergelijk met de vorige versie op dezelfde omgeving.

Voer voor iedere functionele oplevering formattering, lint, typecontrole, unit- en browsertests, productiebuild, prestatie- en releasecontrole uit. Test ook onder het GitHub Pages-basispad. Bewaar onbekende JSON-velden bij export en heropening. Controleer de werking met oudere bestanden vóór elke schemawijziging. Publiceer afzonderlijk na beoordeling van de wijziging. Hosting, synchronisatie en omzetting van het operationele bestand vallen buiten dit werkplan.

## Voortgang 5A · 13 december 2026

De persoonlijke koppeling, inline velden, bronnavigatie en weergaven uit 1A zijn uitgewerkt op de ontwikkeltak. Het register groepeert ook per project en deadline. De dagindeling en koppeling met de agenda uit 1B blijven afzonderlijk werk. Het schema is ongewijzigd.

## Voortgang 5B · 13 december 2026

Deel 1B is uitgewerkt op de ontwikkeltak. Mijn werk en het register delen de persoonlijke selectie. Vanuit beide schermen kan een open actie rechtstreeks op de agenda van een passend conceptoverleg vanaf vandaag. Voorbereiden toont de agenda en de gekoppelde open acties per eigenaar. Voor een afzonderlijke actie moet de vergadering een datum hebben. De wachtrij van een reeks blijft voor projecten en topics. Zie ADR-027.

## Voortgang 6A · 13 december 2026

De eerste twee onderdelen van Planning en capaciteit zijn uitgewerkt op de ontwikkeltak. De werkuren volgen het profiel en de kalender volgens ADR-028. De volgende stap is de bewerkbare fasetabel met validatie van afhankelijkheden.

## Voortgang 6B · 13 december 2026

Onderdeel 2.3 is uitgewerkt in de projectplanning. De fasetabel en de Gantt delen een voorvertoning voor verschuivingen, afhankelijkheden en capaciteit. Zie ADR-029.

## Voortgang 7A · 14 december 2026

De ontwikkeltak bevat nu ook de wijziging uit `main` die Budget uitschakelt. De volgende stap is de gezamenlijke analyse van documenten en contacten, gevolgd door het documentenregister.
