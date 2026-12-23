# Teststrategie — OLV Projectopvolging

## Doel

`daily-workflow.test.tsx` controleert de drie dagelijkse werkblokken, directe
dossiernavigatie, opeenvolgende projectstatusmomenten, bescherming van concepten,
JSON-heropening en gedeeld inline actorbeheer in de projectinspector. Ook een
nieuwe bewerking na een eerdere save moet beschermd blijven bij paneelsluiten.
`e2e/daily-workflow.spec.ts` doorloopt projectaanmaak, actuele stand, onderwerp,
actie, Mijn werk en downloaden/heropenen op desktop en mobiel.

De suite bewijst domeinregels, hoofdflows, draagbare JSON-roundtrips,
GitHub Pages-compatibiliteit, privacy, toegankelijkheid en performance.

## Verplichte releasechecks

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

Een check wordt alleen als geslaagd gerapporteerd wanneer hij in de actuele
worktree is uitgevoerd.

## Testlagen

De werkruimteregressies testen onbekende JSON-metadata, oude herstelsnapshots,
zichtbare opslagfouten, bestandsversies, planningprojecties en stabiele topiccodes.
`e2e/workspace-hardening.spec.ts` controleert acht hoofdschermen op 1440, 768 en
390 pixels, bronpanelen, gesloten topics, opslagstatus, export en herstel.
Screenshots worden onder `test-results/` gemaakt met uitsluitend synthetische data.

`e2e/overlap-layout.spec.ts` controleert paneelranden, overlappende kopknoppen en
bereikbaarheid van onderste invoervelden met lange namen vanaf 320 pixels.

### Unit

Pure domein- en applicationlogica:

- project- en clusterinvarianten plus clusterhistoriek, inclusief migratie naar
  een cluster in een ander hoofdstuk zonder exportblokkering;
- topics, current update, journaal en beslissingen;
- vaste topicsortering op aanmaakdatum, oplopende `T-###`-codes en behoud van
  entrypositie bij typewissel;
- multiline Markdown en één chronologische stroom met update, actie,
  beslissingsvraag en beslissing;
- Markdown schrijven/voorbeeld, begrensde slashmenu's, actieve actorvermeldingen
  en traceerbaar afsluiten/heropenen van updates;
- meerdere entryspecifieke overlegkoppelingen via dezelfde bronrecords;
- expliciete actieve auteurkeuze, onderscheid tussen auteur en auditactor en
  update-invoer zonder ingestelde huidige actor;
- acties en append-only historie;
- planning, afhankelijkheden en cyclusdetectie;
- strategische fases, sjablonen, mijlpalen, assettoewijzingen, maandcapaciteit
  en conflictberekening;
- unieke actor-assetkoppeling, weekcapaciteit, afwezigheidsperiodes en
  schema-1.1-naar-1.2-migratie;
- globale planningssamenvatting en filtergebonden tellingen;
- centsconversie, budgetaggregaties, topicdubbeltelling en mutaties;
- overlegscope, deelnemers, agenda en verslagsnapshots;
- contextueel project/topic op een geldige overlegagenda plaatsen en duplicaten
  blokkeren;
- verplichte project/topicbron, gegroepeerde agenda en leesbare legacy-punten;
- directe overlegcomposer voor update, actie, beslissing en beslissingsvraag,
  met dezelfde bronrecords en `meetingId`/`agendaItemId`-context als het
  Project Journaal;
- Outlook-HTML en geldige PDF-bytes voor agenda en verslag;
- instellingen, duplicaten en veilige deactivatie;
- normalized indices en selectors.
- progressive-disclosurecomponenten: gesloten standaardtoestand, zichtbare
  filterchips, toegankelijke composer, KPI-semantiek, overflow en zijpanelen;
- directe overlegbediening voor compacte puntnavigatie, alle vijf
  bespreekstatussen en een standaard gesloten eigenschappenpaneel via de
  bestaande agenda- en journaalservices.

### Integratie

- JSON syntax-, schema- en referentievalidatie;
- JSON open → mutate → save → reopen → semantic compare;
- IndexedDB snapshot v2 en herstel van een legacy-v1-snapshot;
- instellingenpagina tegen de echte store;
- projectformulier met inline groep, subgroep en actor;
- dirty state en handmatige save;
- router en GitHub Pages base-assets.

