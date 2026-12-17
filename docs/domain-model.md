# Domeinmodel — OLV Projectopvolging

Verslagitems kunnen `isNewInMeeting?: boolean` bevatten. Deze optionele
snapshotwaarde bewaart welke inhoud tijdens het bronoverleg nieuw werd opgenomen.
Zie ADR-019 voor agendaordening en de relatie `MeetingTopicCreation`.

## Structuur

```text
Hoofdstuk
└─ Cluster
   ├─ Clustertopic
   └─ Project
      ├─ Projecttopic
      ├─ Updates / beslissingen
      ├─ Acties
      ├─ Planning
      ├─ Budget
      └─ Overleg
```

Project mag zonder cluster bestaan.

Alle persistente records worden als arrays in het JSON-datacontract bewaard;
Maps en aggregaties zijn afgeleide runtime-indices.

## Hoofdstuk

- id;
- code;
- title;
- order;
- status;
- audit.

Nieuwe gegevenssets starten zonder vooraf ingevulde groepen. Het technische
hoofdstuk `H-000` ontstaat zodra een project zonder groep opslag nodig heeft.
De groepskeuze verbergt dit hoofdstuk. De zichtbare indeling volgt
`parentGroupId` tot maximaal zes niveaus. Bij een cluster zonder expliciete
ouder geldt het bijbehorende hoofdstuk als ouder. Zie ADR-034.

## Cluster

- id;
- chapterId;
- code;
- title;
- description;
- status;
- currentUpdateId?;
- order;
- audit.

## Project

- id;
- chapterId;
- clusterId?;
- code;
- title;
- description;
- status;
- phase;
- site?;
- location?;
- department?;
- coordinatorActorId?;
- startDate?;
- plannedEndDate?;
- actualEndDate?;
- progressPercent?;
- size?: `XS | S | M | L | XL | XXL`;
- currentUpdateId?;
- documentsUrl?;
- audit.

Status:

- Idee;
- Voorbereiding;
- Studie;
- Aanbesteding;
- Uitvoering;
- Oplevering;
- On hold;
- Afgesloten;
- Geannuleerd.

## ProjectClusterHistory

- id;
- projectId;
- clusterId;
- validFrom;
- validTo?;
- reason?;
- authorActorId?;
- audit.

Maximaal één open koppeling per project.

Mutatieregels in fase 3:

- een nieuw project met cluster krijgt één open historiekrecord;
- een project zonder cluster krijgt geen vervangend of fictief clusterrecord;
- bij clusterwijziging worden bestaande open koppelingen gesloten en wordt één
  nieuwe open koppeling gemaakt;
  - bij verwijderen van de cluster wordt de open koppeling gesloten zonder een
    record voor "Zonder cluster" te maken;
  - een project mag naar een ander hoofdstuk en naar een cluster binnen dat
    hoofdstuk migreren; afgesloten historiek blijft daarbij naar de voormalige
    cluster en dus eventueel naar het voormalige hoofdstuk verwijzen;
  - alleen de open historiekkoppeling moet overeenkomen met het huidige
    `project.clusterId` en met het huidige hoofdstuk van het project;
  - een verplaatsing is geblokkeerd zolang het project of een projectgebonden
    bronrecord op een actief conceptoverleg met de oude hoofdstuk- of
    clusterscope staat;
  - definitieve overlegagenda's blijven historische snapshots en worden niet
    ongeldig wanneer het project later van hoofdstuk of cluster verandert;
  - project-ID en bestaande historiekrecords blijven behouden bij bewerken.

## Actor

Een persoon kan lid zijn van meerdere teams. De optionele lijst `teams` bevat namen die binnen het gegevensbestand worden gebruikt voor zoeken en filteren. Actor-ID’s blijven de basis van alle koppelingen. Bij overdracht blijven auteurs, feitelijke aanwezigheden en afgesloten of definitieve overleggen aan de oorspronkelijke actor gekoppeld. De inactieve fiche blijft bestaan zolang er nog verwijzingen zijn. Open werk gaat naar de opvolger. De projectcoördinator, topic- en actie-eigenaars en verantwoordelijken in Planning blijven op afgesloten werk bewaard. Een gemiste mijlpaal vraagt nog opvolging. Zie [ADR 040](decisions/ADR-040-actoren-en-overdracht.md).

