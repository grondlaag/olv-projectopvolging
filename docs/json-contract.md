# JSON-datacontract — OLV Projectopvolging

Overlegverslagen ondersteunen het optionele booleanveld
`records.reportItems[].isNewInMeeting`. Afwezig blijft afwezig bij import;
bestaande verslagen krijgen geen afgeleide nieuw-markeringen. Zie ADR-019.

## Status

Dit is het canonical operationele bestandscontract vanaf applicatieversie 1.2.0.
Beslissing: [ADR-011](decisions/ADR-011-json-portable-data-files.md).

## Bestand

- extensie: `.json`;
- encoding: UTF-8;
- MIME-type bij download: `application/json;charset=utf-8`;
- leesbaar formaat: twee spaties inspringing en afsluitende newline;
- bestandsnaam: `OLV_Projectopvolging_YYYY-MM-DD_HH-mm.json`.

Operationele bestanden worden niet in Git of de Pages-build opgenomen.

## Envelope

```json
{
  "format": "olv-projectopvolging",
  "schemaVersion": "1.4.0",
  "exportedAt": "2026-08-16T12:00:00.000Z",
  "appVersion": "1.2.0",
  "dataSetId": "00000000-0000-4000-8000-000000000001",
  "records": {
    "chapters": [],
    "clusters": [],
    "projects": [],
    "projectClusterHistory": [],
    "actors": [],
    "topics": [],
    "updates": [],
    "actions": [],
    "actionHistory": [],
    "evidence": [],
    "planning": [],
    "planningDependencies": [],
    "projectPhases": [],
    "milestones": [],
    "resources": [],
    "resourceAssignments": [],
    "budgets": [],
    "budgetMutations": [],
    "meetings": [],
    "meetingParticipants": [],
    "agendaItems": [],
    "reports": [],
    "reportItems": [],
    "config": [],
    "choiceLists": [],
    "log": []
  }
}
```

Bekende velden zijn strikt gevalideerd. Onbekende recordvelden blijven behouden.
Onbekende envelopevelden en collecties reizen mee als adaptermetadata. Iedere bekende collectie is verplicht, ook wanneer ze leeg is. `config`
bevat exact één record en diens `dataSetId` en `schemaVersion` moeten overeenkomen
met de envelope.

## Basistypes

- `UUID`: geldige UUID; nieuwe records krijgen v4;
- `LocalDate`: `YYYY-MM-DD`, zonder tijdzoneconversie;
- `DateTime`: ISO-8601 UTC-datetime;
- geld: safe integer cents, nooit floating point;
- percentages: getal van 0 tot en met 100;
- optioneel veld: property mag ontbreken; `null` is niet de conventie;
- audit: `createdAt`, `updatedAt`, `active` en optionele actor-GUIDs.

Menselijke tekst blijft ongewijzigd UTF-8, inclusief accenten. Bedragen worden
bijvoorbeeld als `123456` bewaard voor € 1.234,56.

## Collecties

De velden en enums volgen [domain-model.md](domain-model.md). De JSON-namen zijn
dezelfde camelCase-namen als de domeinrecords; er is geen afzonderlijke
kolommapping.

