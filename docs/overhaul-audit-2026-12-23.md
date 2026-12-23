# Integrale controle · 23 december 2026

## Status na herstel

Alle tien technische bevindingen A01 tot en met A10 zijn afgewerkt. De definitieve
controle geeft **355 geslaagde unit-/integratietests**, **113 geslaagde browsertests**
en **nul dependency-advisories**. Bestanden, beslissingen, commando's en grenzen
staan onder **Herstelronde op verzoek van de gebruiker**. Praktijkacceptatie met
echte gebruikers en fysieke apparaten blijft de aanbevolen volgende taak.

## Oorspronkelijke controle

Behoud de statische applicatie, het relationele model en de huidige werkruimtes. Voer de vernieuwing in kleine stappen uit: eerst herstel en traceerbaarheid, daarna prestaties en technische samenhang, vervolgens gerichte gebruikerstests. De controle rechtvaardigt geen volledige herschrijving of een nieuw opslagplatform.

Onderzochte versie: `6ad63e7` op `main`. De werkmap was bij aanvang schoon. De oorspronkelijke controle wijzigde geen productiecode en publiceerde niets. De uitgevoerde herstelronde staat onderaan dit rapport. Alle uitgevoerde gegevensproeven gebruiken synthetische gegevens.

## Bereik en bewijs

Gelezen: AGENTS.md, de negen brondocumenten, relevante ADR's, router, applicatiestore, herstel- en JSON-adapters, actie- en actorbeheer, journaalprojecties, interfacecomponenten en release-/testconfiguratie. De controle omvat projectstart, portfolio/structuur, topics/journaal, acties, planning/capaciteit, overleg/verslagen, instellingen, JSON en sessieherstel.

Budget is bewust uitgeschakeld. Behoud van bestaande financiële records en mutaties blijft onderdeel van de controle. Plan-pin en toekomstige O365-functionaliteit vallen buiten bereik.

Er was geen verbonden browser voor vrije interactieve inspectie. De bestaande Playwright-suite draait tegen de lokaal gebouwde productieapp. De gegenereerde screenshots zijn visueel bekeken. Dit is geen volledige toegankelijkheidsverklaring, praktijkproef met echte medewerkers of test op fysieke telefoons.

## Bevindingen

### A01 · Hoog · Herstel weigert een geldige lokale sessie met schema 1.3

`src/application/services/data-session.ts:84` accepteert 1.0, 1.1, 1.2 en de huidige 1.4, maar slaat 1.3 over. De JSON-adapter ondersteunt 1.3 wel.

Reproductie: maak een geldige herstelsnapshot, zet zowel de snapshot- als de configuratieversie op `1.3.0` en roep `restoreDataSession` aan. Resultaat: `De lokale back-up gebruikt een onbekende schemaversie.` Dit kan na een app-update de normale toegang tot nog niet gedownloade wijzigingen blokkeren. De ruwe herstelkopie kan nog worden gedownload; de proef toont geen vernietiging van de opgeslagen gegevens aan.

Aanpak: ondersteun de ontbrekende migratie expliciet en gebruik één gedeeld beleid voor ondersteunde oude versies. Test herstel van iedere ondersteunde schemaversie, inclusief wijzigingen, kladversies en onbekende metadata. Test de echte upgradeflow via IndexedDB en controleer daarna export/heropening.

### A02 · Hoog · Overdracht zonder gekozen gebruiker laat geen actiehistoriek achter

`src/application/services/actor-removal.ts:125` leest de huidige actor. Alleen wanneer die aanwezig is, worden bij overdracht de nieuwe historie en auditvelden geschreven (`:135`). Het eigenschappenpaneel waarschuwt, maar laat de overdracht toe.

Reproductie: exporteer en importeer de synthetische portfoliosessie, zonder vervolgens een persoonlijke actor te kiezen. Draag het werk over van actor A naar B. Twee acties veranderen van eigenaar, er komen **nul** historieregels bij en beide auditobjecten blijven ongewijzigd.

ADR-040 beschrijft deze uitzondering expliciet. Ze conflicteert met de algemene eis dat eigenaarswijzigingen traceerbaar blijven en met de ActionHistory-regel in het domeinmodel. Dit is dus ook een contractbeslissing, geen onbedoelde afwijking van uitsluitend die ADR.