- teams? als lijst van namen
- id;
- type;
- displayName;
- email?;
- organization?;
- role?;
- active;
- audit.

## Config

- id;
- schemaVersion;
- dataSetId;
- createdAt;
- appVersion;
- defaultCurrency;
- workspace? met naam, organisatie, omschrijving en basisnaam voor downloads
- currentActorId? alleen tijdens de sessie
- audit.

Er bestaat exact één Config-record per gegevensset. `dataSetId` is stabiel over
opslaan en opnieuw openen en is onafhankelijk van de gedownloade bestandsnaam.

## ChoiceList

- id;
- listKey;
- valueKey;
- label;
- order;
- system;
- active;
- audit.

De combinatie `listKey + valueKey` is uniek. Keuzelijsten leveren suggesties;
bestaande vrije tekst blijft geldig waar het domein dat toestaat.

## Topic

- id;
- parentType: `Project | Cluster`;
- projectId?;
- clusterId?;
- code;
- title;
- context (vrije tekst, mag leeg zijn)
- ownerActorId?;
- priority;
- status;
- order;
- currentUpdateId?;
- audit.

Topic bevat geen dubbele planningdatums; timing zit in `PlanningEntry`.

Mutatieregels in fase 4:

- een nieuw topic krijgt een stabiele UUID v4 en exact één bestaande project-
  of clusterouder;
- bij een open topic verwijst een ingevulde eigenaar naar een actieve actor. Een afgesloten of geannuleerd topic mag zijn historische eigenaar behouden.
- statusovergangen behouden hetzelfde topicrecord en ondersteunen `Open`,
  `Afgesloten`, `Geannuleerd` en heropenen naar `Open`;
- een journaalbijdrage is append-only: bestaande updates en beslissingen worden
  niet overschreven of verwijderd;
- `currentUpdateId` is leeg of verwijst naar precies één actieve update waarvan
  `objectType = Topic` en `objectId` gelijk is aan het topic-ID;
- een gewone update kan bij opslaan als actuele stand worden gemarkeerd; een
  beslissing blijft standaard een afzonderlijke journaalbijdrage.

## Update

### Uniforme journalentry

Binnen de project-UX is `JournalEntry` een application-level discriminated
union met de types `update`, `action`, `decision_request` en `decision`. De
persistente bron blijft:

- `update` → `Update` met type `Update`;
- `decision` → `Update` met type `Beslissing`;
- `action` → `Action`;
- `decision_request` → `Evidence` met type `DecisionRequest`.

Een typewissel archiveert de vorige representatie, activeert met een nieuwe UUID
de nieuwe representatie en registreert de overgang als `JournalHistory`-
evidence. Het oorspronkelijke `createdAt` blijft behouden. Een afgeleide actie
of een nieuw opvolgtopic bewaart de bronrelatie als getypeerd `Evidence`-record.
Een beslissingsvraag is eveneens getypeerde evidence met status `pending`,
`decided` of `cancelled`; de beslissing zelf blijft een gewone journalentry.
Een gewone update kan daarnaast worden afgesloten. Dat wijzigt of archiveert de
`Update` niet: een `Evidence` met type `JournalCompletion` verwijst naar het
update-ID. Heropenen deactiveert deze markering en schrijft een historiekregel.

- id;
- objectType;
- objectId;
- meetingId?;
- type;
- date;
- authorActorId;
- text;
- audit.

Types:

- Update;
- Beslissing;
- Projectstatus;
- Clusterstatus;
- Notitie;
- Overlegbijdrage;
- Planningwijziging;
- Budgetwijziging.

De snelle fase-4-invoer ondersteunt op topicniveau `Update`, `Notitie`,
`Overlegbijdrage` en `Beslissing`. De overige types blijven importeerbaar en
zichtbaar in het gecombineerde projectjournaal.

Bij nieuwe invoer verwijst `authorActorId` naar een actieve actor. De gebruiker
kan de auteur expliciet kiezen of inline een actor toevoegen. Wanneer een actieve
huidige actor is ingesteld, blijft die de auditactor (`createdByActorId` en
`updatedByActorId`); de gekozen auteur kan daarvan verschillen. Zonder huidige
actor wordt de gekozen auteur ook als auditactor gebruikt. Historische updates
met een later gedeactiveerde auteur blijven geldig en zichtbaar.