| JSON-collectie | Domeinrecord | Primaire relaties |
|---|---|---|
| `chapters` | Chapter | — |
| `clusters` | Cluster | `chapterId` |
| `projects` | Project | `chapterId`, optioneel `clusterId`, coordinator |
| `projectClusterHistory` | ProjectClusterHistory | project, cluster, auteur |
| `actors` | Actor | — |
| `topics` | Topic | exact één project of cluster |
| `updates` | Update | bronobject, auteur, optioneel overleg |
| `actions` | Action | bronobject, eigenaar, optioneel overleg |
| `actionHistory` | ActionHistory | actie, actor |
| `evidence` | Evidence | bronobject, optioneel actor |
| `planning` | PlanningEntry | project, optioneel topic |
| `planningDependencies` | PlanningDependency | twee planningentries |
| `projectPhases` | ProjectPhase | project, optioneel eigenaar/voorganger |
| `milestones` | Milestone | project, optioneel fase/eigenaar |
| `resources` | Resource | optioneel actor; ingebedde beschikbaarheidsuitzonderingen |
| `resourceAssignments` | ResourceAssignment | project, optioneel fase, resource of rol |
| `budgets` | BudgetRecord | project, optioneel topic/leverancier |
| `budgetMutations` | BudgetMutation | budgetrecord, auteur |
| `meetings` | Meeting | scope, optioneel bronoverleg, voorzitter, verslaggever |
| `meetingParticipants` | MeetingParticipant | overleg, actor |
| `agendaItems` | AgendaItem | overleg, bronobject historisch optioneel |
| `reports` | Report | overleg, auteur |
| `reportItems` | ReportItem | verslag, optioneel snapshotbron |
| `config` | Config | gedeelde werkruimte en planningsvoorkeuren |
| `choiceLists` | ChoiceList | — |
| `log` | LogEntry | optioneel bronobject |

Voor `projectClusterHistory` moeten project en cluster altijd blijven bestaan.
Een afgesloten koppeling mag naar een cluster in een voormalig hoofdstuk van
het project verwijzen. Alleen een open koppeling moet overeenkomen met de
huidige `clusterId` en het huidige hoofdstuk van het project. Daardoor blijft
historiek geldig wanneer een project tussen hoofdstukken migreert.
Scopevalidatie van actieve agendakoppelingen geldt voor conceptoverleggen.
Definitieve overlegagenda's blijven historische context en worden bij een latere
projectverplaatsing niet opnieuw tegen de actuele indeling afgekeurd.

## Validatie bij openen

De grens valideert in vaste volgorde:

1. bestandsextensie;
2. JSON-syntax;
3. formaatsignatuur en ondersteunde schemaversie;
4. strikte envelope en veldtypes;
5. unieke GUIDs over alle collecties;
6. referentiële integriteit;
7. domeininvarianten, waaronder cluster/hoofdstuk, topicouder, current update,
   actie-eigenaar, planningcycli, budget-topicproject, overlegscope en geldige
   vervolgrelaties tussen overleggen;
8. exact één Config-record en unieke keuzelijstsleutels.

Syntax-, structuur- en relatieproblemen zijn `Blocking`; het bestand wordt pas
actief na bevestiging en alleen als er geen blocking issues zijn. Ongeldige
financiële of relationele waarden worden nooit stilzwijgend aangepast.

## Opslaan en roundtrip

Voor download wordt de actuele domain state opnieuw relationeel gecontroleerd en
door hetzelfde Zod-schema gehaald. Afgeleide indices, filters en tijdelijke
formulierstate worden niet geschreven.

Portfolioweergaven zijn vanaf schema 1.3 onderdeel van `config[0].customization`.
De overige lokale werkruimtevoorkeuren — weergaven van andere pagina's,
recente/favoriete links en tabeldichtheid — blijven apparaatgebonden.
Zie [ADR-021](decisions/ADR-021-custom-fields-portfolio-views.md).

Verplicht regressiecontract:

```text
JSON openen
→ domain state
→ wijziging
→ JSON opslaan
→ JSON opnieuw openen
→ semantisch vergelijken
```

Dit contract omvat GUIDs, integer cents, booleans, lokale datums, Unicode,
optionele relaties, cluster-/actie-/budgethistoriek, vervolgoverleggen en
verslagsnapshots.

`Meeting.sourceMeetingId` is een optionele, achterwaarts compatibele relatie.
De adapter schrijft alleen de relatie; het opnieuw klaarzetten van open
agendapunten is applicatielogica en gebeurt uitsluitend bij het expliciet maken
van een vervolgoverleg.

## Nieuwe gegevensset

Een nieuwe set krijgt:

- een nieuwe stabiele `dataSetId`;
- exact één Config-record;
- geen vooraf ingevulde hoofdstukken;
- geen actoren of vooraf ingevulde keuzelijsten;
- lege overige collecties.