### End-to-end

Playwright gebruikt de gebouwde productieapp. De hoofdflows openen de
synthetische JSON-fixture, voeren echte UI-mutaties uit, downloaden JSON, openen
de download opnieuw en controleren kritieke records en relaties.

## JSON-fixtures

Canonical synthetische fixture:

```text
src/tests/fixtures/json/small-valid.json
```

Ze wordt reproduceerbaar gegenereerd met `npm run fixtures:json` en bevat onder
meer Unicode, lokale datums, integer cents, optionele relaties en alle relevante
collecties. Operationele data is verboden in fixtures.

Ongeldige JSON-situaties worden bij voorkeur in de test zelf opgebouwd, zodat
syntax-, structurele en relationele fouten compact en expliciet blijven:

- ongeldige JSON-syntax;
- verkeerde formaatsignatuur of schemaversie;
- ontbrekende/extra properties;
- dubbel GUID;
- verbroken hoofdstuk-, cluster-, project- of actorrelatie;
- topic uit ander budgetproject;
- planningcyclus;
- ongeldige financiële waarde;
- config/envelope dataSetId-mismatch.

## Legacy-Excelregressie

De bestaande tests en synthetische bestanden onder `src/tests/fixtures/excel`
blijven voorlopig draaien om de reeds gebouwde mappinglogica niet ongemerkt te
breken. Ze bewijzen geen productieflow en de tijdelijke browserroute bestaat niet
meer. Nieuwe functionele tests gebruiken JSON. Een toekomstige opschoning mag de
legacyadapter pas verwijderen na een expliciete migratiebeslissing.

## Project- en instellingenacceptatie

Minimaal geautomatiseerd:

- nieuwe gegevensset bevat geen standaardhoofdstukken;
- project aanmaken met alleen een naam vanuit Start, Portfolio en Structuur
- optionele groep kiezen en behouden bij Meer gegevens
- groep of subgroep inline toevoegen zonder formulierverlies
- groepspad en historie van een nieuw project na JSON-heropening controleren
- ongeldige cluster/hoofdstukcombinatie;
- actor inline toevoegen;
- instellingen: hoofdstuk, cluster, actor en keuzewaarde beheren;
- gebruikte structuur/actor niet ongeldig kunnen deactiveren;
- project opslaan, dirty state, JSON downloaden en opnieuw vinden.

`json-settings-project.spec.ts` controleert het beheer in het uitgebreide
formulier. `project-start.spec.ts` controleert de drie invoerroutes, de
lege lijst, de codekeuze en de eerste bijdrage. Op mobiel annuleert de gebruiker
de naamkeuze met de knop en met Escape. De tekst blijft staan en verschijnt na
bevestiging precies één keer in het journaal en de export.

## JSON-roundtripacceptatie

De gatewaytests controleren:

- exact 26 JSON-collecties en de geïsoleerde 22 legacy-Excelcollecties;
- GUID- en relatiebehoud;
- integer cents zonder floating-pointconversie;
- datum- en datetimebehoud;
- booleans en afwezige optionele velden;
- UTF-8-tekst met accenten;
- cluster-, actie- en budgethistoriek;
- verslag- en report-itemsnapshots;
- leesbare pretty-printed uitvoer;
- verkeerde extensie en blocking validation.

## Overlegcyclus

`e2e/meeting-cycle.spec.ts` gebruikt een synthetische vergadering. De test
doorzoekt meerdere pagina’s suggesties op mobiel, wijst een eigenaar toe,
voegt een deelnemer toe en gebruikt Focus. Beide routes voor een vervolg
controleren de datum. De test controleert ook het automatische datumnummer,
de handmatige nummerkeuze en de link vanuit een definitief verslag.

`src/tests/meeting-management.test.ts` en `src/tests/meeting-journal-flow.test.ts`
controleren dubbele vervolgen, datumvolgorde bij bewerken, de maandgrens,
een dubbel aangeboden vast punt, privénotities en de ongewijzigde historische
verslagregels na een JSON-overdracht.

## Playwright-hoofdflows

