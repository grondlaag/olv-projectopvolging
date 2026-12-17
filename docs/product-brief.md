# Productbrief — OLV Projectopvolging

## Productdoel

OLV Projectopvolging vervangt een moeilijk beheerbare spreadsheet/VBA-oplossing
door een rustige, relationele en volledig lokale webapp voor een zorg- en
bouwcontext.

```text
React-app = gebruikersinterface en werkruimte
JSON      = draagbaar operationeel gegevensbestand
IndexedDB = lokaal sessieherstel
```

De app draait statisch op GitHub Pages. Er is geen backend, loginserver,
serverdatabase of verplichte cloudservice. Gegevens worden alleen gelezen uit en
geschreven naar een bestand dat de gebruiker zelf kiest.

## Productprincipes

1. De UI is de werkruimte; het bestand is geen UI.
2. JSON openen en opslaan gebeurt volledig client-side.
3. De centrale state is genormaliseerd en relationeel.
4. Onbekende of corrupte relaties worden niet stilzwijgend hersteld.
5. De domein- en applicatielagen zijn onafhankelijk van het bestandsformaat.
6. Nieuwe persistente records krijgen UUID v4.
7. Financiële waarden gebruiken integer cents.
8. Niet-opgeslagen wijzigingen zijn altijd zichtbaar.
9. Context blijft behouden bij inline beheer van groepen en actoren.
10. GitHub Pages bevat uitsluitend code en statische assets.

## Gebruikers en kerntaken

Projectcoördinatoren, projectmedewerkers en portfoliobeheerders moeten kunnen:

- portfolio en dashboard raadplegen;
- hoofdstukken, clusters, actoren en keuzelijsten beheren;
- projecten aanmaken en bewerken, ook zonder cluster;
- topics, actuele stand, updates en beslissingen opvolgen;
- acties en wijzigingshistoriek beheren;
- project- en portfolioplanning bekijken;
- overleg, agenda en versievaste verslagen beheren;
- de volledige gegevensset lokaal bewaren en opnieuw openen.

## Start- en bestandsflow

Zonder geopende gegevensset toont de app een duidelijke startactie:

- **Nieuw** start zonder vooraf ingevulde hoofdstukken.
- **Herstellen** toont de lokale sessie als die beschikbaar is.
- **Openen** start onmiddellijk de bestandskiezer.

Een bestand wordt eerst syntactisch, structureel en relationeel gecontroleerd.
Blokkerende fouten verhinderen openen. Na bevestiging wordt de genormaliseerde
state de enige actieve source of truth.

**Back-up downloaden** bouwt een nieuw, leesbaar UTF-8 JSON-bestand. Opslaan gebeurt alleen
op expliciete gebruikersactie; formulierbewerkingen veroorzaken nooit automatisch
een download.

## Navigatie

De hoofdnavigatie bevat:

- Mijn werk (bestaande route `/dashboard`);
- Portfolio;
- Acties;
- Planning;
- Overleg;
- Instellingen.

Hashrouting ondersteunt GitHub Pages en rechtstreeks herstel van dossiercontext.
Projectoverzicht, topics, journaal en planning hebben stabiele routes
binnen dezelfde dossierkop. Globaal zoeken vindt projecten, topics, acties en
overleg; resultaten openen het concrete record rechtstreeks.

## Instellingen

De instellingen volgen de werkruimtes van de app.

- Algemeen bevat Actoren en teams, Werkruimte, Gegevensbestand en Actorvelden.
- Mijn werk beheert de persoonlijke actor en de standaardperiode.
- Portfolio bevat de veldinstellingen, de journaalinstellingen en een rechtstreekse link naar het structuurbeheer in Portfolio.
- Acties bevat de actievelden.
- Planning bevat tijdschaal, capaciteitsinterval en de velden van de planning.
- Overleg bevat overlegtypes en de velden voor overleg, deelnemers, agenda en verslag.

Groepen verplaatsen en archiveren behoudt de relaties van de projecten. De actorfiche toont de gevolgen van een overdracht, samenvoeging of verwijdering voor bevestiging. Zie [ADR 037](decisions/ADR-037-instellingen.md).

## Een project starten

Een projectnaam volstaat. De app stelt de eerste vrije code vanaf P-001 voor.
Na aanmaak vanuit Start of met **+ Project** in Portfolio opent het journaal.
Met het plusje bij een groep of vanuit **Structuur beheren** kan de gebruiker ter plaatse verder invoeren. Via Meer gegevens of het
eigenschappenpaneel kan de gebruiker de fiche aanvullen.

## Projecten en groepen

- Een project hoort bij exact één hoofdstuk.
- Een cluster is optioneel en hoort bij hetzelfde hoofdstuk.
- De gebruiker kiest één optionele groep. De projectkop toont het groepspad en laat het weg als er geen groep gekozen is.
- Clusterwijziging sluit de bestaande open historie en opent zo nodig een
  nieuwe koppeling.