Hoofdstukken, clusters, actoren en keuzelijsten kunnen daarna via Instellingen of
de ondersteunde inline contextacties worden beheerd.

## Schemaversies en migratie

### Projectjournaal

De uniforme projectjournalentry introduceert geen nieuwe JSON-collectie en
vereist geen schema-upgrade. Updates, acties, beslissingen, planning en
agenda-items behouden hun bestaande recordvorm. Optionele `Evidence`-records met
`type` `DecisionRequest` of `JournalRelation` dragen aanvullende journalmetadata
als JSON in `description`. Ongeldige metadata wordt bij de projectie genegeerd
en verandert de bronrecords niet.

Ook `MeetingLink` en `JournalHistory` gebruiken deze bestaande
`Evidence`-collectie. Een entryspecifieke `MeetingLink` verwijst in metadata naar
`meetingId`, `agendaItemId` en `meetingDate`; het bestaande topicgebonden
`AgendaItem` blijft het agendapunt. Overlegverwerking maakt dus geen aparte
notitie of verslaginvoer. Er ontstaat geen `entries`- of
`meetingLinks`-collectie en dus geen tweede source of truth. Zie
[ADR-014](decisions/ADR-014-continuous-project-journal.md).

`JournalCompletion` gebruikt eveneens de bestaande `evidence`-collectie en
verwijst naar een `Update`. Daardoor kan een update worden afgesloten en
heropend zonder extra collectie, schemawijziging of verlies van de brontekst.

De huidige schemawaarde is `1.4.0`. Schema `1.0.0` wordt expliciet gemigreerd:
de vier nieuwe planningcollecties worden leeg toegevoegd en de envelope en
Config krijgen versie `1.4.0`. Bestaande `PlanningEntry`-records en
`PlanningDependency`-records blijven ongewijzigd in hun oorspronkelijke
collecties, zodat oudere mijlpalen en vrije planningitems bewerkbaar en
verliesloos blijven. Schema `1.1.0` wordt eveneens expliciet gemigreerd:
resources krijgen `weeklyCapacityHours = capacityFte × 40` en een lege
`availabilityExceptions`-lijst. Andere onbekende versies worden geblokkeerd.

Een toekomstige wijziging moet:

1. de schemaversie verhogen;
2. een expliciete, geteste migratiefunctie toevoegen;
3. de originele input ongewijzigd laten;
4. roundtripfixtures voor oud en nieuw schema opnemen;
5. dit contract en een ADR bijwerken.

Een IndexedDB v1-snapshot uit de voormalige Excelperiode kan alleen als lokale
domain records worden hersteld en moet vervolgens als JSON worden opgeslagen.
Operationele Excel-import en -export maken geen deel meer uit van dit contract.

## Optionele projectomvang

`Project.size` bevat optioneel `XS`, `S`, `M`, `L`, `XL` of `XXL`. Ontbreken
betekent dat het project nog niet is ingeschaald. Het veld is achterwaarts
compatibel binnen schema 1.0.0, 1.1.0 en 1.2.0; oude bestanden worden bij openen
expliciet gemigreerd.

## Eigen velden en portfolioweergaven (schema 1.3)

`config[0].customization` is optioneel en bevat:

- `fields`: definities met `id`, `entity`, `name`, `type`, `description`,
  `required`, `showInDetail`, `availableInPortfolio`, `options`, `order`, `archived`;
- `portfolioViews`: weergaven met `id`, `name`, `columns`, `filters`,
  `customFilters`, `sortBy`, `sortDirection`, `grouping`;
- `selectedPortfolioViewId?`: verwijzing naar een opgeslagen weergave.

`entity` is `groups`, `projects`, `topics`, `clusters`, `chapters`, `actors`, `actions` of
`meetings`. De overeenkomstige records ondersteunen `customFields?` met UUID
veldsleutels en een string, eindig number of boolean als waarde. Typen zijn
`text`, `number`, `date`, `boolean` en `choice`; datums en keuzes worden ook
inhoudelijk gecontroleerd. Afwezige waarden blijven afwezig; null is ongeldig.

