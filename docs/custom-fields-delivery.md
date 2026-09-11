# Oplevering — eigen velden en portfolioweergaven

## Gewijzigd gedrag

- Instellingen → Velden toont vaste velden en beheert eigen velden voor projecten,
  topics, clusters, hoofdstukken, actoren, acties en overleg.
- Begrotingscode kan met de voorgestelde actie als projecttekstveld worden
  toegevoegd. Tekst behoudt voorloopnullen en letters.
- Veldtypes: tekst, getal, datum, ja/nee en enkelvoudige keuzelijst. Naam,
  toelichting, volgorde, verplichting, detailzichtbaarheid en beschikbaarheid in
  portfolio zijn instelbaar. Archiveren bewaart waarden; gebruikte types en
  keuzemogelijkheden zijn beschermd.
- Hoofdformulieren en het topiceigenschappenpaneel in het Journaal ondersteunen
  eigen invoer. Centraal recordbeheer is ook beschikbaar in Instellingen.
- Portfolio ondersteunt kolomkeuze, volgorde met slepen of knoppen,
  eigenveldfilters, sortering en groepering. Benoemde weergaven en de gekozen
  weergave reizen mee met JSON en lokaal sessieherstel.
- Brede tabellen scrollen afzonderlijk; de paginakop en bediening blijven staan.
- Wijzigingen aan eigen actiewaarden krijgen ActionHistory met stabiele
  veldverwijzingen. De historiek toont de leesbare veldnaam.

## Belangrijke beslissingen

Schema 1.3 bewaart definities en weergaven in `Config.customization`, en waarden
op hun bronrecords. De 26 collecties blijven bestaan. UUIDs beschermen verwijzingen
bij hernoemen. Schema 1.0, 1.1 en 1.2 en oudere lokale sessies blijven herstelbaar.
Voor portfolio vervangt dit expliciet de eerdere lokale voorkeurenafspraak;
andere persoonlijke werkruimtevoorkeuren blijven apparaatgebonden.

Zie [ADR-021](decisions/ADR-021-custom-fields-portfolio-views.md) en het
[JSON-contract](json-contract.md).

## Gewijzigde bestanden

Model en validatie:

- `src/domain/entities/index.ts`
- `src/domain/entities/customization.ts`
- `src/validation/customization.ts`
- `src/config/data-format.ts`
- `src/application/services/customization-service.ts`
- `src/application/services/domain-integrity.ts`
- `src/application/services/data-session.ts`
- `src/infrastructure/json/json-data-file-gateway.ts`
- `src/infrastructure/json/schema/json-data-schema.ts`

Queries en interface:

- `src/application/queries/portfolio-query.ts`
- `src/application/queries/custom-portfolio-query.ts`
- `src/features/custom-fields/custom-field-inputs.tsx`
- `src/features/custom-fields/custom-fields.css`
- `src/features/custom-fields/field-settings.tsx`
- `src/features/portfolio/portfolio-page.tsx`
- `src/features/portfolio/portfolio-page.css`
- `src/features/portfolio/portfolio-views.tsx`
- `src/features/settings/settings-page.tsx`
- `src/features/projects/project-form-page.tsx`
- `src/features/projects/project-journal-workspace-page.tsx`
- `src/features/topics/topic-workspace.tsx`
- `src/features/journal/journal-properties-panel.tsx`
- `src/features/actions/action-panel.tsx`
- `src/features/clusters/cluster-topics-page.tsx`
- `src/features/meetings/meeting-form-page.tsx`
- `src/features/meetings/meeting-detail-page.tsx`
- `src/features/record-inspector/actor-inspector.tsx`

Tests:

- `src/tests/customization.test.ts`
- `src/tests/json-data-file.test.ts`
- `e2e/custom-fields-portfolio.spec.ts`

Bijgewerkte documentatie: productbrief, architectuur, domeinmodel, JSON-contract,
visueel ontwerp, planning/budget, teststrategie en O365-migratiepad, plus ADR-021
en dit rapport.

## Grenzen en volgende taak

Er zijn geen berekende velden of formules toegevoegd. Eigen getalvelden wijzigen
geen financiële berekeningen. Eigenveldfilters gebruiken tekst ‘bevat’, zonder
formule- of bereikeditor. Verplichte velden blokkeren expliciete invoer, maar
maken bestaande dossiers of snelle journaalcreatie niet ongeldig. Zie ADR-021.

De wijzigingen staan lokaal in de repository; er is geen deployment uitgevoerd.
De aanbevolen volgende taak is begrotingscode toevoegen in de eigen gegevensset,
de eerste portfolioweergaven configureren en het bijgewerkte JSON-bestand bewaren.

## Uitgevoerde controles en regressiestatus

- `npm.cmd run format`: uitgevoerd; daarna formattercontrole geslaagd.
- `npm.cmd run verify`: laatste volledige run geslaagd, inclusief
  `format:check`, `lint`, `typecheck`, `test -- --run` en `build`.
- Unit/integratie: **42 bestanden, 228 tests geslaagd**. Dit omvat 16 gerichte
  customizationtests, JSON-migratie/roundtrip, sessieherstel en bestaande flows.
- `npm.cmd run test:e2e -- --reporter=line`: 22 browserflows uitgevoerd;
  aanvankelijk 21 geslaagd en één conflict met een verborgen kolomlabel.
  Na correctie slaagden zowel de betreffende UX-flow als de nieuwe volledige
  customizationflow bij `npm.cmd run test:e2e -- e2e/custom-fields-portfolio.spec.ts
  e2e/ux-optimization.spec.ts --reporter=line` (**2/2**).
- Desktop- en mobiele portfoliobeelden visueel gecontroleerd. De aanvankelijke
  horizontale verschuiving van de hele pagina is gecorrigeerd en met een
  browserassertie afgedekt.
- `npm.cmd run audit:release`: **0 bevindingen**; geen operationele JSON-bestanden,
  onverwachte netwerkcode of secrets aangetroffen door de audit.
- `npm.cmd run audit:performance`: exit 0; synthetische set van 44,88 MB,
  portfolioquery 5,4 ms, JSON-export 967,4 ms, import 1.419,7 ms, nul blocking
  issues en gelijke recordaantallen. Globaal zoeken nam 219,7 ms in deze meting
  en ligt daarmee boven de algemene richtwaarde van 150 ms; hiervoor is geen
  vergelijkende basismeting uitgevoerd.
- `git diff --check`: geslaagd.

Geen bekende functionele regressies in de gecontroleerde flows. Vite geeft een
niet-blokkerende waarschuwing voor de gedeelde routingbundel van circa 566 kB
ongecomprimeerd. Er is geen backend, netwerkafhankelijkheid of financiële
berekeningsregel toegevoegd.
