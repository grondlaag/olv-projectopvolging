# Implementatieprompt — schoon JSON v2-domein- en opslagmodel

## Opdracht

Herwerk OLV Projectopvolging naar een nieuw, coherent JSON v2-contract en een
efficiëntere in-memory mutatiearchitectuur. Beschouw JSON v2 als een echte
clean start: het productiepad hoeft JSON 1.0/1.1, oude IndexedDB-snapshots of
operationele Excelbestanden niet rechtstreeks te kunnen openen.

Voer deze opdracht nog niet uit zonder een afzonderlijke expliciete
implementatieopdracht. Deze tekst is de bronprompt voor dat latere werk.

## Context die behouden moet blijven

- De applicatie blijft een statische React + TypeScript + Vite-frontend voor
  GitHub Pages.
- Er komt geen backend, serverdatabase, API-route, browsersecret of verplichte
  cloudservice.
- Operationele data blijft lokaal en wordt via de browser geopend en bewaard.
- Hash-based routing, IndexedDB-sessieherstel en expliciete bestandsexport
  blijven bestaan.
- UUID's blijven stabiele sleutels.
- Datums blijven expliciete ISO local-date- of datetimewaarden.
- Geldbedragen blijven integer cents.
- Externe gegevens worden aan de infrastructuurgrens strikt gevalideerd met
  Zod, gevolgd door relationele domeinvalidatie.
- Historiek, auditvelden, rapport-snapshots en traceerbaarheid mogen niet
  verloren gaan.
- De gelaagde afhankelijkheidsrichting blijft gelden:

  ```text
  React UI
    → application commands, services en queries
    → domeinmodel en repositorycontracten
    → JSON- en IndexedDB-adapters
  ```

## Hoofddoelen

1. Verwijder legacycompatibiliteit uit het productieruntimepad.
2. Ontwerp één ondubbelzinnig, domeingericht JSON v2-contract.
3. Vervang overlappende planningrepresentaties door één canoniek planningsmodel.
4. Vervang JSON-payloads in vrije tekstvelden door getypeerde records.
5. Stop met het klonen en volledig herindexeren van de dataset bij elke kleine
   mutatie.
6. Verminder brede React-rerenders door structure sharing, gerichte selectors
   en revisies per bounded context.
7. Maak openen, valideren, indexeren en bewaren responsief voor grote bestanden.
8. Behoud semantische roundtripgaranties en concrete Nederlandstalige fouten.

## Vooronderzoek en beslissingen

Lees eerst alle verplichte projectdocumentatie en relevante ADR's. Inventariseer
vervolgens minstens:

- alle huidige JSON-collecties en relaties;
- alle runtime- en testspecifieke migratiepaden;
- alle plaatsen die `cloneDomainCollections` en `normalizeDomainState` gebruiken;
- alle verborgen `JSON.stringify`/`JSON.parse`-payloads in `Evidence.description`
  of andere vrije tekstvelden;
- de overlap tussen `PlanningEntry`, `ProjectPhase`, `Milestone`, projectdatums,
  topic-timing, actiedeadlines en gedateerde beslissingen;
- dubbele current-state plus historiekrepresentaties;
- store-abonnementen op de volledige sessie;
- dure dashboard-, zoek-, planning-, capaciteit- en budgetqueries;
- Excelcode en dependencies die nog in het hoofdpackage staan.

Leg vóór implementatie de volgende beslissingen vast in documentatie en, waar
architecturaal relevant, in een ADR:

- definitieve JSON v2-vorm;
- canoniek planningsmodel;
- canoniek journaal- en relatiemodel;
- mutatie- en indexstrategie;
- sessiesnapshot v3;
- eenmalige conversiestrategie voor historische bestanden;
- compatibiliteitsgrens met een mogelijke latere O365-adapter.

Los inconsistenties niet stilzwijgend op.

## Gewenst JSON v2-contract

Gebruik een versieerbare envelope die het opslagcontract scheidt van interne
UI-state en afgeleide indexen. Organiseer gegevens per bounded context, ongeveer
als volgt; pas namen aan als het domeinonderzoek daar een aantoonbaar betere
indeling voor oplevert:

```json
{
  "format": "olv-projectdata",
  "schemaVersion": "2.0.0",
  "dataSet": {
    "id": "uuid",
    "createdAt": "datetime",
    "updatedAt": "datetime"
  },
  "organization": {
    "actors": [],
    "chapters": [],
    "clusters": [],
    "choiceLists": []
  },
  "portfolio": {
    "projects": [],
    "topics": []
  },
  "journal": {
    "entries": [],
    "relations": [],
    "attachments": [],
    "decisionRequests": []
  },
  "planning": {
    "items": [],
    "dependencies": [],
    "resources": [],
    "assignments": []
  },
  "finance": {
    "ledgerEntries": []
  },
  "meetings": {
    "meetings": [],
    "participants": [],
    "agendaItems": [],
    "reports": []
  }
}
```

Richtlijnen:

- Bewaar bronrecords als arrays voor leesbaarheid, stabiele export en eenvoudige
  duplicate-ID-validatie.
- Persist geen afgeleide lookupmaps, zoekindexen, totalen of UI-state.
- Maak envelope- en domeinmetadata niet dubbel de source of truth.
- Gebruik discriminated unions voor polymorfe records en relaties.
- Verbied onbekende properties, behalve waar bewust een extensiepunt is
  ontworpen en gedocumenteerd.
- Houd appversie en schemaversie onafhankelijk.

## Canoniek planningsmodel

Vervang de overlappende planningcollecties door één `ScheduleItem`-model met
expliciete types. Een geschikte basis is:

```ts
interface ScheduleItem extends AuditedEntity {
  projectId: UUID
  parentItemId?: UUID
  source?: {
    type: "project" | "topic" | "action" | "decision"
    id: UUID
  }
  type: "phase" | "topic" | "milestone" | "activity"
  title: string
  startDate?: LocalDate
  endDate: LocalDate
  actualEndDate?: LocalDate
  progressPercent?: number
  status: ScheduleStatus
  ownerActorId?: UUID
  order: number
}
```

Verifieer en documenteer daarbij:

- een topic heeft nul of één primaire timingkoppeling;
- een fase kan planningitems bevatten;
- een mijlpaal is een zero-duration item;
- dependencies verwijzen uitsluitend naar schedule-item-ID's;
- finish-to-start en cyclusverbod blijven gelden;
- projectdatums zijn óf expliciete bronwaarden óf aantoonbaar afgeleid, maar
  niet twee conflicterende truths;
- actiedeadlines en beslissingsdatums worden niet onnodig als dubbele records
  opgeslagen;
- Gantt, capaciteit, dashboard en projectplanning gebruiken dezelfde projection.

## Getypeerd journaal en relaties

Gebruik `Evidence.description` en andere vrije tekstvelden uitsluitend voor
menselijke inhoud. Maak afzonderlijke getypeerde records voor minstens:

- journaalbijdragen;
- bron- en onderlinge relaties;
- afsluiten en heropenen;
- beslissingsvragen en hun beantwoording;
- overlegkoppelingen;
- bijlagen of bewijsreferenties;
- auditwaardige systeemgebeurtenissen.

Gebruik Zod-discriminated unions zodat ieder subtype structureel wordt
gevalideerd. Applicatiequeries mogen geen JSON uit een tekstveld hoeven parsen.

## Current state en historiek

Onderzoek en vereenvoudig de dubbele representaties voor:

- `currentUpdateId` en updatehistoriek;
- `Action` en `ActionHistory`;
- `BudgetRecord` en `BudgetMutation`;
- huidige `clusterId` en `ProjectClusterHistory`.

Kies per domein expliciet tussen:

- current record plus getypeerde audit-events; of
- een immutable ledger/eventreeks waaruit de actuele toestand betrouwbaar en
  performant wordt afgeleid.

Vermijd persistente cachevelden die een tweede source of truth worden. Behoud
wel snelle reads met niet-gepersisteerde indexen en memoized selectors.

## Mutatie- en statearchitectuur

Vervang het patroon "clone alles → wijzig één record → herbouw alle indexen" door
gerichte application commands en structure sharing.

Een command moet:

1. de actuele relevante records lezen;
2. input en domeininvarianten valideren;
3. alleen de geraakte collecties kopiëren;
4. alleen geraakte records en indexgroepen bijwerken;
5. auditvelden en historiek atomair toevoegen;
6. bounded-contextrevisies verhogen;
7. dirty state instellen;
8. concrete Nederlandstalige fouten teruggeven.

Introduceer gerichte selectors, bijvoorbeeld:

```text
useProject(projectId)
useTopicsForProject(projectId)
useProjectJournal(projectId, revision)
useProjectPlanning(projectId, revision)
useResourceCapacity(period, revision)
```

Componenten mogen niet standaard op de volledige sessie abonneren. Houd
volledige relationele validatie voor import, exportcontrole, tests en expliciete
diagnostiek; valideer gewone mutaties gericht.

## Queries en performance

- Cache afgeleide modellen op relevante collectie- of contextrevisies.
- Bouw een incrementele genormaliseerde zoekindex voor project, topic, actie,
  journaal en overleg.
- Debounce zoekinvoer.
- Indexeer resource assignments voor resource, project, fase en relevante
  datumbereiken.
- Vermijd volledige sorts wanneer alleen een beperkte top-N nodig is.
- Profileer voor en na de wijziging met dezelfde synthetische dataset.
- Behoud bestaande performancegrenzen of motiveer en documenteer nieuwe.

## JSON- en IndexedDB-infrastructuur

- JSON v2 is het enige formaat dat de productieapp rechtstreeks opent.
- Verwijder JSON 1.0/1.1-migratie uit de productiegateway.
- Verwijder legacy-Excel-snapshotrecovery uit de productieapp.
- Introduceer een snapshot v3 die alleen JSON-v2-domeinrecords, bestandsstatus
  en noodzakelijke lokale herstelmetadata bevat.