- JSON openen en sessie herstellen;
- dashboard, portfolio en projectdossier;
- instellingen en nieuw project met inline structuur;
- topics, updates en beslissingen;
- inline actor toevoegen aan een update met behoud van ingevoerde tekst;
- acties en actiehistoriek;
- planning, globale cijferstrook, Gantt en afhankelijkheden;
- Ganttselectie in een rechterpaneel zonder routewissel en topictiming met
  start- en einddatum;
- timingitem als nieuw topic, fase- en assetinvoer vanuit de projectplanning en
  de portfolio-wissel tussen Planning en Capaciteit;
- gecombineerde planningboom/Gantt, uitklappen en URL-herstel van filter en zoom;
- budget, correcties en topicimpact;
- overleg, agenda en definitief verslag;
- project en topic vanuit het brondossier voor overleg inplannen;
- master save/reopen met alle relaties;
- responsive en toetsenbordtoegankelijke productiepreview;
- GitHub Pages repositorybase.
- commandolaag en globale “+ Nieuw”-acties;
- “Mijn werk” met directe statusupdate;
- compacte portfoliofilters, snelle selectie en filterchips;
- canonieke projecteditor vanuit planning met behoud van omvang en terugkeerroute;
- bescherming tegen verlies van niet-bewaarde project- en overleginvoer;
- volledige topicbewerking met behoud van broncontext en historiek;
- rechtstreeks adresseerbare topic- en actiedetails;
- persistente hash-querycontext voor instellingen, acties, planning, budget en
  overleg;
- lokale benoemde weergaven, tabeldichtheid en kolomzichtbaarheid zonder
  wijziging van operationele JSON of dirty state;
- recente dossiers en favorieten in de applicatieshell;
- sneltoetsen voor zoeken, contextgevoelig creëren en hulp;
- contextuele topic-, actie- en overleginvoer met geldige vaste broncontext en
  veilige terugkeerroute;
- expliciete actiebulkmutatie met individuele actiehistoriek;
- vervolgoverleg met bronrelatie, gelijke scope en carry-over van uitsluitend
  open, gekoppelde agendapunten.

Screenshots komen alleen in `test-results` en bevatten uitsluitend synthetische
data.

## Performance

`npm run audit:performance` bouwt een synthetische grote state en meet:

- normalized indices;
- portfolio- en dashboardqueries;
- globaal zoeken en project openen;
- acties, Gantt en budgetaggregaties;
- volledige JSON-serialisatie en -validatie bij opnieuw openen;
- bestandsgrootte en heapgebruik;
- recordcount na roundtrip.

Richtwaarden op de huidige synthetische set:

- gewone geïndexeerde query: < 150 ms;
- JSON opslaan: < 5 s;
- JSON opnieuw openen en valideren: < 10 s;
- blocking issues: 0;
- recordcounts na roundtrip: gelijk.

Een overschrijding is een profiling-signaal en geen reden voor stille
validatieversoepeling.

## Privacy- en release-audit

`npm run audit:release` blokkeert:

- onverwachte netwerk-API's in runtimecode;
- operationele spreadsheets buiten de synthetische legacyfixtures;
- operationele OLV-JSON-bestanden buiten de synthetische JSON-fixturemap;
- datafiles in `dist`;
- `.env`-bestanden, mogelijke secrets en niet-synthetische runtime-e-mails.

De buildtest controleert aanvullend dat repositorybase-assets bestaan en dat
geen Excel-worker of ExcelJS-chunk in de productie-assets verschijnt.

## Handmatige acceptatie

`meeting-journal-flow.test.ts` controleert vrije volgorde, aaneengesloten
groepering, JSON-heropening en bevroren verslagmarkeringen.
`meeting-journal-layout.spec.ts` doorloopt slepen, bestaande historiek, nieuwe
update/actie/topic en verslagopbouw op 1440, 768, 390 en 320 px. De test bewaart
schermbeelden en agenda-/verslag-PDF in de genegeerde map `test-results/`.

Voor release:

1. start een nieuwe gegevensset;
2. beheer hoofdstuk, cluster, actor en keuzelijsten;
3. maak een project met en zonder cluster;
4. doorloop dossier, topic, actie, planning, budget en overleg;
5. bewaar als JSON en open de download opnieuw;
6. controleer dirty/saved-status en refreshherstel;
7. controleer 1920, 1440, 1280, 1024 en 768 px;
8. controleer toetsenbord, focus, labels, lege states en Nederlandstalige fouten;
9. controleer dat DevTools Network geen projectdata verzendt.
10. controleer dat budgetgroepen, topiccontext en overlegzijpanelen zonder
    contextverlies openen en sluiten, en dat focusmodus het centrale punt
    dominant maakt.