Aanpak: vereis een actieve uitvoerder vóór bevestiging wanneer open acties worden overgedragen. Bewaar eigenaarwijzigingen en auditvelden voor elke betrokken actie. Werk ADR-040 en de betreffende documentatie mee bij. Controleer ook de auditvelden van overgedragen projecten, topics en overlegrollen.

### A03 · Middel · Oude JSON-versies verliezen een foutieve versiecombinatie vóór validatie

`src/infrastructure/json/json-data-file-gateway.ts:101` overschrijft de configuratieversie tijdens migratie. De bescherming tegen een afwijkende configuratieversie geldt alleen voor schema 1.3.

Reproductie: gebruik een geldige envelope met versie 1.0, 1.1 of 1.2 en zet `records.config[0].schemaVersion` op `9.9.9`. Alle drie worden zonder issues geopend; de configuratie wordt stilzwijgend 1.4. Dezelfde afwijking wordt bij 1.3 en 1.4 terecht geblokkeerd.

Aanpak: controleer de oorspronkelijke envelope/config-combinatie vóór migratie. Behoud de oorspronkelijke invoer en voeg negatieve migratietests toe voor alle ondersteunde versies. Dit betreft versievalidatie; er is geen willekeurige acceptatie van verbroken projectrelaties aangetoond.

### A04 · Middel · Kleine wijzigingen kopiëren en indexeren de volledige gegevensset

`ActionManagementService.updateAction` kloont alle collecties en roept `normalizeDomainState` aan. `cloneDomainCollections` gebruikt `structuredClone`; normalisatie bouwt alle indices opnieuw. `createDataSessionSnapshot` kopieert vervolgens opnieuw alle records vóór IndexedDB ze bewaart.

Een proef met één prioriteitswijziging bevestigt dat ook een ongewijzigd project, een ongewijzigde update en de projectindex nieuwe referenties krijgen. Dit spreekt de beschreven incrementele mutaties tegen. Het maakt de kosten van één celwijziging afhankelijk van de volledige gegevensset en beperkt de winst van memoization.

Daarnaast filtert `JournalBoard` alle evidence tijdens render en filtert die selectie opnieuw per topic. De bestaande grote prestatieproef bevat geen evidence, foto's, agenda-items of verslagregels en meet geen React-rendering of opslaglatentie.

Aanpak: profileer eerst de volledige wijzigingsflow inclusief IndexedDB. Begin daarna met structureel delen van ongewijzigde collecties en gerichte indexupdates voor acties. Voeg een representatieve journaal-/fotodataset en telefoonmetingen toe. Behoud de directe, betrouwbare hersteltransactie; vervang die niet zonder bewijs door een vertraagde autosave.

### A05 · Middel · De release-audit mist geldige varianten van gegevensbestanden

`scripts/release-audit.ts` herkent operationele JSON uitsluitend via de exacte tekst `"format": "olv-projectopvolging"`. Een geldige compacte envelope zonder die spatie wordt niet herkend. Ontbrekende `dist` wordt bovendien als een lege bestandslijst behandeld.

De uitgevoerde audit geeft nul findings; er is geen operationeel bestand of datalek aangetroffen. Deze bevinding betreft de dekking van de controle, niet een aangetroffen lek.

Aanpak: parse JSON waar mogelijk en controleer de formaatsignatuur onafhankelijk van witruimte. Laat een releasecontrole zonder build expliciet falen. Voeg tests toe voor compacte en ingesprongen envelopes, BOM/Unicode, uitgesloten synthetische fixtures en ontbrekende buildoutput.

### A06 · Middel · De brondocumenten bevatten onderling strijdige actuele regels

Voorbeelden:

- `visual-design.md` beschrijft zowel vier projecttabs inclusief Budget als de huidige uitgeschakelde budgetinterface.
- Het journaal wordt op verschillende plaatsen beschreven als nieuwste-eerst en oud-naar-nieuw. Een verschil tussen desktop en telefoon is mogelijk bedoeld, maar de oudere algemene tekst blijft staan.
- Het JSON-contract belooft eerst basissuggesties voor een nieuwe set en zegt later dat nieuwe keuzelijsten leeg zijn. `createInitialRecords` maakt alleen configuratie.
- `architecture.md` noemt incrementele mutaties, terwijl de onderzochte actiemutatie volledig kloont en herindexeert.
- De onvoorwaardelijke historie-eis en de uitzondering in ADR-040 conflicteren.