De uitbreiding `groups` in schema 1.3 geldt voor groepen in zowel `chapters` als `clusters`. De waarde blijft op het oorspronkelijke record staan. Oudere velden met een van beide collectienamen blijven alleen op die collectie van toepassing. Veldnamen moeten uniek blijven binnen elk overlappend bereik. Een oudere appversie kan een bestand met een nieuw gedeeld groepsveld weigeren. Werk daarom alle clients bij voor je zo'n veld toevoegt.

De sleutel `topics[].context` blijft aanwezig. Een lege string betekent dat er geen context is ingevuld. Het journaal vult daar geen kopie van de titel meer in.

Een eigen portfoliokolom heet `custom:<veld-UUID>`. Een eigen filter gebruikt
het veld-UUID als sleutel en tekst als waarde. Sortering is `asc` of `desc`;
groepering is `hierarchy` of `none`. Een weergave bevat minstens één unieke,
bekende kolom. Definities en waarden van gearchiveerde velden blijven bewaard.
Verplichte nieuwe velden maken bestaande records zonder waarde niet corrupt.

Schema 1.2 wordt expliciet naar 1.3 gemigreerd: alleen envelope- en
Config-schemaversie wijzigen. Nieuwe configuratie is optioneel; er worden geen
waarden geraden. Berekende velden en formules zijn niet ondersteund.

### Projectjournaal en foto's (ADR 022)

De bestaande evidencecollectie bevat drie optionele typen.

- JournalLayout verwijst naar Project. De beschrijving bevat JSON met
  order en pins als UUID-lijsten. Onleesbare voorkeuren vallen terug op de
  normale volgorde.
- JournalMove verwijst naar Project. De beschrijving bevat from, to en ids.
  Een bestemming gelijk aan het project-ID betekent T-000.
- JournalPhoto verwijst naar Update, Action of Evidence (vraag of document).
  De beschrijving bevat een JPEG als data-URL met maximaal 1.600.000 tekens.
  Nieuwe foto's worden naar maximaal 1440 pixels aan de langste zijde geschaald.

DecisionRequest ondersteunt ook rechtstreeks Project. Bestaande koppelingen
via Update, Action en Topic blijven geldig. Oudere appversies tonen de nieuwe
projectvragen, foto's en volgorde mogelijk niet. Gebruik dezelfde recente
appversie voor de hele ploeg. De envelope en verplichte velden blijven gelijk.

## Overlegreeksen volgens ADR 023

Optionele velden op `meetings[]` zijn `cadence` (`week`, `fortnight`, `month`) en `nextAgenda` (lijst met `id`, `objectType` Project of Topic, `objectId`, `title` en optionele `reason`). De bron moet binnen de scope passen en mag maar eenmaal voorkomen in dezelfde wachtrij. De reeks volgt `sourceMeetingId`. Ontbrekende frequentie betekent eenmalig. Import maakt geen reeksen op basis van titels aan.

## Overleg en verslagselectie (ADR 024)

Optionele velden binnen de bestaande JSON-versie. Projecten kunnen `systemInbox` dragen voor één actief P-000. Agendapunten ondersteunen `section`, `purpose`, `minutes` (0 tot 1440) en `recurring`. Overleg bewaart desgewenst `agendaVersions`, `followActions`, `ignoreActions`, `includedEntries`, `omittedEntries`, `edits`, `outcomes`, `endedAt` en `reportStyle`. De selecties bevatten bron-ID's. Een bron mag niet tegelijk in beide lijsten van hetzelfde paar staan. Een verslagregel kan `entryId` naar een update, vraag of actie bevatten. Bestaande definitieve snapshots zonder bron blijven leesbaar. Oudere concepten kunnen eenmalig actualisatie vragen.

## Dossieromzettingen