Nieuwe gerichte regressies controleren conceptverslagopbouw zonder huidige
actor, brongebonden actie-/beslissingslagen, XS-XXL/VTE-samenvatting,
inklapbare portfoliohiÃ«rarchie en audit-safe archiveren van topic en budget.

## Eigen velden en draagbare portfolioweergaven

`e2e/object-catalog.spec.ts` controleert kernvelden, verwante objecten, eigen groepswaarden en de objectkeuze op 320 px. Dezelfde browsertest controleert tabelinvoer, typeknoppen, plakken, annuleren en herstellen. `custom-field-table.test.ts` controleert volledige en geweigerde plakacties, de verplichte velden bij celwijzigingen, groepsbereik en actiehistoriek. De tests in `customization.test.ts` controleren ook de overlap tussen oude en gedeelde groepsvelden, naambescherming en een volledige JSON-rondgang. De topictest laat de aanvullende context leeg.

`customization.test.ts` controleert veldtypes, verplichting, hernoemen,
archiveren, gebruikte keuzes/types, verkeerde relaties, schema-1.2-migratie,
weergavebeheer, numerieke sortering en semantisch openen–wijzigen–opslaan–heropenen.
`custom-fields-portfolio.spec.ts` doorloopt veldbeheer, projectinvoer,
kolomkeuze en -volgorde, opgeslagen filters, sortering, groepering en JSON-herstel.
Desktop- en mobiele screenshots gebruiken uitsluitend synthetische data.
Portfolioweergaven wijzigen nu wel de operationele JSON en dirty state; de
bestaande tests voor lokale voorkeuren van andere pagina's blijven geldig.

### Projectjournaal op telefoon

De automatische cameratestroute gebruikt een synthetische videostream en
controleert stoppen, herschikken, ongedaan maken en export/herimport.
Controleer op een echte telefoon en laptop via HTTPS ook weigeren van
toestemming, camera starten, draaien, annuleren en een foto kiezen. Gebruik
een neutraal object. Controleer met een lange titel en het schermtoetsenbord
dat onderwerp en verzendknop bereikbaar blijven.

## Overlegjournaal

De test in `e2e/journal-camera.spec.ts` gebruikt een gesimuleerde camera op 390 px en controleert navigatie, conceptbescherming, invoer in T-000, actiedeadline, vraag, beslissing en de terugkeer naar het project na JSON-heropening. Foto's blijven buiten de verslagtekst. Controleer bij ingebruikname ook de cameratoestemming en opname op een echte telefoon. `src/tests/meeting-journal-flow.test.ts` controleert de compacte historiek bij een vervolgoverleg.

## Dossieromzettingen

De synthetische tests in `src/tests/dossier-conversion.test.ts` controleren onder meer heropening, dubbele codes, financiële en planningskoppelingen, P-000, conceptagenda's en definitieve rapporten. De browserproef in `e2e/dossier-conversion.spec.ts` doorloopt voorstellen, annuleren en bevestigen in beide richtingen. De synthetische taakafhankelijkheid is in deze positieve proef verwijderd. Een afzonderlijke negatieve test controleert dat een gesplitste afhankelijkheid de omzetting blokkeert.

## Regressie van de compacte overzichten

`e2e/workspace-hardening.spec.ts` controleert overzichten bij 1440, 768 en 390 pixels. De extra proef bij 320 pixels wist een actief filter, opent globaal zoeken, controleert de focus en het resultaat en zoekt een actor via de mobiele categorieknop. Controleer daarnaast de wissel tussen projectinspectie en Gantt na het laden van de editor.

Gebruik voor een snelheidsvergelijking de synthetische gegevens uit `scripts/performance-audit.ts`. Wissel de oude en de nieuwe zoekfunctie af in hetzelfde proces, sla twee opwarmrondes over en vergelijk de mediaan van zeven metingen. Controleer dat de volledige resultaten en hun volgorde overeenkomen. Vergelijk zowel een brede term (`project`, 18 treffers met de standaardlimiet) als een specifieke code (`TOP-500-10`, 8 treffers). Tel voor de initiële JavaScript-grootte de onbewerkte bytes van de scripts en modulepreloads uit de gebouwde index.