Aanpak: maak per onderwerp één actuele regel; verplaats vervallen gedrag naar de ADR-historiek. Leg desktop-/telefoonverschillen expliciet vast. Laat beslissingen over uitzonderingen op historie en herstel voorgaan op verdere interface-uitbreidingen.

### A07 · Laag · Windows-checkout en formatter spreken elkaar tegen

De standaard formattercontrole meldt 318 bestanden. Git bewaart LF maar deze checkout gebruikt CRLF (`core.autocrlf=true`). `prettier --check . --end-of-line auto` slaagt zonder bronwijzigingen.

Aanpak: leg repositorybreed de gewenste regeleinden vast, bij voorkeur met `.gitattributes` en overeenkomstige editorinstellingen. Doe een eventuele normalisatie als afzonderlijke wijziging. Dit is geen bewijs dat de Linux-releasecontrole faalt.

### A08 · Laag · Grote componenten en enkele directe infrastructuurkoppelingen vergroten wijzigingsrisico

Voorbeelden: `portfolio-grid.tsx` heeft 2.108 regels, `project-journal-service.ts` 1.829, `meetings/workflow.tsx` 1.528 en `journal/board.tsx` 1.430. Bestandsgrootte is geen fout op zichzelf, maar hier combineren onderdelen selectie, mutaties, mobiele interacties, navigatie en presentatie.

`meetings/workflow.tsx` importeert de documentinfrastructuur rechtstreeks; `actions/action-panel.tsx` parseert legacy MeetingLink-metadata in de UI. Dit zijn gerichte afwijkingen van de gewenste scheiding. Niet elke `JSON.parse` is bestandsmapping: lokale voorkeuren en getypeerde evidence moeten apart beoordeeld worden.

Aanpak: splits eerst duidelijk afgebakende verantwoordelijkheid af: bronprojecties, selectie-/toetsenbordgedrag, mobiele navigatie en documentexport via een applicatiepoort. Behoud bestaande services en regressietests. Voer geen gelijktijdige herschrijving van alle werkruimtes uit.

### A09 · Middel · Bekende dependency-advisories vragen gericht onderhoud

`npm audit --omit=dev --json` meldt zes getroffen pakketentries: vijf high en één moderate. Dit zijn dependencybevindingen, geen zes bewezen exploiteerbare fouten in de app.