- Projectdossiers tonen status, fase, coördinator, planning, topics, acties,
  budgetstatus en clusterhistoriek zonder fake data.

## Topics, updates, beslissingen en acties

- Op desktop volgt het geopende eigenschappenpaneel de actieve projectcel. De gebruiker kan in de tabel verder werken met het toetsenbord.
- Links staat de soort van de bijdrage. Het menu rechts wijzigt de soort. Een eigen soort kan bijvoorbeeld een werfpunt benoemen dat als actie opgevolgd wordt.
- Tijdens schrijven en aanpassen kan de gebruiker dezelfde tekstopmaak toepassen en onmiddellijk het resultaat zien.
- Een topic hoort bij exact één project of cluster.
- Een topic-eigenaar is optioneel en wordt uit de actieve actors gekozen; een
  nieuwe actor kan tijdens de topicinvoer inline worden toegevoegd.
- De actuele stand verwijst naar een eigen current update.
- Bij een update of beslissing kiest de gebruiker expliciet een actieve auteur.
  De ingestelde huidige actor wordt als voorselectie gebruikt, maar is geen
  blokkade wanneer een andere auteur wordt gekozen.
- Historische updates en beslissingen worden append-only bewaard.
- Een update kan in het journaal traceerbaar worden afgesloten en heropend
  zonder de oorspronkelijke bijdrage te overschrijven.
- Acties kunnen bij project, cluster, topic of overleg horen.
- Afgeronde acties vereisen een afronddatum; wijzigingen blijven traceerbaar.

## Planning

Projecten hebben kernplanning. Topics kunnen maximaal één primaire planningentry
hebben; vrije mijlpalen zijn aparte records. Afhankelijkheden zijn initieel
finish-to-start en cycli zijn verboden. Een topic zonder timing verschijnt niet
als geplande Gantt-balk.
Start- en einddatum van een topic worden in de topiccontext beheerd en blijven
opgeslagen in die primaire planningentry.

De globale planning toont zonder projectselectie de planningdekking, het aantal
planningitems en mijlpalen, aandachtspunten en de zichtbare periode. De cijfers
volgen de actieve portfoliofilters. Hoofdstuk, cluster, project en detailregels
staan in één uitklapbare boom naast dezelfde Gantt-tijdslijn.

## Historische budgetgegevens

Sinds 14 december 2026 gebeurt de financiële opvolging buiten de app in Excel. De budgetpagina’s zijn uitgeschakeld. Bestaande bestanden behouden de financiële gegevens en de bijbehorende historiek. Vrije tekst, eigen velden en documenten blijven bruikbaar.

Ieder BudgetRecord hoort bij één project en kan optioneel hetzelfde record aan
een topic koppelen. Daardoor telt topicimpact nooit dubbel. Aggregaties zijn pure
domeinfuncties; meer- en minwerk gebruiken hun type als tekenconventie.
Substantiële correcties maken BudgetMutation-historiek.

## Overleg en verslag

Een agenda bevat bespreekpunten per project of topic. Afzonderlijk geselecteerde
open acties komen onderaan per verantwoordelijke. De gebruiker kan vijf
suggesties per keer bekijken en de rest doorzoeken. Focus opent de vergadering
bij één punt, met de projectcontext en het bijbehorende journaal.

Een gezamenlijke controle signaleert ontbrekende deelnemers en opvolgacties
zonder eigenaar. De verslaggever kan een eigenaar direct toewijzen. Het verslag
controleert ook of er aanwezigen aangeduid zijn. De waarschuwingen blokkeren
het overleg niet. Agenda en verslag kunnen als PDF worden gedownload of met
basisopmaak worden gekopieerd voor Outlook.

Een definitief verslag behoudt zijn eigen inhoud. Vervolg maakt een nieuwe
vergadering met een latere datum of opent de bestaande opvolger. De deelnemers
gaan mee met hun rollen. De aanwezigheid start opnieuw. Zie ADR-035.

Vanuit een project of topic kan de gebruiker in hetzelfde dossier kiezen op welk
toekomstig conceptoverleg het besproken moet worden. De app toont alleen
overleggen waarvan de portfolio-, hoofdstuk-, cluster- of projectscope bij het
bronrecord past. De koppeling is meteen een bestaand `AgendaItem`; er ontstaat
geen tweede overlegrelatie en hetzelfde bronrecord wordt niet dubbel op dezelfde
agenda geplaatst.

## Privacy en beveiliging

- Geen operationele gegevensbestanden in Git of `dist`.
- Geen projectdata in netwerkverkeer.
- Geen browsersecrets of private omgevingsvariabelen.
- IndexedDB is uitsluitend lokaal herstel, geen gedeelde database.
- Externe documenten blijven referenties; de app slaat geen bestanden zelf op.