- Voer JSON parsing, Zod-validatie, relationele validatie, indexvoorbereiding en
  serialisatie in een Web Worker uit wanneer profiling bevestigt dat dit de UI
  merkbaar blokkeert.
- Toon voortgang per fase: lezen, structuur controleren, relaties controleren,
  voorbereiden en openen/bewaren.
- Behoud volledige UTF-8- en semantische roundtrip.
- Overweeg compacte canonical export als standaard en een aparte leesbare
  debugexport; beslis dit op basis van bestandsgrootte en gebruikersonderzoek.

## Historische conversie en Excel

Maak legacyconversie geen onderdeel van het gewone runtimepad. Indien behoud van
bestaande bestanden vereist is, bouw dan een afzonderlijke, expliciet gestarte
conversietool:

```text
oud JSON of synthetisch ondersteund Excel
  → valideer oud formaat
  → toon dry-run en problemen
  → transformeer naar v2
  → valideer v2
  → vergelijk aantallen, GUID's, relaties, cents en historiek
  → download nieuw bestand plus migratierapport
```

Verplaats de Exceladapter bij voorkeur naar een afzonderlijk
`migration-tools`-package. `exceljs` mag geen productieruntime-dependency of
productiechunk zijn.

## Implementatiestrategie

Werk in kleine, controleerbare stappen:

1. Leg ADR's, JSON v2-schema en domeintypes vast.
2. Bouw JSON-v2-validatie en synthetische fixtures.
3. Introduceer de nieuwe genormaliseerde state en commandolaag.
4. Migreer organisatie en portfolio.
5. Migreer journaal en getypeerde relaties.
6. Migreer planning en resources naar `ScheduleItem`.
7. Migreer budget naar de gekozen current-state/ledgerrepresentatie.
8. Migreer overleg en rapportsnapshots.
9. Voeg snapshot v3 en eventuele Web Worker toe.
10. Pas UI-selectors en queries per feature aan.
11. Bouw en verifieer de afzonderlijke conversietool indien vereist.
12. Verwijder pas daarna legacy runtimecode, dode types, dependencies en tests.

Gebruik zo nodig een tijdelijke interne adapter tijdens de overgang, maar
exporteer nooit een hybride v1/v2-bestand en laat tijdelijke modellen niet de
nieuwe canonical source of truth worden.

## Verplichte tests

Voeg minstens toe of pas aan:

- unit tests voor alle nieuwe domain invariants en command handlers;
- tests voor targeted index updates en onveranderde referenties van niet-geraakte
  collecties;
- JSON-v2 syntax-, strict-schema- en relationele validatie;
- discriminated-uniontests voor journaal, relaties en planning;
- duplicate-ID-, orphan-, planningcyclus- en ongeldige-bronrelatietests;
- snapshot-v3-herstel;
- volledige `open → mutate → save → reopen → semantic compare`;
- conversietests met representatieve synthetische v1-data indien een converter
  wordt gebouwd;
- regressietests voor projecten, topics, acties, planning, budget, overleg en
  verslagsnapshots;
- performancevergelijking op de bestaande grote synthetische dataset;
- Playwright-hoofdflows tegen een JSON-v2-fixture;
- release-audit die v1-data, operationele data en Excelcode uit `dist` houdt.

Voer vóór oplevering uit:

```text
npm run format:check
npm run lint
npm run typecheck
npm run test -- --run
npm run build
npm run test:e2e
npm run audit:performance
npm run audit:release
```

## Acceptatiecriteria

De herwerking is pas klaar wanneer:

1. de productieapp alleen het gedocumenteerde JSON v2-contract gebruikt;
2. er geen runtimecompatibiliteit voor JSON 1.0/1.1 of Excel-snapshots overblijft;
3. één canoniek planningsmodel alle planningweergaven voedt;
4. applicatiecode geen getypeerde JSON uit vrije tekstvelden parseert;
5. een kleine mutatie niet langer alle domeincollecties kloont en alle indexen
   herbouwt;
6. relevante React-schermen uitsluitend op gerichte selectors/revisies reageren;
7. grote import/export de UI niet langdurig bevriest;
8. alle domeinrelaties, auditgegevens, histories, cents en datums een semantische
   roundtrip overleven;
9. `dist` geen operationele data, Excelcode of ExcelJS-chunk bevat;
10. documentatie, ADR's, schema, fixtures en tests overeenstemmen;
11. alle verplichte checks aantoonbaar slagen.

## Opleveringsrapport

Rapporteer bij de latere uitvoering:

1. wat gewijzigd is;
2. gewijzigde bestanden;
3. belangrijke domein- en architectuurbeslissingen;
4. resultaat van de v1/v2-compatibiliteitsafbakening;
5. performance vóór en na;
6. uitgevoerde commando's en testresultaten;
7. bekende beperkingen;
8. bijgewerkte documentatie en ADR's;
9. regressiestatus;
10. aanbevolen volgende taak.