- Zod 4.4.3 valt onder de melding over geheugengebruik bij validatie van te grote collecties; de advisory noemt 4.6.6 als gepatchte versie. Zod wordt aan de JSON-importgrens gebruikt. De toepasbaarheid op iedere concrete schema-constructie is niet door een aanval getest. [Zod-advisory](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5).
- React Router 7.18.2 heeft meerdere meldingen. De router-matchingmelding noemt 7.18.3 als patch voor dat specifieke probleem; de overige door npm gerapporteerde meldingen lopen door tot 7.18.5. SSR- en server-Origin-meldingen mogen niet zonder meer als runtime-exposure van deze statische hashroutingapp worden behandeld. [Router-matchingadvisory](https://github.com/advisories/GHSA-x8j4-g9rr-8j87).
- ExcelJS trekt onder meer `unzipper` 0.10.14 en oude `brace-expansion`-versies mee. Deze zitten in de legacy-adapter en zijn niet via de productierouter bereikbaar. Ze blijven relevant voor migratietools en ontwikkeling. De unzipper-advisory noemt 0.12.5 als patch. [Unzipper-advisory](https://github.com/advisories/GHSA-2756-j7rr-9464).

Aanpak: maak een afzonderlijke dependency-update met herhaalde JSON-, router- en legacy-regressietests. Voer geen `audit fix --force` uit: npm stelt voor ExcelJS een grote terugstap voor. Beoordeel de legacyketen apart en voeg een periodieke dependencycontrole aan de onderhoudsprocedure toe. Er zijn tijdens deze audit geen dependencies gewijzigd.

### A10 · Middel · De regressiesuite geeft nog geen betrouwbaar groen uitgangspunt

De volledige Vitest-run eindigt met 308 geslaagde en 16 gefaalde tests in negen bestanden. Een herhaling van die negen bestanden geeft 24 geslaagde en zes gefaalde tests. De resterende fouten gaan over niet gevonden bediening of route-inhoud in projectwerkruimte, dagelijks werk, portfolio, acties en agenderen. De logs bevatten ook React-waarschuwingen over updates buiten `act`.

De volledige Playwright-run geeft 110 geslaagde en één gefaalde test. De fout zit in `session-reliability.spec.ts:281`: de keuzelijst voor lokale bestanden is na verwijderen nog aanwezig. De ongewijzigde test slaagt afzonderlijk in 5,7 seconden. Daarmee is een reproduceerbare fout in de verwijderfunctie niet aangetoond, maar de volledige run was niet groen.

Een aanvullende tijdelijke diagnose van vijf bestanden met vijf seconden Testing Library-wachttijd eindigt met twaalf geslaagde en twee gefaalde tests in 97,55 seconden. Ontbrekende route-inhoud blijft optreden in de eerste projectwerkruimte- en Mijn werk-test. Alleen langer wachten is dus niet als oplossing bewezen. De eerdere verdenking dat navigatieassertions verouderd waren is evenmin vastgesteld. De oorzaak van de resterende UI-testfouten blijft open. Deze aangepaste diagnose vervangt de standaardresultaten niet.

Aanpak: onderzoek de wachttijden voor lazy routes, cleanup van routers en React-updates en de synchronisatie van herstelmetadata. Scheid een testprobleem van een echte functiefout voordat een assertion verandert. De huidige resultaten mogen niet worden samengevat als "alle tests geslaagd".

## Interfacebeoordeling

De bekeken desktop- en telefoonbeelden behouden de rustige gele accentkleur, compacte tabellen, herkenbare dossiercontext en een vaste mobiele navigatie. De projectfiche, Mijn werk en het portfolio vormen een bruikbare basis. De screenshots geven geen aanleiding voor een algemene cosmetische herstart.

Gerichte verbeterkansen voor een praktijkronde:

1. Laat een nieuwe gebruiker zonder uitleg een project openen, een bijdrage toevoegen, een actie opvolgen en een back-up terugvinden. Meet fouten en zoekgedrag rond pictogrammen en OLV.
2. Controleer bewust het verschil tussen rijselectie, inline bewerken, eigenschappen en volledig dossier, op desktop én telefoon.
3. Beoordeel grote datasets, lange namen, veel foto's en een geopend schermtoetsenbord. De synthetische screenshots dekken dit slechts gedeeltelijk.
4. Voeg echte controles van contrast, focusvolgorde, schermlezers en touchdoelen toe. De bestaande toegankelijkheidsproef controleert vooral labels, zichtbaarheid en horizontale overloop.

## Uitgevoerde controles

Uitgevoerd op Windows met Node 22.13.1 en de aanwezige dependencies; `npm ls --depth=0` slaagt. Er is geen schone `npm ci` uitgevoerd. Onafhankelijke checks liepen aanvankelijk gelijktijdig; gerichte herhalingen staan apart vermeld.

| Controle                                                | Resultaat                                                                                                                        |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `npm.cmd run verify`                                    | Stopt bij formatter: 318 CRLF/LF-afwijkingen                                                                                     |
| `npm.cmd exec -- prettier --check . --end-of-line auto` | Geslaagd                                                                                                                         |
| `npm.cmd run lint`                                      | Geslaagd                                                                                                                         |
| `npm.cmd run typecheck`                                 | Geslaagd                                                                                                                         |
| `npm.cmd run test -- --run`                             | 308 geslaagd, 16 gefaald; 46 van 55 bestanden geslaagd; 735,69 s                                                                 |
| `npm.cmd run build`                                     | Geslaagd                                                                                                                         |
| `npm.cmd run test:e2e -- --reporter=line`               | 110 geslaagd, één gefaald; 9,1 minuten; productiepreview op poort 4184                                                           |
| Playwright: alleen de gefaalde hersteltest              | Geslaagd, 5,7 seconden                                                                                                           |
| Vitest: negen aanvankelijk gefaalde bestanden           | 24 geslaagd, zes gefaald; 137,37 seconden                                                                                        |
| `npm.cmd run audit:release`                             | Geslaagd: 269 runtimebestanden, nul findings                                                                                     |
| `npm.cmd audit --omit=dev --json`                       | Niet groen: zes getroffen pakketentries, vijf high en één moderate                                                               |
| `npm.cmd run audit:performance`                         | Tweemaal uitgevoerd; roundtrip zonder blokkerende issues, recordaantallen gelijk; geïsoleerde import overschrijdt de richtwaarde |
| Synthetische gerichte probes                            | A01–A04 gereproduceerd                                                                                                           |

De eerste prestatiemeting liep gelijktijdig met andere controles: 45,17 MiB, JSON-export 7,72 s, import 12,88 s en heap circa 421 MiB. Dit overschrijdt de gedocumenteerde richtwaarden van 5 en 10 seconden, maar is geen geïsoleerde benchmark. De prestatieopdracht faalt alleen bij integriteits- of aantalfouten; een exitcode nul bewijst dus niet dat de tijdsdoelen gehaald zijn.

De herhaling zonder andere actieve test-/buildopdrachten meet **1,95 s export**, **16,25 s import** en circa **425 MiB heap**. Alle gemeten queries blijven in die herhaling onder 150 ms. De dataset bevat 87.261 records. Eén losse actieprioriteitswijziging kost in een afzonderlijke probe **573 ms**, gevolgd door **460 ms** voor het maken van de volledige herstelsnapshot. IndexedDB en React-rendering zijn daarbij nog niet meegemeten. Dit zijn afzonderlijke lokale metingen, geen percentielen of prestatiegaranties.

De aanvullende audit van alle dependencies inclusief ontwikkeltools is tweemaal afgebroken nadat geen resultaat beschikbaar kwam; alleen de productie-dependencyscan heeft een volledig resultaat. Er is geen `audit fix` uitgevoerd.

Aanvullende commando's: `npm.cmd exec -- vitest run` met de negen gefaalde bestandsnamen; `npm.cmd exec -- playwright test e2e/session-reliability.spec.ts --grep 'lokaal verwijderen vereist'`; en `npm.cmd exec -- tsx` voor de probes en mutatiebenchmark in de lokale auditmap. De tijdelijke timingconfiguratie en scripts zijn niet opgenomen in de productie- of standaardtestconfiguratie. Het nieuwe rapport is afzonderlijk met Prettier geformatteerd en gecontroleerd.

## Uitvoeringsvolgorde en acceptatie

1. **Herstel betrouwbaar maken:** A01 oplossen; alle ondersteunde snapshotversies migreren, inclusief herladen en JSON-roundtrip. Dit is de aanbevolen eerstvolgende taak.
2. **Traceerbaarheid en importgrens:** A02 en A03 oplossen met negatieve tests en aangepaste ADR. Bestaande historie, financiële records en definitieve verslagen moeten semantisch gelijk blijven.
3. **Controleerbare basis:** A05–A07, dependencyonderhoud A09 en teststabiliteit A10 aanpakken en een reproduceerbaar groene teststraat verkrijgen. Verzwak geen assertions om een falende run te verbergen.
4. **Prestaties en onderhoud:** één veelgebruikte mutatieflow uit A04 verbeteren; meet vóór/na op dezelfde data. Voer daarna de gerichte opsplitsingen uit A08 uit.
5. **Gebruik in de praktijk:** bovenstaande vier interfaceproeven met echte gebruikers en fysieke apparaten. Pas alleen de aangetoonde knelpunten aan.

Elke functionele stap blijft apart reviewbaar en doorloopt formatter, lint, typecheck, unit/integratie, build en relevante Playwright-flows. Geen deployment vanuit deze audit.

## Oplevering van de oorspronkelijke audit

Gewijzigd document: dit auditrapport. Geen wijzigingen aan productiecode, datacontract, architectuur of bestaande ADR's; voorgestelde beslissingen zijn nog niet geïmplementeerd. Logs en tijdelijke synthetische probes staan lokaal onder `test-results/overhaul-audit/` en zijn niet voor publicatie bedoeld.

Regressiestatus: geen functionele wijziging aangebracht, maar de bestaande standaardcontroles zijn niet volledig groen. De gerichte probes tonen ontbrekende dekking voor oude lokale sessies, anonieme overdracht en foutieve legacy-versiecombinaties.

De controle bewijst geen volledige afwezigheid van fouten. Werkelijke operationele bestanden, fysieke camera's, Safari/Firefox, schermlezers en de actuele GitHub Pages-site zijn niet onderzocht. Er zijn geen berichten verstuurd, commits gemaakt of releases uitgevoerd.

## Herstelronde op verzoek van de gebruiker

De gebruiker vroeg alle technische bevindingen af te werken. De bestaande
statische architectuur, UUID's, financiële gegevens en historische verslagen
blijven behouden. Er is geen deployment uitgevoerd.

| Bevinding | Uitgevoerde correctie                                                                                                                      | Regressiedekking                                                                   |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| A01       | Gedeelde schemaversielijst en herstel van 1.3                                                                                              | Alle versies, roundtrip, echte IndexedDB-upgrade met klad                          |
| A02       | Actieve uitvoerder verplicht bij werkoverdracht; historie en auditvelden voor betrokken verantwoordelijkheden                              | Negatieve anonieme overdracht, eigenaarswijzigingen, bestaande actor-/overlegtests |
| A03       | Envelope/config-conflicten vóór migratie blokkeren                                                                                         | Iedere ondersteunde versie, inclusief conflicterende huidige versie                |
| A04       | Ongewijzigde records delen, actie-indices gericht bijwerken, directe IndexedDB-schrijfview, geïndexeerd bewijs; lokale worker vanaf 5 MiB  | Indexequivalentie, onveranderde records, grote roundtrip, browseropslag en herstel |
| A05       | JSON-parsing in releasecontrole, BOM/escapes, verplichte build                                                                             | Geïsoleerde tijdelijke mappen en negatieve voorbeelden                             |
| A06       | Actuele tabs, chronologie, lege keuzelijsten en mutatiebeleid verduidelijkt; historie-uitzondering vervallen                               | ADR 040/044 en brondocumenten bijgewerkt                                           |
| A07       | LF-contract in .gitattributes en .editorconfig                                                                                             | Standaard formattercontrole op Windows                                             |
| A08       | Documentinhoud en exportpoort in applicatielaag; browseradapter in compositielaag; legacy-links in bronquery                               | Bestaande document-/overlegflows en bronprojectietests                             |
| A09       | Gerichte runtime- en ontwikkelupdates; ExcelJS alleen voor ontwikkeling; gepatchte transitieve dependencies                                | Volledige npm-audit, schone installatie, legacy-Exceltests                         |
| A10       | Echte lazy imports afwachten binnen async act; alle routers opruimen; herstelverwijdertest kiest expliciete set en test verouderde preview | Volledige Vitest en Playwright, zonder verwijderde routeassertions                 |

Belangrijke beslissingen staan in [ADR 044](decisions/ADR-044-audit-herstel-en-traceerbaarheid.md).
De wijziging beperkt zich tot de aangetoonde problemen en afgebakende extracties.
Grote werkruimtes zijn niet volledig herschreven; hun bestandsgrootte alleen was
geen foutcriterium.

### Bestanden en documentatie

Productiecode: data-session, actor-removal, action-management-service en action-state;
JSON-gateways en lokale importworker; evidence-query en dashboard-query;
meeting-document en de app-compositie; de betrokken journaal-/actie-/overlegpanelen.
Onderhoud: package.json/lockfile, runtime- en regeleindenconfiguratie,
release-audit-core en performance-fixture/-audit. Tests: nieuwe integriteits-,
index-, worker-, evidence- en releasetests, test-router en de route-integratietests,
workspace-data-preservation, de nieuwe browseraudit, session-reliability en
settings-practice. README.md beschrijft de nieuwe ontwikkelondergrens.

Bijgewerkte brondocumenten: README.md, architecture.md, json-contract.md, visual-design.md,
testing.md, github-pages-deployment.md en ADR 040. Nieuwe beslissing: ADR 044.

### Metingen en definitieve controles

De schone installatie en definitieve controles gebruiken Node **22.24.0** en npm
**11.21.3**, tijdelijk via npm exec beschikbaar gemaakt. De globale installatie
blijft Node 22.13.1. De nieuwe ontwikkelondergrens is Node 22.18.

| Controle                                        | Definitief resultaat                                                                     |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `npm ci --no-audit --no-fund`                   | Geslaagd, 348 pakketten; legacy-afhankelijkheden geven deprecationmeldingen              |
| `npm run format:check`                          | Geslaagd, standaardinstellingen op Windows                                               |
| `npm run lint`                                  | Geslaagd, nul waarschuwingen                                                             |
| `npm run typecheck`                             | Geslaagd                                                                                 |
| `npm run test -- --run`                         | **355 geslaagd, 60 bestanden**, 195,54 s                                                 |
| `npm run build`                                 | Geslaagd, native exitcode 0; bestaande waarschuwing voor de hoofdbundel van circa 760 kB |
| `npm run audit:release`                         | Geslaagd, **275 runtimebestanden, nul findings**                                         |
| `npm audit --json`                              | **Nul advisories**, productie én ontwikkeling                                            |
| `npm run audit:performance`                     | Geslaagd, nul blocking issues en gelijke recordaantallen                                 |
| `npm run audit:performance -- --representative` | Geslaagd, nul blocking issues en gelijke recordaantallen                                 |
| Playwright tegen productiepreview               | **113 geslaagd**, volledige suite, 5,2 minuten, exitcode 0                               |

De `verify`-opdracht doorliep formatter, lint, typecheck, alle tests en de build.
PowerShells redirectie behandelde de Vite-bundelwaarschuwing als NativeCommandError;
daarom is de build apart herhaald met expliciete controle van `$LASTEXITCODE`: 0.
De waarschuwing is niet verborgen door een verhoogde bundellimiet.

Definitieve geïsoleerde prestatiemetingen op Node 22.24:

| Meting                           | 45,17 MiB basisset | 61,58 MiB uitgebreide set |
| -------------------------------- | -----------------: | ------------------------: |
| Eén actiewijziging               |             5,6 ms |                    7,6 ms |
| Voorbereiding herstelschrijfview |             0,1 ms |                    0,1 ms |
| JSON-export                      |           768,2 ms |                  820,4 ms |
| JSON-import en validatie         |           943,1 ms |                  833,3 ms |
| Langzaamste gemeten query        |            75,1 ms |                   75,9 ms |
| Heap na roundtrip                |          308,7 MiB |                 368,8 MiB |

De runtime is nieuwer dan die van de oorspronkelijke audit; de onderstaande
vroege nameting op Node 22.13 geeft daarom ook de vergelijking op dezelfde runtime.
Logs staan in de genegeerde map `test-results`; browserartefacten hebben een eigen
submap zodat het starten van Playwright de validatielogs niet verwijdert.

De eerste vergelijkbare meting op dezelfde 45,17 MiB-set daalde van 16,25 s naar
1,50 s JSON-import en van 1,95 s naar 1,10 s export. De uitgebreide 61,58 MiB-set
bevat 5.100 evidence-records, waaronder 100 fotopayloads, plus ieder 1.000 agenda-,
verslag- en verslagregels. Een actiemutatie meet daarin 8,7 ms en de voorbereiding
van de schrijfview 0,1 ms; IndexedDB-kopie en commit zijn daar nog niet inbegrepen.
De oorspronkelijke mutatie/snapshotproef mat respectievelijk 573 en 460 ms.
Dit zijn lokale metingen, geen hardware-onafhankelijke garanties.

### Browsermeting en laatste regressiestatus

De volledige suite is uitgevoerd tegen de gebouwde productiepreview op poort 4184,
met `PLAYWRIGHT_EXTERNAL_SERVER=true`, `PLAYWRIGHT_BASE_URL=http://127.0.0.1:4184`
en `playwright test --reporter=line --output=test-results/overhaul-browser-final`.
De twee aangepaste testbestanden zijn daarna ongewijzigd gebleven. De uiteindelijke
113 tests slagen in dezelfde volledige run, zonder failures of retries.

Een afzonderlijke herhaling van de grote-importtest met JSON-reporter legt de
browserwaarden vast: **61,58 MiB**, **984 ms tot de gevalideerde importpreview**,
**0,2 ms voor een timer op de hoofdthread tijdens de workerimport**, en **543 ms
voor een actiewijziging inclusief rendering en bevestigde IndexedDB-opslag**.
Na herladen blijft de prioriteit behouden; op 390 px ontstaat geen horizontale
overloop. Dit is desktop-Chromium met een telefoonviewport, geen meting op
telefoonhardware. De timers zijn afzonderlijke metingen, geen percentielen.

Alleen de testinvoer en selectors zijn tijdens de browserronde aangepast:
bestandsupload via een pad voor meer dan 50 MiB, selectie op actie-ID bij gelijke
titels en een gekozen uitvoerder in de overdrachtsfixtures. De domein- en
routeassertions blijven intact. De nieuwe en bestaande herstelproeven slagen.
De nulmeting en tussentijdse fouten worden niet als geslaagde controles geteld.

### Grenzen en volgende taak

De technische audit gebruikt uitsluitend synthetische gegevens. Werkelijke
medewerkers, fysieke telefoonhardware, camera's, Safari/Firefox en schermlezers
vragen een afzonderlijke praktijkacceptatie. De volgende taak is die gerichte
acceptatieronde met representatieve gebruikers. Onbekende toekomstige fouten of
nieuwe dependency-advisories vallen niet onder een garantie van deze controle.