## Buiten scope

- backend of serverdatabase;
- realtime samenwerking;
- authenticatie en autorisatie;
- plan-pins, interactieve plannen en PDF/SVG-pinfunctionaliteit;
- automatische synchronisatie met O365;
- operationele Excel-import of -export.

## Acceptatie

De release is aanvaard wanneer een gebruiker een nieuwe gegevensset kan starten,
de structuur en instellingen kan beheren, alle bestaande hoofdflows kan uitvoeren,
het resultaat als JSON kan opslaan, opnieuw kan openen en semantisch dezelfde
records en relaties terugvindt. Formatter, lint, typecheck, unit/integratie,
build, Playwright, performance- en release-audit moeten slagen.

## Dagelijkse UX

Mijn werk toont drie werkblokken: persoonlijke open acties, komend overleg en
projecten die aandacht vragen. Projectlinks openen hier direct het dossier.
Het projectoverzicht zet de actuele stand, eerstvolgende actie en het volgende
planningsmoment voorop. Aanvullende informatie staat onder Dossierdetails.
Een nieuwe stand wordt als nieuw Projectstatus-moment bewaard; eerdere bijdragen
blijven beschikbaar. De volledige projectpagina en inspector gebruiken dezelfde
editor, inclusief inline beheer van groepen en actoren. Zie ADR-020 en ADR-034.

De primaire workflow begint bij “Mijn werk” en blijft vanuit elke route
toegankelijk via globaal zoeken en “+ Nieuw”. Portfolio ondersteunt compacte
snelle selecties, inklapbare detailfilters en zichtbare filterchips.
Projectdossiers gebruiken overal dezelfde volledige projecteditor. De editor
keert na bewaren terug naar het dossieronderdeel van herkomst en bewaart alle
projectvelden, inclusief omvang. Niet-bewaarde complexe formulierinvoer wordt
bij interne navigatie en venstersluiten beschermd. Er ontstaat geen tweede
UI-opslagmodel. Een projectstatusmoment is inhoudelijke journaalinformatie en
blijft onderscheiden van de levenscyclusstatus. Deelbare werkcontext zoals
tabs, filters, groepering, zoom en overlegmodus staat in de hash-URL.

De globale “+ Nieuw”-actie volgt de geopende context. In een project verschijnen
direct een projecttopic, projectactie en overleg met vaste projectscope; bij een
topic, cluster of overleg worden alleen relevante contextacties aangeboden.
Sneltoets `N` opent deze laag en `?` toont het compacte sneltoetsoverzicht.

Recente project-, topic- en overlegdossiers staan onder **Snel bereikbaar** en
kunnen lokaal als favoriet worden vastgezet. Acties, planning en overleg
ondersteunen benoemde weergaven op basis van hun deelbare URL-filters. Sterke
tabellen kunnen een lokale compacte dichtheid en relevante zichtbare kolommen
bewaren. Deze persoonlijke werkruimtevoorkeuren zijn apparaatgebonden en maken
geen deel uit van het operationele JSON-bestand.

De actielijst ondersteunt een bewuste bulkhandeling voor eigenaar en status.
Selectie alleen wijzigt niets; na bevestiging gebruikt elke actie dezelfde
validatie en traceerbare historie als een individuele wijziging.

Werkvlakken volgen progressive disclosure. Paginatitel, geselecteerd record,
actuele stand, hoofdstatus, primaire actie en financiële kernfeiten blijven
zichtbaar. Detailfilters, metadata, planningdetails, overlegverleden,
actorbeheer en secundaire acties zijn samengevat en uitklapbaar. Updates,
beslissingen en acties starten vanuit dezelfde compacte composer; er staat niet
op elk scherm permanent een volledig formulier open.

De financiële portefeuille toont vijf controleerbare typesommen en een
ingeklapte hoofdstuk/cluster/projectboom. De overlegverwerking biedt daarnaast
een focusmodus met vorig/volgend punt en een directe markering `Punt besproken`.
Deze UI-state wijzigt de operationele gegevensset niet; alleen expliciete saves
lopen via de bestaande applicatieservices.

## Eigen velden en flexibel portfolio

De veldentabel per werkruimte bevat de instelbare en eigen velden. De kernvelden staan in een uitklapbaar overzicht. Een begrotingscode kan als gewoon eigen tekstveld worden toegevoegd. De hoofdformulieren en centraal recordbeheer ondersteunen invoer.
Portfolio ondersteunt eigen kolommen, volgorde, filters, sortering en groepering
in benoemde weergaven. Die weergaven en de laatst gekozen weergave reizen mee
met JSON; dit vervangt voor portfolio de eerdere apparaatgebonden afspraak.
Berekende velden blijven buiten scope. Zie ADR-021.