## Actieregister · fase 5A

De test in `src/tests/action-register.test.ts` controleert de planningprojectie, een gewiste datum, een ongewijzigd record en een ongeldige eigenaar. De browserproeven in `e2e/action-register.spec.ts` gebruiken synthetische gegevens met twee actoren. Ze controleren de persoonlijke telling, de algemene projectbron en een topicbron, terugkeer met focus en filter, inline wijzigingen, historiek, export en heropening. Een tweede proef verdeelt 52 persoonlijke acties over twee pagina's en controleert de begrenzing van bulkacties. De schermproeven gebruiken 1440, 390 en 320 pixels.

## Mijn werk · fase 5B

- Controleer met `portfolio-dashboard.test.ts` de grens tussen maandag en zondag. Enkel open eigen acties tellen mee.
- Controleer met `meeting-management.test.ts` de bereikbeperking, dubbele koppeling, de oorspronkelijke actie, het definitieve verslag, doorschuiven vóór en na afronding en heropening van JSON.
- Draai `e2e/my-day.spec.ts` met de klok op maandag. Deze proef doorloopt de vijf selecties, de terugkeer uit het register, de keuze van één passend overleg en de aparte actie in voorbereiding en vergadering. De test gebruikt synthetische gegevens en controleert op horizontale overloop bij 320, 390 en 1440 pixels.

## Capaciteit · fase 6A

De planningtests controleren deeltijd, overlappende afwezigheid, een volledig afwezige week, weekenduren, maandgrenzen, dagpieken en het onderscheid tussen raming en inzet. De browserproef in `e2e/capacity-hours.spec.ts` controleert een projectfilter met inzet elders, de conflictfilter en de maandweergave. Controleer op 320, 390, 768 en 1440 pixels dat alleen de tabel horizontaal schuift.

De prestatieproef meet de week- en maandberekening voor 100 personen met 500 toewijzingen over 2027. Dit meet de querytijd zonder het tekenen van de tabel.

## Fasetabel · fase 6B

De diensttests in `planning-management.test.ts` controleren een volledige en gedeeltelijke inzet bij verschuiven en inkorten, ongeldige datums, beide kanten van een afhankelijkheid, cycli en het losmaken van een voorganger.

`e2e/wbs.spec.ts` bewerkt de inzet, controleert de capaciteit en de vooringevulde toewijzing, annuleert een sleepbeweging, bevestigt een weekverschuiving via het toetsenbord en heropent de JSON met dezelfde ID en een onbekend veld. De proef vergelijkt ook de budgetregels en correcties vóór en na de planningswijziging en controleert horizontale overloop op 320, 390, 768 en 1440 pixels.

## Budget uitgeschakeld · 14 december 2026

De productieproef in `e2e/phase7-budget.spec.ts` opent een synthetisch bestand met een topicgebonden bedrag, een extra veld en een correctie. Ze controleert oude adressen, de projecttabs, het overzicht en het mobiele menu. Na export moeten zowel de records als de mutaties ongewijzigd zijn. De domein- en importtests blijven actief. De geïsoleerde tests van de budgetpagina’s zetten de schakelaar lokaal aan.

## Opvolgacties na de agenda

De test in `meeting-journal-flow.test.ts` vergelijkt de volgorde van drie acties voor twee verantwoordelijken in agenda en verslag. Een vierde actie is uitgevinkt. De test controleert de positie van de voortgangsnotitie en de gedeelde inhoud voor pdf en Outlook. De browserproef in `meeting-journal-layout.spec.ts` controleert de plaats onder de agenda en de selectie op verschillende schermbreedtes.

## Projectvelden

`src/tests/project-fields.test.ts` controleert standaardgedrag, beschermde kernvelden, onafhankelijke zichtbaarheid, vereiste velden, validatie van geplakte reeksen, archivering en heropening met behoud van veld-ID's en volgorde. `e2e/project-fields.spec.ts` gebruikt een synthetisch bestand. De test wijzigt opties en volgorde, controleert het smalle scherm en de kolomkeuze, wijzigt een waarde in het eigenschappenpaneel en in Portfolio en heropent de download.