Een projecttopic krijgt bij creatie een code `T-###`. Het volgende nummer is
één hoger dan het hoogste ooit gebruikte projectgebonden topicnummer, inclusief
inactieve topics. Bestaande `TOP-###`-codes blijven importeerbaar en worden in
het Journaal als `T-###` gepresenteerd.

## Action

- id;
- objectType;
- objectId;
- sourceMeetingId?;
- code;
- title;
- description?;
- ownerActorId;
- deadline?
- followUpDate?
- status;
- priority;
- completedAt?;
- audit.

Regels:

- `objectType` en `objectId` verwijzen samen naar een bestaand Project, Cluster,
  Topic of Meeting;
- open acties vereisen een actieve eigenaar. Afgeronde en geannuleerde acties behouden hun historische eigenaar.
- deadline en opvolgdatum zijn onafhankelijke, optionele kalenderdatums. De opvolgdatum stuurt de persoonlijke opvolging. De afgesproken deadline bepaalt of een actie te laat is.
- status `Afgerond` vereist `completedAt`;
- iedere andere status heeft geen `completedAt`;
- heropenen wist de afronddatum;
- `Geannuleerd` behoudt het record en is geen delete;
- achterstallig wordt afgeleid als `deadline < vandaag` bij een status anders
  dan `Afgerond` of `Geannuleerd`.

Statussen:

- Open;
- Bezig;
- Wacht op derde;
- Wacht op beslissing;
- Afgerond;
- Geannuleerd.

## ActionHistory

- id;
- actionId;
- changedAt;
- changedByActorId;
- field;
- previousValue?;
- newValue?;
- reason?;
- audit.

Wijzigingen aan eigenaar, deadline, opvolgdatum, status en prioriteit maken elk een apart,
append-only historierecord. Afronden en heropenen overschrijven bestaande
historiek niet.

## Evidence

- id;
- objectType;
- objectId;
- type;
- title;
- description?;
- urlOrReference?;
- date?;
- authorActorId?;
- audit.

## PlanningEntry

- id;
- projectId;
- topicId?;
- kind: `Topic | Milestone | Custom`;
- title;
- startDate?;
- plannedEndDate;
- actualEndDate?;
- progressPercent?;
- status;
- isMilestone;
- order;
- audit.

Regels:

- ieder item hoort bij één project;
- topicId is optioneel;
- topic hoort bij hetzelfde project;
- per topic maximaal één primaire entry;
- milestone heeft één datum;
- topic zonder entry verschijnt niet in Gantt.

## PlanningDependency

- id;
- predecessorPlanningId;
- successorPlanningId;
- type: `FinishToStart`;
- audit.

Geen self-link en geen cyclus.

## Uitgebreide fasering en resources

Schema 1.1 voegt vier optionele planningcollecties toe naast de bestaande
`PlanningEntry`-records. Bestaande topicplanning, vrije planningitems en
mijlpalen blijven geldig en worden bij migratie niet automatisch verplaatst.

### ProjectPhase

- projectId;
- name;
- startDate en endDate;
- status en progressPercent;
- ownerActorId?;
- intensity: `Laag | Normaal | Hoog | Piek`;
- dependsOnPhaseId?;
- order.

Een voorganger is een andere fase van hetzelfde project en faseafhankelijkheden
zijn acyclisch.

### Milestone

- projectId;
- phaseId?;
- name en date;
- status: `Gepland | Behaald | Gemist | Geannuleerd`;
- ownerActorId?.

### Resource en ResourceAssignment

Een resource beschrijft een persoon, rol, team, externe partij, ruimte of
uitrusting met totale en voor projecten beschikbare VTE-capaciteit. Schema 1.2
voegt een standaard `weeklyCapacityHours` en ingebedde, auditbare
`availabilityExceptions` toe. Een uitzondering bevat een periode, reden en het
resterende beschikbaarheidspercentage. Een actieve actor kan aan maximaal één
actieve personeelsasset gekoppeld zijn. Een
`ResourceAssignment` koppelt precies één resource of rol aan een project en
optioneel een fase, met een geldige periode en niet-negatieve inzet in VTE,
uren, totaalvolume of indicatieve inzet.

