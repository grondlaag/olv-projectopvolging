# Werkruimte-audit

Uitgangspunt: `cd655fd` bewaart de reeds aanwezige werkruimtewijzigingen.
Werkbranch: `improvement/professional-workspace-audit`.

## Implementatieplan

1. Controleer installatie, bestaande regressies en hoofdflows.
2. Bescherm import, onbekende gegevens en lokale sessies tegen verlies.
3. Herstel de projectwerkruimte: gesloten topics, selectieroutes en opgeslagen formulierstatus.
4. Verbind planningprojecties, zoeken en inspectoren met bestaande bronrecords.
5. Controleer hoofdflows op desktop, tablet en mobiel; voer alle releasechecks uit.

## Vastgestelde risico's

- Het journaal verdwijnt wanneer alleen gesloten topics overblijven.
- De projectinspector reset zijn formulierstatus niet na opslaan.
- Lokale herstelwrites en reads hebben geen zichtbare foutafhandeling.
- Een onleesbaar herstelsnapshot wordt automatisch verwijderd.
- Schema 1.0-migratie overschrijft eventueel aanwezige nieuwe planningcollecties.
- Globaal zoeken mist actoren, planning en bewijsstukken.
- Het projectjournaal projecteert geen strategische mijlpalen.

JSON blijft het operationele formaat. De expliciete repositorygrens voor Excel
blijft gelden: de adapter wordt behouden voor regressie en expliciete migratie,
zonder herintroductie in de productierouter. Plan Pin blijft buiten scope.

## Uitgevoerde wijzigingen

- JSON-adapter en sessieherstel bewaren onbekende recordvelden, collecties en
  envelopevelden. Oude planningcollecties worden alleen aangevuld wanneer ze ontbreken.
- Import bewaart de vorige sessie onder een aparte IndexedDB-sleutel. Opslagfouten
  worden zichtbaar; een onleesbare herstelsessie wordt niet automatisch gewist.
- Het journaal toont gesloten topics, projectbijdragen, mijlpalen en betekenisvolle
  planningwijzigingen. Bronlinks openen het betreffende record zonder duplicaten.
- Zoeken ondersteunt actoren, bewijsstukken, planning, accenten en topicnummeraliassen.
- Actor- en bestandsinspectoren verbinden bestaande bronnen. Nieuwe bestandsversies
  behouden de oude Evidence-records en hun metadata.
- Projecteigenschappen resetten na opslaan. Hoofdstukwijziging maakt de oude
  clusterselectie leeg; formulierfouten blijven zichtbaar. Kleine schermen krijgen
  compactere koppen en bruikbare recordpanelen.
- Topiccodes blijven stabiel; herhaald afleiden van dezelfde actie maakt geen duplicaat.
- De lege actielijst onderscheidt ontbrekende acties van een lege filterselectie.

## Modules en beslissingen

De wijzigingen zitten in `src/infrastructure/json`, `src/infrastructure/indexed-db`,
de applicatieservices voor sessies, planning, journaal en evidence, en de features
`projects`, `journal`, `planning`, `record-inspector`, `workbook` en `actions`.
De regressies staan in `src/tests/*preservation*`, `*persistence-errors*`,
`*planning-journal*`, `*evidence-workflow*` en `e2e/workspace-hardening.spec.ts`.

ADR-018 motiveert het behoud van schema 1.2: bestaande recordtypes dragen de
nieuwe audit- en versieverwijzingen. Er komt geen tweede planning- of geldmodel.
De vroegere vijf standaardhoofdstukken zijn vervallen. Nieuwe bestanden starten zonder hoofdstukken.
README, architectuur, domeinmodel, JSON-contract, planning, visueel ontwerp en
teststrategie zijn bijgewerkt.

## Visuele controle en regressies

Playwright controleerde acht hoofdschermen op 1440, 768 en 390 pixels, inclusief
geen horizontale pagina-overloop, planning- en actorpanelen, export en herstel.
De screenshots van dashboard, journaal, planning, acties, budget en overleg zijn
visueel bekeken. De volledige browsersuite slaagde: 19 tests. De aanvullende
werkruimteflow rapporteerde geen console- of paginafouten.

De performance-audit slaagde met 500 projecten, 5.000 topics, 20.000 acties en
een JSON-bestand van 44,88 MB. Import duurde circa 2,36 seconden; globaal zoeken
circa 174 ms. Dit zijn lokale synthetische metingen, geen mobiel prestatiedoel.
De release-audit vond nul afwijkingen in runtime-, data- en secretcontroles.

Laatste volledige verificatie op 8 september 2026:

- `npm run format` en `npm run verify`: geslaagd; formatter, lint, typecheck,
  39 testbestanden / 204 tests en productiebuild.
- `npm run test:e2e`: 19 geslaagde browsertests.
- `npm run audit:performance`: geslaagd (metingen hierboven, 6 september).
- `npm run audit:release`: geslaagd, nul bevindingen (8 september).
- `git diff --check`: geen whitespacefouten.

Tijdens de audit zijn oude verwachtingen voor de standaardhoofdstukken en een
ambigue topicselector aangepast. De uiteindelijke regressies zijn groen.

## Grenzen en vervolgwerk

- De productiebuild meldt nog een JavaScript-chunk groter dan 500 kB.
  Verdere bundelsplitsing hoort bij `src/app/routing` en de inspectoren.
- Bestanden blijven verwijzingen; bereikbaarheid en cloudrechten worden niet gecontroleerd.
- Planninghistorie van vóór de nieuwe auditregistratie is niet reconstrueerbaar.
- IndexedDB bewaart één vorige importsessie, geen onbeperkte back-uphistorie.
- Onbesliste budgetprognoses blijven onbeschikbaar volgens ADR-006.
- Browserautomatisering dekt representatieve hoofdflows; dit is geen claim dat
  iedere mogelijke gegevenscombinatie of schermlezer is gecontroleerd.

## Aanvullende overlapcontrole

`e2e/overlap-layout.spec.ts` gebruikt lange project- en actornamen op 320, 390,
768, 1024 en 1440 pixels. De controle meet paneelgrenzen, titel/sluitknop en
appkop, en klikt het laatste projectveld na scrollen om afdekking door vaste
knoppen te detecteren. De 320px-controle vond een sluitknop buiten het paneel.
De screenshots toonden daarnaast een te hoge actorkop en logo/nieuw-knopoverlap.
`project-inspector.css` en `shell.css` corrigeren deze smalle layouts.

De bestandsreferentieformulieren waarschuwen nu ook bij navigatie met onbewaarde
invoer; de browserregressie controleert dat verder bewerken de invoer behoudt.

Aanbevolen volgende taak: bundelgrootte gericht verkleinen vanuit
`src/app/routing` en de inspectoren. De huidige wijzigingen zijn lokaal;
er is niet gedeployd.