## Herstel en tabbladen

Voer `npx playwright test session-reliability journal-camera` uit voor een gerichte controle met synthetische gegevens.

- Herlaad twintigmaal onmiddellijk na een zichtbare bijdrage. Controleer de laatste regel na elke herstart en vergelijk alle twintig regels met de JSON.
- Herstel een kladactie met deadline op 390 px en een overlegbijdrage met foto. Verstuur eenmaal en controleer dat het klad verdwijnt.
- Probeer dezelfde gegevensset via een hernoemde JSON en via herstel in een tweede tabblad. Schrijf daarna nog iets in het eerste tabblad. Sluit dit en neem de bewerking over. Controleer de nieuwste tekst en het klad.
- Gebruik ook twee verschillende gegevenssets met dezelfde bestandsnaam en een export naar een schoon browserprofiel.
- Simuleer een volle opslag en ontbrekende Web Locks. Controleer de waarschuwing, de download en bij herstelbare fouten de herhaling van de schrijfactie.

De test in `session-persistence-errors.test.tsx` laat twee schrijfacties apart afronden. De eerste voltooiing mag de tweede nooit als bewaard aanduiden.

## Sessie 5 · Actieopvolging

- De tests voor actiebeheer controleren het onderscheid tussen deadline en opvolgdatum, lege datums, ongeldige invoer, de historiek en het bewerken van tekst.
- De tests voor het overlegjournaal controleren de selectie per vergadering, uitsluitingen, afhandeling en één vermelding van een actie bij meerdere vergaderingen.
- De JSON-proef opent een synthetisch bestand met schema 1.3, wijzigt een actie, downloadt met schema 1.4 en vergelijkt de heropende acties en hun historiek.
- De browsertests in e2e/meeting-cycle.spec.ts, e2e/my-day.spec.ts en e2e/action-register.spec.ts doorlopen de eigenaarswissel, opvolgdatum, dagkeuze, mobiele details, bronroute, afvinken en teruglezen in het projectjournaal.

De herlaadproef in e2e/session-reliability.spec.ts controleert na iedere heropening de bevestigde journaalregel en het lege invoerveld. De laatste export moet alle twintig bijdragen elk precies één keer bevatten. Een tweede proef reconstrueert de vroegere opslag met één herstelkopie en controleert het behoud ervan bij de eerste opslag van een ander bestand.

## Praktijkproeven voor Instellingen

- Verplaats geneste groepen naar een andere tak en naar het hoogste niveau. Archiveer de lege ouder en heropen een export. Vergelijk ook de projecthistoriek.
- Selecteer met Shift twee projecten met een verschillende status. Wijzig één gedeeld veld, open het dossier en keer terug. Controleer selectie, paneel, beide statussen en het menu Projectacties.
- Voeg een actor met meerdere teams toe. Filter, kies een opvolger, annuleer en bevestig daarna. Test met een gedeeld conceptoverleg en met geregistreerde aanwezigheid. Bewerk het overleg en maak een vervolg. Controleer de oorspronkelijke aanwezigheid en de nieuwe deelnemerslijst na heropenen.
- Controleer de samenvoeging van twee projecten op losse bijdragen, dubbele topiccodes en eigen velden. Controleer de weigering bij een niet-overdraagbare planning of bij het verwijderen van een gekoppeld project.

Gebruik uitsluitend synthetische gegevens in tests en builds. De browserproeven staan onder meer in `e2e/settings-practice.spec.ts` en `e2e/ux-optimization.spec.ts`.

## Eigenschappenpaneel