Fase-6-mutatieregels:

- een `PlanningEntry` met `topicId` heeft `kind = Topic`, hoort bij hetzelfde
  project en is de enige actieve primaire entry voor dat topic;
- een topicmoment mag als mijlpaal worden weergegeven zonder het topicrecord
  met datumvelden uit te breiden;
- een mijlpaal heeft geen `startDate` en alleen 0 of 100 procent voortgang;
- een periode vereist `startDate`, `plannedEndDate >= startDate` en voortgang
  tussen 0 en 100;
- vertraging is afgeleid uit `vandaag > plannedEndDate` voor niet-afgeronde en
  niet-geannuleerde items en wijzigt de opgeslagen status nooit;
- een dependency is alleen `FinishToStart`, blijft binnen één project en mag
  geen duplicaat, self-link of cyclus vormen;
- projectvoortgang blijft het handmatig beheerde veld op `Project` en wordt
  nooit uit topicvoortgang gemiddeld.

De globale planningssamenvatting is afgeleid uit het gefilterde portfoliomodel:

- planningdekking telt een project met een projectdatum of minstens één zichtbaar
  actief planningitem;
- planningitems en mijlpalen worden als records geteld, zonder projectrecords
  dubbel mee te tellen;
- aandacht telt elk item maximaal één keer bij status `Risico`, `Vertraagd` of
  een afgeleide overschreden einddatum;
- de zichtbare periode is de vroegste tot laatste project- of planningdatum.

## BudgetRecord

- id;
- projectId;
- topicId?;
- category;
- type;
- description;
- amountCents;
- date;
- status;
- reference?;
- supplierActorId?;
- audit.

Types:

- Goedgekeurd budget;
- Raming;
- Contract;
- Bestelling;
- Factuur;
- Betaling;
- Meerwerk;
- Minwerk;
- Contingentie;
- Correctie.

## BudgetMutation

- id;
- budgetRecordId;
- changeType;
- deltaCents?;
- previousAmountCents?;
- newAmountCents?;
- reason;
- date;
- authorActorId;
- audit.

Fase-7-mutatieregels:

- ieder budgetrecord heeft exact één bestaand `projectId`;
- een optioneel topic is een projectdimensie en hoort bij hetzelfde project;
- bedragen zijn niet-negatieve, gehele cents;
- meer- en minwerk worden positief opgeslagen; alleen de typebetekenis bepaalt
  respectievelijk `+` en `-` in de netto meer/minwerkanalyse;
- een ingevulde leverancier verwijst bij nieuwe invoer naar een actieve actor;
- een nieuw record, inclusief type `Correctie`, is een nieuw financieel feit;
- een foutcorrectie op een bestaand bedrag vereist een actieve huidige actor,
  reden en afwijkend nieuw bedrag en maakt één append-only `BudgetMutation`;
- de mutatiedelta is exact `newAmountCents - previousAmountCents`;
- ontbrekende businessregels voor kernaggregaties worden expliciet als
  onbeschikbaar gemodelleerd en niet geïmproviseerd.

## Meeting

- id;
- sourceMeetingId?;
- type;
- scopeType;
- scopeId?;
- number?;
- title;
- date;
- chairActorId?;
- reporterActorId?;
- status;
- nextMeetingDate?;
- audit.

Scope:

- Portfolio;
- Hoofdstuk;
- Cluster;
- Project.

Invarianten:

- `Portfolio` heeft geen `scopeId`;
- `Hoofdstuk`, `Cluster` en `Project` hebben exact één bestaand `scopeId` van
  het overeenkomstige type;
- bij een open overleg vereisen de voorzitter, verslaggever en uitgenodigde deelnemers een actieve fiche. Aanwezigheden en afgesloten overleggen behouden de oorspronkelijke actor.
- status is `Concept` of `Definitief`;
- `sourceMeetingId` verwijst, indien gevuld, naar een ander actief overleg met
  exact dezelfde scope;
