# OLV Projectopvolging

OLV Projectopvolging is een volledig lokale React-app voor portfolio-, project-,
topic-, actie-, planning-, budget- en overlegopvolging. Een draagbaar
`.json`-bestand is de operationele gegevensbron; GitHub Pages levert uitsluitend
de statische app.

## Gebruik

1. Open de applicatie en kies **JSON openen**.
2. Open een bestaand OLV-gegevensbestand of kies **Nieuwe gegevensset**.
3. Beheer hoofdstukken, clusters, actoren en keuzelijsten via **Instellingen**.
4. Werk in dashboard, portfolio en dossiers.
5. Kies **JSON opslaan** om alle wijzigingen als lokaal bestand te downloaden.

Het bestand wordt met Zod en domeincontroles gevalideerd voordat het de actieve
sessie wordt. Niet-opgeslagen wijzigingen worden als dirty state getoond en als
herstelsnapshot in IndexedDB bewaard. Er wordt geen projectdata naar een server
verstuurd.

## Ontwikkelen

Gebruik Node **22.18 of nieuwer binnen 22**, of een nieuwere LTS-versie.
De gewenste ontwikkellijn staat in `.nvmrc`. Gebruik npm 11 bij dependency-updates.

```bash
npm ci
npm run dev
```

Kwaliteitscontrole:

```bash
npm run format:check
npm run lint
npm run typecheck
npm run test -- --run
npm run build
npm run test:e2e
npm run audit:performance
npm run audit:release
```

Een synthetische JSON-fixture kan reproduceerbaar worden opgebouwd met:

```bash
npm run fixtures:json
```

## Architectuur

```text
React UI
  → application services en queries
  → domeinentiteiten en invarianten
  → JSON- en IndexedDB-adapters
```

De JSON-adapter staat onder `src/infrastructure/json`. De historische
Exceladapter blijft geïsoleerd onder `src/infrastructure/excel` voor bestaande
synthetische regressie- en migratietests, maar is niet verbonden met de
productierouter en komt niet in de productieflow terecht. Financiële bedragen
blijven integer cents.

Operationele `.json`-bestanden, echte persoonsgegevens en screenshots met echte
data horen nooit in Git. De fixture onder `src/tests/fixtures/json` is volledig
synthetisch.

## Dagelijkse werkruimte

Elk project heeft Dashboard, Journaal, Planning en Budget. Het dashboard verwijst
naar acties, beslissingsvragen, mijlpalen, overleg, financiële feiten en bestanden.
Het journaal toont open topics op aanmaakdatum, nieuwste eerst; gesloten topics
blijven uitklapbaar. Projectbijdragen blijven zichtbaar zonder fictief topic.
Topiccodes blijven vaste referenties. Planning en planningshistorie worden uit
de oorspronkelijke records geprojecteerd en openen direct het bronitem.

Klik op een actor voor contactgegevens, projecten, acties en overleg. Globaal
zoeken ondersteunt ook actoren, planning en bestandsverwijzingen. Inspectors
houden de werkruimte zichtbaar en worden op mobiel een paneel vanaf de onderkant.
Een projectinspector beschermt niet-bewaarde invoer bij navigatie.

## Bewaren, herstel en bestanden

Overleg heeft een vrij sorteerbare agenda: sleep punten of gebruik de pijlen,
ook over hoofdstuk- en clustergrenzen. Verwerken toont de geselecteerde project-
en clustertopics als compact doorlopend journaal, met een uitklapbare puntenlijst.
Opeenvolgende hoofdstukken en clusters delen een kop zoals in het portfolio.
Alle openstaande acties uit het volledige bestand staan onderaan
per verantwoordelijke. Het verslag bewaart de volgorde en markeert nieuwe
bijdragen en topics vet; dit geldt ook voor PDF en de Outlook-kopie.

Download regelmatig een JSON-back-up; de browser kan een download starten maar
niet garanderen waar het besturingssysteem die bewaart. IndexedDB bewaart de
actieve sessie. Vóór een gegevensvervanging wordt daarnaast één afzonderlijk
herstelpunt gemaakt, bereikbaar via **Openen → Herstelpunt vóór import**.
Mislukte lokale writes worden zichtbaar gemeld. Onleesbare hersteldata wordt
niet automatisch verwijderd.

De toepassing migreert schema’s 1.0, 1.1 en 1.2 bij het openen naar schema 1.3.
De applicatieversie (1.2.0) staat los van de schemaversie. Bestaande IDs en
relaties blijven behouden. Bekende velden en relaties worden gevalideerd;
onbekende recordvelden, collecties en bestandsmetadata blijven behouden bij
import, bewerking, export en lokaal herstel. Onbekende schemaversies blokkeren.

Bestanden zijn externe links of lokale paden in Evidence-records. Toevoegen kan
vanuit het project; **Nieuwe versie of correctie** bewaart de eerdere verwijzing
en maakt een navigeerbare opvolger. De app uploadt geen bestanden en schrijft
niet naar SharePoint, Teams of een fileserver.

## Build en hosting

`npm run build` schrijft een statische app naar `dist/`. `npm run preview` start
de lokale productiepreview. GitHub Actions bouwt met de repositorybase en
publiceert pas na de checks. Hashroutes werken zonder serverrewrites. Zie het
[deploymentcontract](docs/github-pages-deployment.md).

## Grenzen

Financiële kernprognoses waarvoor status- en overlappingsregels ontbreken blijven
expliciet onbeschikbaar; bedragen per recordtype en correctiehistorie werken via
het bestaande budgetmodel. De Gantt ondersteunt formulierbewerking, geen
automatische planning of slepen van datums. Historische planningswijzigingen van
vóór de nieuwe auditregistratie kunnen niet worden gereconstrueerd. Externe
bestandsbereikbaarheid wordt niet automatisch gecontroleerd. Er is geen backend,
cloudsynchronisatie of Plan Pin.

Het [auditrapport](docs/workspace-audit.md) beschrijft verificatie en resterende
aandachtspunten. [ADR-018](docs/decisions/ADR-018-workspace-preservation-and-projections.md)
legt de gegevensbehoud- en projectiekeuzes vast.

## Documentatie

- [Productbrief](docs/product-brief.md)
- [Architectuur](docs/architecture.md)
- [Domeinmodel](docs/domain-model.md)
- [JSON-datacontract](docs/json-contract.md)
- [Visual design](docs/visual-design.md)
- [Planning en budget](docs/planning-and-budget.md)
- [Teststrategie](docs/testing.md)
- [GitHub Pages deployment](docs/github-pages-deployment.md)
- [O365-migratie](docs/o365-migration.md)