- Controleer met een leeg en een geopend bestand of de rechterstrook alleen in de werkruimte verschijnt en de knop op telefoonbreedte in de navigatie staat. Zet het paneel vast en wissel tussen Mijn werk, Portfolio, Acties, Planning, Overleg en Instellingen. Controleer Nieuw, zoeken en Escape.
- Controleer op desktop ook met de scheiding versleept, op 960 px en op telefoonbreedte. De pagina mag niet horizontaal verschuiven. Tabellen en tijdslijnen mogen binnen hun eigen vak scrollen.
- Klap een gedeeltelijk ingevuld formulier in en open het opnieuw. Open een actor vanuit het project en keer terug. Controleer de invoer en dat alleen het voorste formulier tabfocus krijgt.
- Open een overleg via de datum, vervolg via de titel en voeg een agendapunt toe. Controleer dat de agenda haar plaats behoudt. Bewerk een bestaande actie met Tab en draai de wijziging terug.
- Selecteer in een lang journaal de onderste bijdrage, klap in en selecteer dezelfde rij. Kies een andere rij met de spatiebalk. Controleer de inhoud en de vaste positie van het paneel. Vul een vraag in en probeer naar T-000 te gaan. Controleer zowel verder bewerken als verwerpen.
- Vul een bestandsverwijzing met lange notities in bij een paneel van 310 px en op schermen van 390 en 320 px. Controleer de vijf afzonderlijke veldrijen. Open de correctie en vergelijk datum en tekst.
- Wissel in de projectplanning van een onbewaard timingitem naar een fase. Annuleer en controleer de titel. Sla daarna op en controleer de volgende selectie.
- De geautomatiseerde controles staan onder meer in `e2e/inspector-dock.spec.ts`, `e2e/phase6-planning.spec.ts`, `e2e/meeting-cycle.spec.ts` en `src/tests/meeting-workspace.test.tsx`.

## Reeksen, losse punten en historiek

- Controleer met `meeting-calendar.test.ts` onder meer de overgang via februari, tussenvoegen, doorschuiven naar een al geplande vergadering, koppelen na afsluiten en behoud van versies na een JSON-rondreis.
- Controleer met `meeting-cycle.spec.ts` een leeg ad-hocoverleg, bevestiging bij verwijderen, het invoegen en toewijzen van een vrij topic, een vrije actie en de download van een herkenbare reconstructie.
- Bekijk in een praktijkbestand één oude datum met en één zonder opgeslagen verslagtekst. Controleer bij export de gekozen versie en herkenbare aanduiding van ontbrekende informatie. Wijzig daarna de projectkoppeling en vergelijk een eerder definitief verslag.

## Journaal en rechtstreeks agenderen

De proeven in `journal-scheduling.test.ts` controleren de gegevensrelaties, een bestaande agenda, opnieuw inplannen, de actiegroepering en de opgeslagen verslagversie. De browserproeven in `journal-round.spec.ts` combineren de filterstanden met inklappen, afsluiten, heropenen, eigen benamingen en een JSON-rondgang. Controleer ook een smal scherm, een overleg met een bestaand topic en de keuze van een actie uit een lange lijst overleggen.

De browserproeven in `inspector-dock.spec.ts` en `journal-round.spec.ts` controleren ook de focus bij pijltjestoetsen, opnieuw openen bij de gekozen cel, visuele opmaak, tekst aanpassen, een eigen actie aanmaken, filteren, downloaden en archiveren. `meeting-journal-layout.spec.ts` controleert meteen na de invoer de knop voor een nieuw topic. `journal-rich-text.test.tsx` controleert selecties, onvolledige regels, regeleinden en de behandeling van links en HTML. Controleer bij lang tekstwerk op een telefoon ook het schermtoetsenbord.

## Actoren en teams

De tests in `settings-page.test.tsx` en `settings-management.test.ts` controleren groepsinvoer uit Excel, gedeelde rijen, afgehandeld werk, de huidige gebruiker, de planningskoppeling en JSON-heropening. De browserproeven in `e2e/settings-practice.spec.ts` testen sortering per kolom, inklappen, de schakelaar, de overgang naar het eigenschappenpaneel en het annuleren en bevestigen van een overdracht.

Controleer bij een praktijkproef ook een oud-medewerker die een verslag schreef. Vergelijk de opgeslagen versie vóór en na overdracht, open de JSON opnieuw en kijk onder Inactief. Gebruik een kopie van het werkbestand.

## Veldbeheer per object

- Controleer met `src/tests/field-groups.test.ts` de uitwisseling via JSON, onbekende actortypes, foutieve groepstoewijzing, behoud van veldwaarden, filters en historische overleggen.
- Controleer met `e2e/field-groups.spec.ts` het aanpassen van een actortype, twee groepen in het eigenschappenpaneel, het verplaatsen van een ingevuld veld, de mobiele actietabel en hernoemen op een projectfiche.
- Controleer met `e2e/custom-fields-portfolio.spec.ts` dat het sluiten en opnieuw openen van het topicpaneel de opgeslagen waarde teruggeeft.