- per overleg kan de app één actief vervolg aanmaken met een strikt latere datum
- een ingevuld nummer moet bij opslaan vrij zijn binnen de gekoppelde reeks
- vaste punten, doorgeschoven punten en de wachtrij leveren per bron één nieuw
  agendapunt met een eigen ID en status `Te bespreken` op
- alleen open acties kunnen mee en interne notities blijven bij de bron
- deelnemers en basisvelden worden in het vervolgformulier vooringevuld, maar
  pas bij expliciete save opgeslagen;
- een definitief overleg blijft historisch beschikbaar en inhoudelijke
  mutaties vereisen een nieuwe verslagrevisie.

## MeetingParticipant

- id;
- meetingId;
- actorId;
- role?;
- attended?;
- audit.

De combinatie `meetingId` + `actorId` is uniek. Aanwezigheid wordt tijdens de
verwerking geregistreerd; personen worden niet als vrije tekst gedupliceerd.

## AgendaItem

- id;
- meetingId;
- order;
- objectType?;
- objectId?;
- title;
- reason?;
- notes?;
- discussionStatus;
- audit.

Nieuwe of bewerkte agendapunten verwijzen naar een project, topic of open actie
binnen de overlegscope. Historisch geïmporteerde vrije of anders gekoppelde
punten blijven leesbaar omdat de bronvelden optioneel zijn, maar kunnen niet als
nieuw los punt worden opgeslagen. De volgorde is expliciet en uniek gemaakt
door de applicatieservice. Bespreekstatus is `Te bespreken`, `Besproken`,
`Doorgeschoven`, `Ter info` of `Geannuleerd`.

Een actief bronrecord kan per overleg maximaal één actief gekoppeld agendapunt
hebben. Vanuit een project- of topicdossier worden alleen toekomstige actieve
conceptoverleggen met een passende scope als nieuwe keuze aangeboden. Eerdere of
definitieve koppelingen blijven zichtbaar als historiek, maar zijn niet opnieuw
selecteerbaar. De contextuele invoer bewaart een optionele bespreekreden op het
agendapunt en muteert pas bij `Op agenda plaatsen`.

## Report

Nieuwe of bewerkte `AgendaItem`-records verwijzen in de applicatieservice naar
precies één bestaand `Project` of `Topic` binnen de overlegscope. Historisch
geïmporteerde vrije of anders gekoppelde punten blijven leesbaar omdat de
bronvelden in het JSON-schema optioneel blijven, maar moeten vóór inhoudelijke
bewerking opnieuw worden gekoppeld. Een aanleiding blijft tekst op het
brongebonden agendapunt en wordt geen los domeinrecord.

De inline composer schrijft zonder voorafgaande typeselectie exact één bestaand
projectjournaalobject: `Update`, `Update` met type `Beslissing`, `Action` of
`Evidence` met type `DecisionRequest`. Slashcommando's bepalen optioneel het
type. Het bronrecord krijgt de vergadering als native koppeling waar die al in
het domein bestaat; een `MeetingLink` bewaart daarnaast `meetingId`,
`agendaItemId` en `meetingDate`. Een lege composer schrijft niets.

- id;
- meetingId;
- version;
- status;
- draftDate?;
- finalDate?;
- authorActorId;
- pdfReference?;
- audit.

## ReportItem

Snapshotrecord:

- id;
- reportId;
- order;
- section;
- contentType;
- objectType?;
- objectId?;
- titleSnapshot;
- textSnapshot;
- audit.

Snapshottekst wordt later niet automatisch gewijzigd.

Verslagstatus is `Concept`, `Definitief` of `Gereviseerd`. Versienummers zijn
positieve, oplopende integers en uniek binnen één overleg. Een definitief
verslag en zijn `ReportItem`-records worden nooit overschreven. Een correctie
maakt versie `n + 1` met status `Gereviseerd` en een zichtbare correctienotitie;
de eerdere snapshot blijft ongewijzigd.

Updates en beslissingen uit een overleg blijven één `Update`-record met zowel
de broncontext (`objectType`/`objectId`) als `meetingId`. Acties blijven één
`Action`-record met `sourceMeetingId`. Daardoor verschijnen bijdragen in het
overleg én in hun brondossier zonder kopie of dubbeltelling.