De bestaande evidencecollectie bevat na bevestiging een record van type `TopicToProject` of `ProjectToTopic` op het bronproject. De beschrijving bevat JSON met `topicId`, `destination`, `topics` (oude ID's en codes) en `changedCodes`. De verwijzing volgt de actuele projectouder van het topic. Oudere bestanden zonder deze records blijven bruikbaar. Zie ADR 025.

Bij een rechtstreekse samenvoeging registreert `ProjectMerge` de bestemming, de oorspronkelijke topiccodes en de hernummeringen op de afgesloten bron. Er ontstaat geen extra topic. De twee dossiers behouden hun eigen veldwaarden.

## Groepsstructuur

Hoofdstukken en clusters ondersteunen een optionele parentGroupId (UUID of null). Null plaatst de groep op het hoogste niveau. Zonder deze eigenschap staat een hoofdstuk bovenaan en volgt een cluster zijn chapterId. Nieuwe vrije groepen worden als hoofdstuk opgeslagen. De bestaande projectverwijzingen chapterId en clusterId blijven behouden.

Een tak bevat maximaal zes groepen, exclusief het project. Ontbrekende ouders, cycli en actieve groepen onder gearchiveerde ouders zijn ongeldig. De technische groep H-000 blijft verborgen in de boom.

Projecten kunnen een optionele structureOrder hebben (niet-negatief geheel getal). De boom en het diagram sorteren deze samen met de volgorde van de groepen binnen dezelfde tak. Zonder expliciete positie komen projecten na de genummerde items. De sorteervolgorde van de portfoliotabel blijft onafhankelijk.

Bij verplaatsing van een tak volgt de interne `chapterId` van gekoppelde clusters en projecten de dichtstbijzijnde bovenliggende groep van type Chapter. Zonder zo’n groep gebruikt de app H-000. Bij archivering herstelt de app ook verouderde verwijzingen naar de te archiveren groep. Project-ID’s, cluster-ID’s en de bestaande groepshistoriek blijven behouden.

## Instellingen per gegevensset

Een actor kan een optionele lijst `teams` met namen van 1 tot 80 tekens bevatten. De editor scheidt namen met een puntkomma en verwijdert dubbele namen per actor. Een ontbrekende lijst betekent dat de actor geen team heeft. Teamnamen zijn hoofdletterongevoelig bij groeperen. De persoonlijke periode van Mijn werk blijft lokaal per gebruiker en gegevensset.

De controle accepteert een bestaande inactieve eigenaar bij historisch werk volgens [ADR 040](decisions/ADR-040-actoren-en-overdracht.md). Een onbekende actor blijft een fout. Nieuwe overdrachten vereisen een gekozen actieve gebruiker en bewaren in de actiehistoriek de toenmalige namen als tekst en de uitvoerder als actor-ID. Bestaande historiek blijft ongewijzigd.

Nieuwe bestanden starten zonder actoren en zonder suggesties in choiceLists. Bestaande bestanden behouden hun gegevens. De optionele config-velden planningZoom (week, month, quarter, year) en capacityStep (week, month) bepalen de startweergave. Bij afwezigheid gelden kwartaal en week. Een expliciete tijdschaal in een link heeft voorrang.

## Werkruimte en persoonlijke identiteit

Het optionele object `config[0].workspace` bevat vier tekstvelden. Lege waarden zijn toegestaan. De velden `name`, `organization` en `description` hebben een maximale lengte van respectievelijk 100, 120 en 500 tekens. De basisnaam `filePrefix` mag maximaal 80 tekens bevatten, met letters, cijfers, spaties, underscores en koppeltekens. De app voegt datum, tijd en extensie toe. Een lege basisnaam gebruikt `OLV_Projectopvolging`.

Het vroegere veld `currentActorId` blijft leesbaar voor oudere JSON-bestanden. De app negeert de keuze bij het openen en laat deze weg bij export. De actorrecords en alle historische verwijzingen blijven in het bestand. Zie [ADR 030](decisions/ADR-030-persoonlijke-actor.md).

## Projectvelden in schema 1.3

Het optionele object `config[0].customization.projectFields` bevat twee lijsten.

- `order` is de volgorde van de projectfiche. Elk element is een ingebouwde projectveldsleutel of de UUID van een eigen projectveld. Geen dubbele sleutels. Nieuwe velden die nog geen plaats hebben volgen achteraan.
- `rules` bevat maximaal één regel per ingebouwde sleutel met de booleans `showInDetail`, `required`, `availableInPortfolio` en `strict`. Ondersteunde sleutels zijn `description`, `phase`, `coordinatorActorId`, `site`, `location`, `department`, `startDate`, `plannedEndDate`, `actualEndDate`, `progressPercent`, `size` en `documentsUrl`. Een verplicht veld is zichtbaar. Zonder regel is een ingebouwd veld zichtbaar en beschikbaar, optioneel en vrij van een nieuwe lijstbeperking.

De opties staan in de bestaande collectie `choiceLists`. Alleen `phase` (lijstsleutel `project-phase`), `site`, `location` en `department` kunnen een vaste lijst krijgen. Met `strict` is minstens één actieve keuze vereist. Een bestaande afwijkende tekst mag ongewijzigd blijven. Eigen velden behouden hun definitie in `customization.fields`.

Een bestand zonder deze uitbreiding krijgt geen extra sleutels door het openen. Oudere builds met een strikt configuratieschema kunnen een bestand met `projectFields` weigeren. Werk alle clients bij voor je de configuratie deelt.

## Opvolgdatum van een actie in schema 1.4

Een actie kan een optionele kalenderdatum `followUpDate` bevatten, in de vorm
`YYYY-MM-DD`. Bij wissen vervalt de sleutel. Een ongeldige datum blokkeert de
import. Bij een wijziging bevat `actionHistory` de veldnaam `followUpDate`.

De migratie uit 1.3 wijzigt alleen de versies van het bestand en het configuratierecord.
Een actie zonder opvolgdatum behoudt haar bestaande deadline en krijgt geen
afgeleide datum. De invoer blijft intact. Nieuwe downloads gebruiken 1.4.0.
Werk alle clients bij voordat je een nieuw bestand deelt. De dagkeuze blijft
lokaal. Zie [ADR 036](decisions/ADR-036-actieopvolging.md).

## Oude projectfiche verwijderen na samenvoegen

Na expliciete bevestiging verhuist het bestaande bewijsstuk van type `ProjectMerge` naar het behouden project. In de beschrijving bevat `archivedSource` de afgesloten fiche in `project` en de oude groepshistoriek in `history`. Die momentopname maakt geen nieuwe actieve groepskoppeling. Andere verwijzingen blokkeren verwijdering. Dezelfde regel geldt voor eerder samengevoegde dossiers.

### Inactieve standaardvelden

De optionele lijst `customization.inactiveFields` bevat per object en veld één instelling met `entity`, `key` en `mode` (archived of removed). Zonder vermelding is een standaardveld actief. Alleen expliciet ondersteunde combinaties zijn geldig. Een verwijderd standaardveld houdt voor verplichte technische waarden de lege tekst of de prioriteit Normaal. Gebruik de bijgewerkte app om een bestand met deze instelling te openen.

## Benamingen in het journaal

Het optionele object `config[0].customization.journalLabels` bevat de vier presentatienamen voor `update`, `action`, `decision_request` en `decision`. Elke naam bevat één regel van 1 tot 28 tekens. Ze zijn uniek zonder onderscheid tussen hoofdletters en kleine letters. Document, Topics en Alle soorten blijven voorbehouden. Bij herstel van de standaardnamen vervalt het object. Bestaande bestanden zonder dit veld blijven leesbaar.

De optionele lijst `config[0].customization.journalVariants` bevat per eigen soort een unieke `id` (UUID), `label`, `base` en `archived` (boolean). De naamregels gelden samen voor alle namen, ook bij archivering. De basis gebruikt een van de vier sleutels van `journalLabels`.

De optionele sleutel `journalKindId` op een actie, update of beslisvraag verwijst naar zo'n soort met overeenstemmende basis. Een beslissing is een update van type `Beslissing`. Een beslisvraag is een evidence-record van type `DecisionRequest`. Voor een systeemsoort ontbreekt de verwijzing. Tekstopmaak blijft deel van de bestaande tekstwaarde. Open bestanden met eigen soorten in de bijgewerkte app.

De bestaande MeetingLink bevat bij het rechtstreeks agenderen van een bijdrage de overleg-ID, de agendapunt-ID en status `scheduled`. Bijdragen die tijdens het overleg gemaakt worden behouden `discussed`. De JSON-versie blijft gelijk.

## Veldgroepen en actortypes

Binnen `records.config[0].customization` zijn twee lijsten optioneel.

- `fieldGroups` bevat per groep `id` (UUID), `entity` en `name`. De lijstvolgorde bepaalt de weergave. Een eigen veld kan met `groupId` naar een groep van hetzelfde objecttype verwijzen. Een groep voor `groups` mag ook oudere velden van `chapters` en `clusters` bevatten.
- `actorTypes` bevat paren `key` en `label`. De zeven oorspronkelijke sleutels blijven aanwezig. Toevoegingen krijgen een UUID. Elke waarde van `records.actors[].type` moet als sleutel voorkomen. Bij afwezigheid van de lijst gelden de zeven oorspronkelijke sleutels en namen.

Namen zijn 1 tot 80 tekens lang en mogen binnen hun lijst of objecttype niet dubbel voorkomen, ook niet met andere hoofdletters. Bestaande bestanden kunnen de nieuwe instellingen weglaten. De gebruikelijke download neemt ze mee. Oudere versies van de app kunnen bestanden met deze uitbreidingen weigeren.

### Journaaldatum

Topic en Action kunnen een optionele `journalDate` (YYYY-MM-DD) bevatten. Zonder deze waarde geldt voor acties de gekoppelde overlegdatum indien beschikbaar, anders de aanmaakdatum. Updates en beslissingsvragen gebruiken hun bestaande `date`.

### Extra overleg binnen een reeks

Het optionele booleaanse veld `meetings[].extraSession` markeert een ingevoegd extra overleg. Ontbreekt het veld, dan geldt het bestaande gedrag voor een regulier overleg. De chronologische koppeling blijft `sourceMeetingId`. Nummer en titel bepalen de koppeling niet. Oudere exports bevatten geen betrouwbare aanduiding voor vroeger ingevoegde extra momenten. Deze worden daarom niet automatisch heringedeeld.

### Overleg en verslaggeving (ronde 3)

- Een deelnemer kan `excused` hebben. Bij aanwezigheid wordt deze vlag gewist.
- `meetings[].reviews` is optioneel. Elke beoordeling verwijst via `reportId` naar één definitieve of gereviseerde versie uit een eerder overleg in dezelfde keten. `decision` bewaart de behandeling. `comments` bevat tekst met optioneel een `itemId` uit die versie. Een rechtzetting werkt de bron bij en bewaart de oude en nieuwe waarde in de correctiehistoriek.
- `completionHistoryIds` verwijst naar de statuswijzigingen naar Afgerond via Afvinken in dit overleg. De afwerkingsdatum is de overlegdatum, begrensd tot vandaag. De wijzigingshistoriek bewaart het echte registratiemoment.
- Nieuwe verslagen gebruiken vier opeenvolgende rapportitems van type Rubriek als hoofdstuktitels, telkens gevolgd door hun inhoud. Definitieve oudere versies behouden hun opgeslagen indeling. Bij import worden geen eerdere goedkeuringen of afvinkmomenten verondersteld.

## Versiecontrole vóór migratie

JSON-import en versie-2-herstel ondersteunen schema 1.0, 1.1, 1.2, 1.3 en 1.4.
De bestandskop en het Config-record moeten vóór migratie dezelfde versie dragen.
Een afwijking wordt niet stilzwijgend overschreven. Onbekende versies blijven
geblokkeerd; onbekende uitbreidingsvelden blijven behouden. Migratie naar 1.4
voegt geen opvolgdatum afgeleid van een deadline toe. Zie ADR 044.