## Portfolio en structuurbeheer (F33 en F34)

- In `e2e/portfolio-structure.spec.ts` vergelijkt de browser de linkerrand van korte en lange topiclinks met die van de projecttitel. Controleer ook een bredere code, horizontale scroll en het openen van een topic.
- Maak via de plus van een ingeklapte groep een lege subgroep en daarin een project. Test ongedaan maken en op een smal scherm annuleren en toevoegen.
- Wissel met een actieve zoekterm tussen de drie beheervormen en het overzicht. Controleer de open topics, invoer die buiten de filters valt en de waarschuwing voor onbewaarde invoer. Controleer de oude link vanuit Instellingen.
- Test via `e2e/structure.spec.ts` ook invoer op een lege kaart, plakken, slepen en ordenen. De proeven voor projectstart, velden, eigenschappen en samenvoegen gebruiken de gedeelde beheerplek.

## Projectjournaal en paneelstand

De proeven in `inspector-dock.spec.ts` en `journal-round.spec.ts` controleren dat een selectie de rechterbalk dicht laat, ook bij herselectie en na tien rijwissels. Open de balk om de laatste selectie te bekijken. Bij een open paneel blijft de fiche de rij volgen. Controleer daarnaast dubbelklik, F2, het potlood op telefoon, annuleren, tekst bewaren en een bijdrage toevoegen op 1440, 1024 en 390 pixels. De ingeklapte balken delen op desktop dezelfde breedte en de pictogrammen staan op gelijke hoogte.

## Tijdlijn en snelkeuze

In `journal-round.spec.ts` controleert de proef voor snelkeuze alle vier de soorten, de positie van het tekstveld en het behoud van tekst en focus. Dezelfde proef verplaatst een actie naar een vroegere datum en controleert de volgorde, registratiedatum, deadline en het terugdraaien van de wijziging. Controleer daarnaast in een lang topic de uitlijning van alle soorten, ook met open eigenschappenpaneel en op 320 en 390 pixels.

## Topics ordenen en bijdragen verplaatsen

Controleer in `journal-board.test.ts` de volgorde binnen de groepen. In `journal-round.spec.ts` worden topics verplaatst met een actieve filter. Controleer na het wissen van de filter en het heropenen van JSON de positie van verborgen topics en de punaises. De telefoonproef verplaatst een bijdrage via de zoeklijst naar een ingeklapt topic en controleert ook ongedaan maken.

## Regressies van de integrale controle

`overhaul-integrity.test.ts` doorloopt iedere ondersteunde snapshotversie,
versieconflicten vóór migratie, anonieme overdracht en traceerbare eigenaarswijziging,
met semantische JSON-roundtrips. `action-state.test.ts` vergelijkt incrementele
indices met volledige normalisatie en controleert het behoud van ongewijzigde
referenties. `browser-json-import.test.ts` controleert foutafhandeling en het
beëindigen van workers. `release-audit.test.ts` gebruikt geïsoleerde tijdelijke
mappen voor compacte JSON, BOM, Unicode-escapes, fixtures en ontbrekende builds.

De UI-tests gebruiken `test-router.tsx`: eerst renderen, dan echte dynamische
imports afwachten binnen async `act`. Navigatieklikken volgen dezelfde grens.
Iedere gemaakte router wordt na de test verwijderd, ook na een gefaalde assertion.
Een querytimeout verlengen is geen vervanging voor deze synchronisatie.

`e2e/overhaul-audit.spec.ts` controleert schema-1.3-herstel inclusief klad en een
representatieve grote import op een 390 px werkruimte. De proef rapporteert de
tijd tot importpreview en actie-wijziging inclusief lokale opslag in een attachment.
De verwijderproef selecteert de gegevensset expliciet en controleert zowel een
actieve schrijver als een gewijzigde kopie sinds de preview, vóór opnieuw bevestigen.

`npm run audit:performance -- --representative` voegt documenten, fotopayloads,
agendapunten en verslagregels toe. Beide benchmarkvarianten meten ook een kleine
actiemutatie en de herstelschrijfview. De kloktijden zijn lokale metingen, geen
telefoonhardwaregaranties. De releasecontrole vereist een vooraf gemaakte build.