## Eigen velden en portfolioweergaven

De [objectstructuur en kernvelden](objecten-en-velden.md) beschrijven de invoer per gebruikersobject. De technische opslag kan meerdere objecten in één collectie combineren en omgekeerd. Zie [ADR-031](decisions/ADR-031-objecten-en-velden.md).

Project, Topic, Cluster, Chapter, Actor, Action en Meeting ondersteunen optioneel
`customFields`: één getypeerde waarde per veld-ID. Config bevat optioneel
`customization` met velddefinities, benoemde portfolioweergaven en de gekozen
weergave-ID. Begrotingscode is een administratief tekstveld, geen BudgetRecord.
Definities zijn entiteitsgebonden; hernoemen behoudt IDs, archiveren behoudt
waarden en gebruikte types/keuzes zijn beschermd. Verplichting geldt bij
expliciete invoer, zonder oude dossiers bij import ongeldig te maken. Zie ADR-021.

## Invoerregels voor projecten

De [projectvelden](objecten-en-velden.md) delen de definities in de projectfiche, het eigenschappenpaneel en Portfolio. Projectnaam, projectcode, groep en status zijn beschermd. Aanvullende invoerregels gelden bij het bewerken en veroorzaken geen verplichte migratie van eerdere projecten. De keuze tussen vrije invoer, suggesties of een vaste lijst geldt voor fase, site, locatie en afdeling. De waarde in een project blijft een tekst. Zie [ADR 032](decisions/ADR-032-projectvelden.md).

## Overlegreeksen en historische verslagen

Een reeks gebruikt de bestaande verwijzing `sourceMeetingId`. De keten heeft hoogstens één actief vervolg per moment. Een uitzondering verplaatst één datum of alle volgende datums met hetzelfde aantal dagen. Een tussengevoegd overleg krijgt een eigen identiteit. Een bestaande volgende agenda blijft behouden. Bij afronden worden terugkerende en doorgeschoven punten ook aan een vooraf gepland vervolg toegevoegd, met controle op dubbele bronnen.

Een vrij topic of een vrije actie hoort bij het systeemproject P-000. Alleen een uitdrukkelijke agendakoppeling mag hiervoor de gewone projectafbakening doorbreken. De latere bestemming hoort binnen de overlegscope. Bij verplaatsen blijft de identiteit van de bron behouden. Een vastgelegde verslagversie behoudt de oorspronkelijke teksten. Het bestandsformaat blijft gelijk.

Een concept zonder historie kan na bevestiging weg. Bij gekoppelde historiek bewaart archivering de bron, agenda, deelnemers en verslagversies. Archiveer een reeks vanaf het laatste moment en herstel in omgekeerde volgorde. Een reconstructie gebruikt de beschikbare agenda en bijdragen en acties uit het overleg. De app slaat deze weergave niet op als verslagversie.

## Toestand in het journaal

Een topic is gesloten bij Afgesloten of Geannuleerd. Een actie volgt Afgerond of Geannuleerd. Updates en beslissingen gebruiken een actieve JournalCompletion. Heropenen deactiveert die markering. Een beslisvraag met status cancelled kan heropend worden. Een afgehandelde vraag met status decided behoudt de koppeling met het antwoord of de beslissing. Het sluiten van een topic verandert de toestand van de afzonderlijke bijdragen niet.

Een eigen soort koppelt een unieke naam aan een update, actie, beslisvraag of beslissing. De basis bepaalt de opvolging en de plaats in het verslag. De gebruiker kan de soort hernoemen of archiveren. Een gearchiveerde soort blijft herkenbaar en filterbaar op bestaande bijdragen. Bij een wissel van eigen soort met dezelfde basis blijven ID en relaties behouden.

## Configureerbare namen en veldgroepen

Een actor behoudt zijn type bij een naamswijziging van dat type. Alle opgeslagen actorkoppelingen blijven dezelfde. Een veldgroep ordent eigen velden per objectsoort. De waarde hoort bij de combinatie van object en veld-ID. Verplaatsen van een veld of opheffen van de groep verandert de waarde dus niet. Zie [ADR 041](decisions/ADR-041-veldgroepen.md).
