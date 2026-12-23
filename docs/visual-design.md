# Visuele stijl — OLV Projectopvolging

## Ontwerpkarakter

De interface combineert:

- zorgvuldig architectuurdossier;
- hedendaagse zorgomgeving;
- professionele technische projectopvolging;
- rustige redactionele informatievormgeving.

Niet:

- generiek SaaS-dashboard;
- flashy startupapp;
- traditionele grijze ERP;
- kleurrijke consumentenapp;
- dichtgeslibde bouwsoftware.

Kernwoorden:

- rustig;
- deskundig;
- menselijk;
- architecturaal;
- helder;
- redactioneel;
- functioneel;
- betrouwbaar.

## Informatiehiërarchie

Voor de dagelijkse projectflow geldt ADR-020: Mijn werk heeft drie werkblokken,
het eerste dossieronderdeel heet Overzicht en actuele inhoud komt vóór aantallen
en metadata. Dossierdetails zijn standaard ingeklapt. De dossierkop toont status,
fase, coördinator en periode; omvang en voortgang blijven in de details en editor.
Dezelfde projecteditor wordt op een pagina en in het rechterpaneel gebruikt.
Bestandsacties zeggen **Bestand downloaden**; feedback maakt onderscheid tussen
een geopend bestand, een benodigde back-up en een uitgevoerde download.

Deze concrete keuzes vervangen de oudere dashboardindeling en de oude korte
knoptekst Back-up verderop in dit document. De route `/dashboard` blijft geldig.

De gebruiker moet direct zien:

1. waar hij zich bevindt;
2. welk project/topic geselecteerd is;
3. wat de actuele toestand is;
4. wat aandacht vraagt;
5. wat de primaire actie is.

Decoratie is ondergeschikt aan informatie.

## Progressive disclosure

De applicatie toont standaard alleen wat nodig is om toestand, context en de
volgende handeling te begrijpen. Filters, metadata, historiek en secundaire
acties blijven beschikbaar zonder het primaire werkvlak te verdringen.

Gebruik door alle features dezelfde patronen:

- `Collapsible` voor een inhoudelijke sectie met een leesbare samenvatting in
  gesloten toestand;
- `FilterPanel` voor één compacte filterregel en permanent zichtbare,
  verwijderbare actieve filterchips;
- `SidePanel` voor agenda- en contextkolommen die zonder contextverlies kunnen
  worden ingeklapt;
- `KpiStrip` voor één horizontale, rustige cijferstrook;
- `OverflowMenu` voor bewerken, koppelen, timing, favoriet en verwijderen als
  deze niet de primaire handeling zijn;
- `Composer` voor update, beslissing en actie, standaard gesloten achter één
  duidelijke toevoegactie.

Een gesloten sectie verbergt nooit de betekenis van de toestand: titel,
relevante aantallen en noodzakelijke subtotalen blijven in de samenvatting
zichtbaar. Er is per werkvlak maximaal één dominante primaire actie.

## Kleuren

Centrale Grondlaag-tokens:

```css
--color-paper: #f6f4ef;
--color-panel: #ece9e2;
--color-elevated: #fffdf9;
--color-accent: #f2d96b;
--color-accent-soft: #f7edb0;

--color-ink-strong: #171714;
--color-ink: #2b2b2b;
--color-ink-muted: #6a6a64;
--color-ink-subtle: #8a877f;

--color-border: #d6d2c8;
--color-border-strong: #b8b3a8;

--color-success: #456b50;
--color-warning: #8a6324;
--color-danger: #934b43;
--color-info: #4d6972;
```

Het Grondlaag-geel markeert de primaire actie, huidige selectie en functionele
focus. Het is geen algemene decoratiekleur. Bestaande `brand`-aliassen wijzen
centraal naar dit neutrale contract zodat feature-CSS tijdens gefaseerde
migratie coherent blijft.

Controleer WCAG 2.1 AA. Zwarte tekst op geel is verplicht; witte tekst op geel
is niet toegestaan.

Status nooit alleen door kleur.

## Typografie

Voorkeur:

```css
Inter,
system-ui,
sans-serif
```

Compacte metadata, codes, badges en toetsen gebruiken de lokale monostack
`IBM Plex Mono`, `SFMono-Regular`, Consolas, monospace. Externe font-CDN's zijn
niet vereist.

Richtwaarden:

| Element     |  Grootte | Gewicht |
| ----------- | -------: | ------: |
| Paginatitel | 22–26 px |     600 |
| Sectietitel | 18–22 px |     600 |
| Subsectie   | 15–17 px |     600 |
| Body        | 14–16 px |     400 |
| Tabel       | 13–14 px |     400 |
| Metadata    | 12–13 px |     400 |

Body line-height circa 1.5.

Journaal circa 1.6.

## Spacing

Basis 4 px.

```text
4
8
12
16
24
32
48
64
```

Gebruik witruimte vóór extra borders.

## App shell

```text
┌─────────────────────────────────────────────┐
│ compacte header                             │
├────────────┬────────────────────────────────┤
│ navigatie  │ breadcrumb                     │
│            │ titel + contextacties          │
│            │ inhoud                         │
└────────────┴────────────────────────────────┘
```

Navigatie:

- Dashboard;
- Portfolio;
- Acties;
- Planning;
- Overleg;
- Instellingen.

Geen plan-pin.

De shell volgt het Grondlaag-werkbankmodel:

- papierkleur als canvas en verhoogd wit voor de compacte header;
- een inklapbare beige navigatiekolom op desktop;
- een lokaal SVG-icoon en een toegankelijke naam per bestemming;
- een gele actieve bestemming met zwarte tekst;
- recente dossiers onder de primaire navigatie en Instellingen vast onderaan;
- op tablet en mobiel een horizontale navigatiestrook.

Elke route gebruikt dezelfde basisopbouw: `WorkspacePage` voor de
contentbreedte, optioneel `ViewBar` voor weergave/filteracties en
`WorkspaceGrid` voor navigatie, hoofdinhoud en inspector. Features mogen deze
primitieven uitbreiden, maar maken geen afwijkende paginashell.

Hoofdwerkruimtes volgen steeds dezelfde verticale logica:

1. `PageHeader` met context en primaire actie;
2. één `KpiStrip` met feitelijke kerncijfers;
3. indien van toepassing één standaard ingeklapte `FilterPanel`;
4. aanvullende uitleg of weergavebediening;
5. de primaire tabel, boom, tijdslijn of dossierinhoud.

Een feature bouwt geen eigen filterkaart of KPI-tegels. Zoeken, snelle
selecties, detailfilters, opgeslagen weergaven en actieve filterchips leven
binnen dezelfde `FilterPanel`. Actieve filters blijven buiten de ingeklapte
inhoud zichtbaar en afzonderlijk verwijderbaar. `KpiStrip` gebruikt overal
dezelfde label-, waarde- en ondersteunende-teksthiërarchie; kleur is alleen een
aanvullend semantisch signaal.

## Header

Compact.

Bevat:

- productnaam;
- geopend JSON-gegevensbestand;
- dirty indicator;
- duidelijke acties **Openen** en **Downloaden**, met toegankelijke
  namen die JSON expliciet benoemen;
- globale zoekfunctie;
- eventueel current actor.

Geen grote brandingbanner.

## Instellingen

Instellingen is een beheerwerkruimte, geen ruwe database-editor:

- compacte samenvatting bovenaan;
- maximaal vijf duidelijke categorie-tabs;
- hoofdstukken, clusters en actoren als rustige lijsten;
- toevoegen/bewerken in een smalle drawer naast de lijst;
- contextlabels en concrete deactivatiefouten;
- gegevensbestandsstatus en privacy-uitleg in een afzonderlijke sectie.

Inline beheer van groepen en actoren in een project gebruikt dezelfde
drawermaat en laat het hoofdformulier zichtbaar. Geen modalstapeling.

## Kaarten

Alleen bij echte groepering.

- radius 4–6 px;
- dunne border;
- een harde offset-shadow alleen voor verhoogde werkpanelen;
- geen floating card wall.

## Tabellen

- sticky header;
- rustige rijhoogte;
- subtiele horizontale scheiding;
- hover;
- selectie met een zachte gele achtergrond en expliciet tekst-/focuscontrast;
- resizebare kolommen waar nuttig;
- bedragen rechts;
- virtualisatie bij grote data.

Portfolio is primair een sterke tabel/list-view.

## Badges

Compact.

Voorbeelden:

```text
UITVOERING
HOOG
VERTRAAGD
WACHT OP BESLISSING
```

Niet elke metadatawaarde als pill.

## Knoppen

### Primair

- Grondlaag-geel;
- zwarte tekst en zwarte border;
- beperkte radius;
- duidelijke focus.

### Secundair

- verhoogd wit;
- neutrale border;
- zwarte tekst.

### Tertiair

- tekst/icoon.

### Destructief

- terughoudend rood;
- bevestiging.

## Formulieren

- label boven veld;
- hulptekst waar nuttig;
- fout direct onder veld;
- geen placeholder als enige label;
- logische secties;
- complexe form = expliciete save;
- actor/cluster inline toevoegen via drawer/popover.

## Projectdossier

De projectcontext heeft vijf werkruimtes: **Journaal**, **Acties**, **Overzicht**,
**Planning** en **Documenten**. Budget is uitgeschakeld; de opgeslagen financiële
gegevens blijven behouden. De dossierkop en inhoudsbreedte blijven gelijk.
Het Journaal is de primaire werkruimte. De gebruiker kan actieve topics ordenen
en vastpinnen; zonder eigen volgorde geldt oorspronkelijke aanmaakdatum,
nieuwste eerst. Gesloten topics staan in één ingeklapte sectie. Nieuwe
activiteit of heropening verandert de opgeslagen topicvolgorde niet.
Selectie opent een contextpaneel rechts en stapelt dat paneel onder de inhoud op
smalle schermen. Inline bediening krijgt voorrang op modals.

Dezelfde rustige dossierkop blijft zichtbaar op overzicht, topics, journaal,
planning en documenten. De dossierkop toont:

- code;
- titel;
- status;
- fase;
- coördinator;
- planningstatus.

Actuele inhoudelijke toestand krijgt een rustige gemarkeerde zone met een
compacte invoerkaart voor een nieuw statusmoment. Dit staat nadrukkelijk los van
de levenscyclusstatus in de dossierkop.

Split-view:

```text
Topics / secties | centrale inhoud | acties / metadata
```

## Topics

Linkerlijst toont:

- titel;
- status;
- prioriteit;
- eigenaar;
- timingindicator;
- open actiecount.

Selectie via subtiele accentlijn.

Geen grote kaart per topic.

Nieuwe topics tonen de actieve actorselectie als eigenaar met een compacte
inline actie voor een nieuwe actor. Updates en beslissingen tonen de auteurkeuze
altijd zichtbaar; de gebruiker hoeft hiervoor niet eerst naar Instellingen.

## Journaal

Op een smalle werkruimte krijgt de tekst tijdens het bewerken de volledige rijbreedte. Bij een nieuwe actie blijven de invoer en opmaakbalk op hun plaats. De extra velden verschijnen eronder.

Op een open topic blijven de status, kalender, punaise en sleepgreep zichtbaar. Sleep een topic op een andere topicbalk of laat het los in de tussenruimte op de gewenste plaats.

Ieder open topic toont één compacte tijdlijn. Op desktop staan bijdragen van
oud naar nieuw op bijdrage-datum, met `createdAt` als tweede sorteersleutel.
Op telefoon staat de nieuwste bijdrage bovenaan. `updatedAt` verplaatst een
bijdrage niet. Topics zelf volgen de hierboven beschreven topicvolgorde.
Updates, acties, beslissingsvragen en beslissingen
worden nooit in afzonderlijke lanes gegroepeerd. Ze delen datumkolom,
typografie, separators en spacing. Alleen actie, beslissingsvraag en beslissing
krijgen respectievelijk een zeer licht oranje, amber en groen volbreedteaccent.
Multiline Markdown blijft als paragrafen, nadruk, lijsten, links, inline code en
checklists leesbaar. Onder ieder open topic staat een eigen compacte composer.
Selectie opent rechts het contextuele Properties Panel; mobiel wordt dit een
bottom sheet.

## Gantt

- lichte grid;
- compacte rijen;
- duidelijke vandaag-lijn;
- mijlpaal als ruit;
- progress overlay;
- vertraging met icoon/label + kleur;
- beperkt semantisch palet;
- geen regenboogkleuren.

Zoom:

- week;
- maand;
- kwartaal;
- jaar.

De globale planning plaatst vóór filters en Gantt één compacte cijferstrook met
planningdekking, item- en mijlpaalaantallen, aandachtspunten en periode. Dit is
een rustige samenvatting, geen extra dashboard met losse kaarten.

Hoofdstuk, cluster, project en onderliggende planningitems vormen één
uitklapbare boom in de vaste labelkolom van dezelfde Gantt. Er staat geen tweede
hiërarchiepaneel boven de tijdslijn. De disclosure opent onderliggende regels;
de recordnaam en de balk openen rechtstreeks het bronrecord.

## Budget (uitgeschakeld)

De onderstaande beschrijving geldt alleen bij heractivering. De huidige interface laat Budget weg in de navigatie, de dossiers, de topicdetails en de instellingen. Op mobiel blijft Overleg rechtstreeks bereikbaar.

Bovenaan:

- goedgekeurd;
- actuele raming;
- vastgelegd;
- gefactureerd;
- prognose;
- resterend;
- afwijking.

Daaronder tabel.

Grafieken alleen als ze een echte vergelijking ondersteunen.

De globale financiële portefeuille gebruikt bovenaan vijf feitelijke
typesommen: Budget, Raming, Contract, Factuur en Betaling. Dit zijn sommen van
niet-geannuleerde records per exact type en geen impliciete prognose. Nulbedragen
worden als `—` weergegeven. De boom is standaard ingeklapt als Hoofdstuk →
Cluster → Project; gesloten hoofdstukken en clusters tonen projectaantal en de
vijf subtotalen. Filters, aanvullende groepering, uitzonderingen en uitleg over
de aggregatieguardrail zijn progressive disclosure.

## Overleg en verslag

De voorbereiding groepeert brongebonden agendapunten als hoofdstuk → cluster →
project → agendapunt in compacte, inklapbare tekstsecties. De verwerkingsmodus
toont de bespreking centraal. Agenda en eigenschappen zijn zijpanelen die
standaard gesloten zijn; het eigenschappenpaneel opent pas na selectie van een
topic of entry. Op smallere schermen stapelen deze delen. Na save blijft de
composer staan en wordt alleen de invoer leeggemaakt.

Tijdens verwerking toont een compacte vergaderbalk steeds vorig, huidig
punt/totaal, volgend en een dropdownnavigator. De bespreekstatus is een compacte
select met `Te bespreken`, `Besproken`, `Doorgeschoven`, `Ter info` en
`Geannuleerd`; bij doorschuiven is de datum van het volgende overleg zichtbaar.
De composer begint onmiddellijk met `Schrijf verder…` en ondersteunt Markdown,
slashcommando's, vermeldingen, tags en bijlagelinks zonder typekeuze vooraf.
De compacte knoppen hebben toegankelijke namen en zichtbare tooltips. `@` opent
een begrensde lijst met actieve actoren; slash- en actormenu's blijven binnen de
composerflow en veranderen de paginabreedte niet. Markdown biedt schrijfknoppen
en een voorbeeldweergave vóór opslaan.

Agenda en verslag hebben een echte client-side PDF-download met paginanummers.
`Kopieer voor Outlook` schrijft zowel `text/html` als `text/plain` naar het
klembord; browserprint blijft aanvullend beschikbaar.

Het projectjournaal groepeert alleen per echt topic. Binnen een topic blijft de
volledige historische entryflow ononderbroken en standaard zichtbaar. Er wordt
geen fictief "algemeen topic" opgeslagen en er zijn geen afzonderlijke
actie-, beslissing- of historieksecties.

De overlegwerkruimte is tekstgericht en puntsgewijs. Voorbereiding en verwerking
zijn herkenbare modi binnen hetzelfde dossier; ze openen geen keten van modals.
De agenda toont op desktop hoogstens vijf suggesties naast de punten. Op een
smal scherm staat de zoekknop bovenaan en opent hij de lijst op aanvraag.
Een plus voegt het gekozen onderwerp toe. Focus in de overlegkop toont één
punt met zijn projectcontext. Alles toont de volledige vergadering.

Controle bundelt ontbrekende deelnemers en eigenaars. Bij een conceptverslag
kan de gebruiker ook meteen naar Aanwezigheid gaan. Na definitief maken opent
Vervolg de bestaande opvolger of het formulier met de bron en het aantal
over te nemen punten. Een eenmalig vervolg zonder afspraak begint met een
leeg datumveld. De eerste toegelaten dag is de dag na het bronoverleg.

Tabs, werkmodi, filters, groepering, zoom en gekozen verslagversie worden waar
relevant in hash-queryparameters bewaard. Een refresh, browser-terugactie of
gedeelde interne URL herstelt daardoor dezelfde werkcontext.

Projecten en topics bieden `Bespreken op overleg` als compacte contextactie. Een
smalle drawer toont het vaste bronrecord, reeds geplande overlegmomenten en
geldige toekomstige keuzes als rustig opgebouwde radiolijst. De gebruiker kan
een korte bespreekreden meegeven; het dossier blijft achter de drawer zichtbaar.

Het verslag oogt als een professioneel projectverslag, niet als een spreadsheet:

- duidelijke overlegkop met datum en scope;
- dezelfde hoofdstuk-, cluster-, project- en agendapunthiërarchie als de andere
  overlegmodi;
- updates, beslissingsvragen, beslissingen en acties direct onder hun
  agendapunt;
- ingetogen versie- en statusaanduiding;
- ruime tekstkolom en behoud van regeleinden in snapshots.

Printweergave verbergt applicatieshell, navigatie, formulieren en knoppen. Wit
papier, zwarte tekst, zinvolle page breaks en zichtbare versie-informatie zijn
leidend voor browserprint naar PDF.

## Dashboard

Max 4–6 primaire KPI's bovenaan.

Daarna:

- aandacht vereist;
- komende deadlines;
- recente beslissingen;
- budget/planning uitzonderingen.

Geen 20 losse tegels.

De eerste werkinhoud is “Mijn werk”: maximaal acht open acties van de ingestelde
huidige actor, geordend op achterstalligheid en deadline. Een veilige
statuswijziging kan daar direct, met zichtbare sessiestatus.

## Bedieningslaag en contextvaste invoer

De applicatiekop combineert zoeken en handelen:

- Ctrl/Cmd+K of / opent de zoek- en commandolaag;
- een lege zoeklaag biedt de belangrijkste creatieacties;
- “+ Nieuw” houdt project en overleg vanuit elke route bereikbaar;
- “+ Nieuw” toont dossiergebonden acties eerst en scheidt algemene creatie
  visueel met een rustige lijn;
- `N` opent de creatielaag, `?` het sneltoetsoverzicht en Escape sluit de
  actieve bedieningslaag;
- bestandsacties gebruiken menselijke labels “Openen” en “Back-up”, terwijl
  toegankelijke namen het JSON-karakter expliciet houden.

Portfolio toont één zoekveld. Op een telefoon opent het met het vergrootglas.
Filters toont het aantal actieve criteria zodra er een filter is ingesteld.
In het paneel staan de huidige keuzes en snelle selecties zoals Mijn projecten.

Recente en favoriete dossiers staan achter de compacte actie **Snel bereikbaar**
in de hoofdnavigatie. De popover toont maximaal vijf verticale regels,
favorieten eerst. Indien later meer regels worden toegelaten, scrolt uitsluitend
de lijst verticaal. Horizontaal scrollen is hier niet toegestaan. De ster is een
secundaire bediening en het volledige tekstlabel blijft het primaire klikdoel.

Portfolio toont benoemde weergaven onder de werkruimtenaam. Kolommen en
Weergave openen afzonderlijke panelen. Code en projectnaam blijven zichtbaar. Een actieve bulkselectie toont
één sticky werkbalk boven de tabel met aantal, wijzigingsvelden, bevestigen en
wissen. Selections mogen geen domeinmutatie veroorzaken vóór bevestiging.

“Project bewerken” opent vanuit elk dossieronderdeel dezelfde volledige editor.
Na expliciet bewaren keert de gebruiker terug naar het onderdeel van herkomst.
Een afwijkende verkorte editor is niet toegestaan, omdat verborgen velden dan
onbedoeld verloren kunnen gaan. Bij verlaten met niet-bewaarde invoer verschijnt
een rustige keuze tussen verder bewerken en invoer verwerpen.

## Responsive

Desktop primair.

Tablet:

- navigatie inklapbaar;
- split-view wordt drawer;
- tabellen horizontaal scrollbaar;
- Gantt horizontaal scrollbaar.

## Motion

Alleen functioneel.

Respecteer `prefers-reduced-motion`.

## Uniform werkruimte- en inspectorcontract

Boven 64 rem staat de navigatie naast het werkvlak. De knop Werkruimtes
schakelt tussen tekst met pictogrammen (11 rem) en enkel pictogrammen
(3,75 rem). Deze keuze blijft in de lokale werkruimtevoorkeuren en verandert
de gegevensset niet. Tot en met 64 rem staan de zes hoofdbestemmingen en
Instellingen in één vaste rij. Op de smalste schermen blijven de toegankelijke
namen en de actieve markering behouden. De bovenrand van vaste panelen volgt
de gedeelde variabele `--workspace-top`.

In Portfolio delen zoeken, Filters, Kolommen, Weergave en Project één
werkbalk van 46 pixels. Kleine schermen gebruiken pictogrammen met toegankelijke
namen en houden de navigatie in een inklapbare strook links. De tabel scrolt afzonderlijk en de groepskoppen blijven
bij horizontaal scrollen bereikbaar. De breedteregels gelden uitsluitend
binnen de portfoliotabel omdat de agenda dezelfde hoofdstukklassen gebruikt.

Het menu Nieuw opent ook met N. Gebruik de pijltjes, Home en End om een
keuze te maken en Escape om terug te keren naar de knop. Bij een klik of
focuswissel buiten het menu sluiten de keuzelijst en de zoeksuggesties.

Binnen een werkruimte opent één klik op een herkenbaar record standaard een
floating eigenschappenpaneel rechts. De onderliggende selectie, filters,
sortering, zoom en scrollcontext blijven zichtbaar. Projecten en acties gebruiken
een gedeelde, URL-gestuurde recordselectie; planning bewaart zijn geselecteerde
rij eveneens in de hash-query. Een expliciete actie `Open volledig dossier` mag
naar een gespecialiseerde werkruimte navigeren.

Inspectors gebruiken consequent:

- een rustige bovenbalk met recordtype, titel, context en `Sluiten`;
- een breedte van ongeveer 30–34 rem op desktop en de volledige breedte op
  mobiel;
- `Escape` om veilig te sluiten;
- bescherming tegen verlies van niet-opgeslagen complexe invoer;
- een vaste actiestrook met opslaan en annuleren;
- behoud van het paneel na het opslaan van een bestaand record;
- duidelijke hover- en toetsenbordfocus op recordtriggers.

Projectdossiertabs staan vóór de uitgebreide samenvatting en blijven op desktop
sticky onder de globale navigatie. KPI's blijven compact zodat inhoud snel in
beeld komt. Hoofdnavigatie verandert de werkruimte; een recordklik inspecteert
of bewerkt een record binnen de huidige werkruimte.

De globale zoekresultaten behoren tot de applicatieheader en liggen altijd boven
de hoofdnavigatie en dossiernavigatie. Een nieuwe sticky navigatielaag mag zoeken
nooit bedekken of de klikdoelen van de zoeklaag onderscheppen.

Project-, topic- en actie-inspectors gebruiken hetzelfde vaste rechterpaneel,
dezelfde kop, veldhiërarchie en actiestrook. Een actie gebruikt in het Journaal
en in de globale actielijst dezelfde volledige actie-editor. Projectacties zonder
topic blijven echte projectacties en verschijnen in het Journaal in een aparte
sectie; er wordt hiervoor geen fictief topic opgeslagen.

## Assets op GitHub Pages

- voorkeur systemfont of lokaal gebundeld font;
- geen verplichte externe font-CDN;
- iconen lokaal gebundeld;
- assets werken onder Vite base path.

## Aanvullende interactiepatronen

- Portfoliohoofdstukken en clusters zijn standaard open en apart inklapbaar.
- Ganttlabels en balken zijn hetzelfde klikdoel naar hun bronrecord.
- Een klik op een Ganttlabel of -balk opent het rechter detail- of
  bewerkpaneel en veroorzaakt geen routewissel.
- De XS-XXL-band toont aantallen en indicatieve VTE zonder extra chartwand.
- Topicdatums breken op smalle breedte af zonder titel of metadata te overlappen.
- Agenda- en verslag-PDF gebruiken een rustige documentkop, metadataband,
  sectiescheidingen, ruime tekstkolom en paginanummers.

## Werkruimte-audit

Overleg gebruikt een vrije agendavolgorde met slepen en verplaatsknoppen.
Opeenvolgende punten delen per niveau een hoofdstuk-, cluster- en projectkop,
met de uitklapbare portfolio-opmaak. De tab Overleg
toont een doorlopend journaal met dezelfde composer en eigenschappen als het
projectjournaal; de puntenlijst is standaard ingeklapt. De open acties van de
agenda staan onderaan per verantwoordelijke. Nieuwe
bijdragen krijgen een tekstlabel en vetdruk, ook in de verslagsnapshot en export.
Op smalle schermen staan verplaatsknoppen boven de agendatekst en lopen
verslagknoppen door op een volgende regel. Zie ADR-019 en ADR-023.

Het journaal gebruikt doorlopende topics met subtiele scheidingslijnen. Actoren,
planning en bestandsverwijzingen openen hun eigen bronpaneel. Gesloten topics
blijven doorzoekbaar en een directe entrylink opent de betreffende groep.
Projectformulieren tonen na opslaan een schone formulierstatus en beschermen
niet-bewaarde invoer bij navigatie. Op mobiel zijn dossierkoppen compacter en
verschijnen recordpanelen onderaan met scrollbare inhoud.

## Velden en portfolioweergaven

In **Objecten en velden** staat de objectkeuze naast de kernvelden, gegroepeerd per onderdeel. Op smalle schermen vervangt een keuzemenu de lijst en staat de toelichting onder elk veld. De kolom ‘Bij aanmaak’ onderscheidt eigen invoer en keuzes van voorgestelde en afgeleide gegevens. Gerelateerde objecten zijn rechtstreeks bereikbaar. Bij Projecten zijn de instelbare velden onmiddellijk zichtbaar. Elders starten de aanvullende velden ingeklapt. Systeemgegevens starten overal ingeklapt. Eigen velden staan in bewerkbare rijen met zichtbare typeknoppen en een lege invoerrij. In de waardentabel blijft de naamkolom links staan tijdens horizontaal scrollen. Zie [Objecten en velden](objecten-en-velden.md).

Portfolio gebruikt
‘Kolommen’ voor rechtstreekse selectie. Kolomvolgorde
ondersteunt slepen én gelabelde verplaatsknoppen. Dynamische gridbreedtes volgen
de zichtbare kolommen; de tabel kan horizontaal scrollen. Zie ADR-021.

## Capaciteitstabel

De week- of maandkolommen scrollen binnen de capaciteitstabel. De eerste
kolom met de assetnaam blijft links in beeld. Kop en datarijen delen één
kolomdefinitie en hetzelfde aantal periodes. De volledige pagina behoudt
de breedte van het scherm.

## Portfolio als werkblad

Op desktop vult één tabel de beschikbare werkruimte. De navigatie begint
ingeklapt en respecteert een bestaande voorkeur. Bovenaan staan de bediening,
zoekfunctie en filters. Aantallen en selectie staan onderaan. De kolomkoppen,
selectievakjes, code en projectnaam blijven tijdens het scrollen zichtbaar.
De rijhoogtes zijn 26, 32 en 40 pixels. Test de compacte stand op 1440 × 900
met minstens 27 volledige projectrijen bij clusters van twaalf projecten.
Op 390 × 844 moeten twaalf volledige projecten zichtbaar zijn.

- Klik op OLV voor bestanden, algemene zoekopdrachten en sneltoetsen.
  Ctrl+K opent globaal zoeken. Ctrl+S downloadt het bestand. De oranje stip
  bij het downloadpictogram geeft aan dat er wijzigingen zijn.
- Portfolio bevat de weergaven Bouwoverleg, Directie en Aandachtspunten.
  Aandachtspunten zet projecten met de meeste achterstallige acties bovenaan.
  Teamplanning opent de capaciteitsweergave.
- Kolommen toont een doorzoekbare lijst. Aanvinken, slepen en vastzetten
  werken direct. Rechtsklik op een kolomkop voor sorteren, filteren, vastzetten,
  verbergen of een eigen veld. Herstel standaard herstelt de standaardkolommen,
  breedtes en vastgezette kolommen. Op de telefoon bepaalt de selectie maximaal
  drie velden voor de tweede regel.
- Weergave bewaart kolommen, filters, sortering en groepering in de sessie.
  Download de JSON om benoemde weergaven mee te nemen. Breedtes, vastgezette
  kolommen, mobiele velden en rijhoogte worden per weergave lokaal bewaard.

- Structuur toont hoofdstuk, cluster, project en onderwerp via niveau 1 tot 4.
  Tabel toont projecten zonder groepering. Op een telefoon vervangt een
  korte lijst de tabel. Tik op een project om het journaal te openen.
- Klik op de code voor het dossier. Klik op een cel en typ om de inhoud te
  vervangen. F2 bewerkt de waarde. Escape annuleert. Enter gaat omlaag en
  Tab naar rechts. Gebruik Shift voor de omgekeerde richting.
- Selecteer een bereik met Shift en klik. Kopieer en plak rechthoekige
  waarden met tabs en regeleinden. Gebruik selectievakjes voor een gedeelde
  wijziging. Controleer het aantal cellen en projecten bij bevestiging.
  Eén ongeldige invoer blokkeert de hele reeks.
- Sleep een vrije kolomkop om de volgorde te wijzigen of gebruik de pijlen
  in Kolommen. Sleep de rand voor de breedte. De plus rechts
  maakt een eigen veld. Breedte en dichtheid zijn lokale voorkeuren.
- Sleep in Kanban een project naar een andere status of gebruik de keuzelijst
  op de kaart. Fase, hoofdstuk en cluster blijven ongewijzigd.
- De terugknop in de werkbalk herstelt maximaal tien opeenvolgende
  gegevenswijzigingen zolang het portfolio open blijft en de gegevens niet
  elders zijn gewijzigd. Download de JSON om wijzigingen te bewaren.

De interacties gebruiken React en ingebouwde browserfuncties. Er is geen
extra rasterbibliotheek of betaalde module nodig. Het JSON-contract blijft
ongewijzigd. De portfoliotest gebruikt uitsluitend fictieve gegevens.

### Projectwerkruimte

De projectbalk toont code, titel en de positie in de geopende portfolioselectie.
Alt + ← en Alt + → volgen de oorspronkelijke rijvolgorde. Terug naar portfolio
herstelt de weergave, filters en scrollpositie. Bij rechtstreeks openen zonder
selectie ontbreekt deze navigatiecontext.

Het project opent in Journaal. De projectnaam en code blijven zichtbaar.
De titel opent het projectformulier. Kies Acties of Overzicht voor het
register en de projectvelden. Meer bevat Planning en Documenten.
Op telefoons bevat de onderste balk Mijn werk, Portfolio, Acties, Overleg en
Meer. De gekleurde stip op het OLV-menu geeft aan dat er nog een back-up
nodig is. Via dit menu kan je het JSON-bestand downloaden.

T-000 Algemene projectopvolging bevat de bijdragen op projectniveau.
Klik op de pijl om een topic in te klappen. Een klik op de titel van een gewoon topic of op een bijdrage selecteert de rij. Een open eigenschappenpaneel volgt de selectie. Een ingeklapt paneel blijft dicht, ook bij herselectie. Open de laatste selectie via de rechterbalk of op een klein scherm via de knop Eigenschappen. Dubbelklik op de tekst van een bijdrage of druk op F2 met de focus op de rij om de tekst ter plaatse te wijzigen. Het potlood blijft beschikbaar voor aanraakschermen. De punaise houdt een topic boven de overige topics.
De volgorde en pinnen reizen mee met JSON. Inklappen blijft lokaal.

Beweeg tussen twee topics of onder het laatste topic en klik op de plus.
Op smalle schermen is de plus zichtbaar. T opent een nieuwe topicregel.
Enter bewaart de titel. Escape annuleert. Topiccodes blijven stabiel.

Tik op Schrijf een bijdrage in het gewenste topic. Update is de standaard.
Via de typekeuze of /a, /b, /v en /d gevolgd door een spatie kies je actie,
beslissing, beslissingsvraag of document. @ opent de personenlijst. Enter
of Ctrl + Enter verstuurt, Shift + Enter voegt een regel toe. De camera
biedt een livebeeld na toestemming en een bestandskiezer. Controleer de
miniatuur voor het versturen. Klik op een bewaarde foto om ze te downloaden.

Sleep de greep van een bijdrage naar een open topic binnen het project.
Klik of tik op de greep voor Verplaatsen naar of Kopieer link. Bij topics
kan je ook Omhoog en Omlaag kiezen. Ongedaan maken blijft tien seconden
beschikbaar zolang er geen nieuwe gegevenswijziging volgt. Het vergrootglas
opent zoeken en filters voor open acties of beslissingen en vragen.

## Live overleg

De vaste puntenbalk opent de agenda en toont de positie en het actieve punt. Gebruik de pijlen of Alt + ↑ en Alt + ↓ om rechtstreeks te navigeren. De compacte invoer biedt standaard Update. Het typemenu opent Actie, Beslissing, Beslissing nodig of Document. De camera blijft direct bereikbaar. Enter bewaart de bijdrage in de sessie, Shift + Enter voegt een regel toe en Ctrl + S downloadt het gegevensbestand. Bij niet-bewaarde invoer verschijnt een waarschuwing voor het verlaten van de tab. Zie ADR-023.

## Overleg van agenda tot concept

Snel invoegen, actieselectie en versiehistoriek klappen lokaal open. Focus toont één punt en behoudt de invoervelden bij het wisselen. Lange bijdragen groeien in het invoerveld en kunnen in de leesweergave worden uitgeklapt. Het verslag biedt tekst en op brede schermen een tabelindeling. Op smalle schermen staan bron en tekst onder elkaar. Bron bewerken benoemt het effect op het projectjournaal. De afdruk verbergt bewerkingsknoppen.

## Compacte navigatie

Portfolio, project en overleg delen de bestandsknop en opslagactie. De projectnaam of overlegnaam blijft boven de inhoud staan. Project en overleg gebruiken dezelfde tabtypografie en gele markering. De knoppen voor kopiëren en PDF staan naast de overlegmodi. De kopieerknop behoudt op mobiele schermen een toegankelijke naam. De versiekeuze verschijnt vanaf twee versies. Bij een actueel concept verdwijnt de overbodige actualisatieknop. Vanuit het overleg opent de projectnaam de gekoppelde journaalcontext.

## Werkbalk en filters van de overzichten

De bovenste balk toont de modulenaam, de lokale hoofdactie en de globale bediening. Op een telefoon opent het vergrootglas de globale zoekopdracht. Het zoekveld onder de kengetallen doorzoekt alleen de huidige lijst. Bij Planning staat daar de projectkeuze. Extra criteria staan onder Filters. Actieve criteria blijven zichtbaar wanneer de gebruiker de filtersectie sluit.

Op smalle schermen staan de kengetallen in twee kolommen. De weergavekeuze schuift onder de zoekregel. Instellingen gebruikt een keuzelijst voor de categorie. De Gantt en brede tabellen mogen intern schuiven, de volledige pagina blijft binnen de schermbreedte.

## Acties opvolgen bij overleg

In Agenda staat de actielijst onder de laatste bespreking. De verantwoordelijken staan alfabetisch, hun acties op deadline en daarna titel. Via **Selectie aanpassen** kan je zoeken op naam, actie of context. **Klaar** sluit de selectie. De agenda voor pdf, Outlook en de vastgelegde versie gebruikt dezelfde opvolglijst.

Het verslag groepeert de acties achteraan met hun voortgangsnotities. Een nieuwe opvolgactie verschijnt daar één keer. Het projectjournaal blijft volledig. De weergave van oudere verslagen herkent dubbele actievermeldingen aan hun opgeslagen ID en behoudt de oorspronkelijke verantwoordelijke.

## Actieregister · fase 5A

Mijn werk toont de eerste acht open acties van de huidige actor. ‘Alle … bekijken’ opent dezelfde selectie in Acties. De dagkeuze komt eerst. Daarna volgen verstreken en huidige deadlines, acties die opvolging vragen, te bespreken acties en de overige open acties. Meer tonen breidt de lijst ter plaatse uit.

In Acties opent de titel de volledige bewerking. De kolom Project / context brengt je naar de bron. In het projectjournaal krijgt de actie een gele markering, ook in T-000. De terugknop in de projectkop keert terug naar de gefilterde lijst. Vanuit een cluster of overleg gebruik je de terugknop van de browser.

Wijzig eigenaar, deadline, opvolgdatum, status en prioriteit in de rij. Bevestig een datum met Enter of verlaat het veld. Escape annuleert de invoer. Op kleine schermen toont Details deze velden onder de titel. Per eigenaar, Per project en Per datum groeperen het gefilterde resultaat. De laatste datumgroep bevat acties zonder deadline.

De lijst toont maximaal 50 acties per pagina. Een grote groep kan doorlopen op de volgende pagina. De groepskop telt alleen de acties op de huidige pagina. Bulkbewerkingen gelden voor aangevinkte acties op de geopende pagina. Bij bladeren vervalt de selectie.

## Mijn werk · fase 5B

De knoppen onder Mijn open acties tonen per selectie het aantal. Eén knop is actief. Een actie die vandaag een beslissing vraagt, komt zowel onder Vandaag als onder Wacht op beslissing voor. Alles telt elke actie één keer. Op kleine schermen lopen de knoppen door op een volgende regel. De titel en context staan boven de datum, status en overlegknop.

De overlegknop naast een actie agendeert die ene actie. Via Voorbereiden klapt de agenda open met de reden per punt en de gekoppelde open acties per verantwoordelijke.

## Capaciteit · fase 6A

De vaste naamkolom opent het profiel en vervangt de dubbele rij met assetknoppen. Elke cel toont ingeplande en beschikbare uren met het saldo in tekst. Dagpiek waarschuwt als het periodesaldo een overbelaste dag verbergt. Bij een projectfilter blijft de eerste regel het totaal en staat de selectie eronder. Het detail vermeldt de dagen met een conflict en markeert bijdragen van buiten de selectie.

## Projectplanning · fase 6B

De fasetabel staat op brede schermen naast de tijdas. De plus in een faseregel voegt inzet toe. Inzetbalken zijn smaller dan fasebalken. De geselecteerde wijziging heeft een eigen regel met gevolgen en knoppen. De naam blijft de ingang naar eigenschappen.

Op maximaal 850 pixels begint de bewerking in de tabel. Alleen Gantt toont de balken en Fasetabel tonen keert terug naar de cellen. Op telefoons staan beide datums onder de naam en de inzet. De knoppen om planning toe te voegen schuiven horizontaal binnen hun eigen rij.

## Start en herstel

Zonder actieve gegevensset toont ook een rechtstreekse dossierlink alleen Nieuw,
Herstellen en Openen. Herstellen blijft uitgeschakeld tot de lokale kopie is
gecontroleerd. Bestandsnaam, tijd en auteur volgen pas na de keuze voor herstel.
Bij een opslagfout krijgt de gebruiker wel een waarschuwing.

Een eerste project start met een naam en code P-001. Een lege portfoliolijst
toont Eerste project aanmaken. Filters wissen hoort bij een selectie zonder
resultaten. De korte invoer toont Groep zodra er groepen beschikbaar zijn.
Meer gegevens behoudt naam en groepskeuze. Na aanmaak vanuit Start of Portfolio
staat de cursor klaar voor de eerste journaalbijdrage. De projectkop toont de
code en het groepspad. Technische opvang H-000 blijft buiten beeld.

Wie nog geen naam koos, kan bij het verzenden een bestaande actor kiezen of een
nieuwe naam toevoegen. De bevestiging plaatst de bijdrage. Annuleren en Escape
laten het klad staan. Een losse notitie
gebruikt de algemene opvang P-000 / T-000. Beide routes openen het journaal.
Leeg beginnen in Instellingen blijft mogelijk. Openen toont direct de bestandskiezer.
Bij annuleren blijft de actieve sessie behouden. Een compact venster toont de
bestandscontrole en biedt bij wijzigingen een download van de vorige sessie aan.
Het herstelpunt vóór import blijft via Instellingen → Algemeen → Gegevensbestand bereikbaar.
De toepassing valideert de gekozen JSON. De persoonlijke keuze bij Werken als
blijft lokaal per gegevensset. Een nieuwe actor of bijdrage komt mee in de
volgende download. Bij vervanging blijft één herstelpunt vóór import beschikbaar.

Snel bereikbaar bewaart links per dataSetId en haalt de actuele titel en
geldigheid uit de geopende gegevensset. Oude lokale links zonder dataSetId
blijven buiten beeld. Persoonlijke tabelvoorkeuren blijven behouden.

## Projectstructuur

In het gegroepeerde projectoverzicht staan topics onder de projectnaam. Een lange titel loopt door op de volgende regel. De link volgt de vaste projectkolom bij horizontaal scrollen en bij het wijzigen van de codebreedte.

Klik op **+** aan het einde van een groepsnaam. Typ een projectnaam of kies **Subgroep** en typ de groepsnaam. Enter bewaart de invoer ter plaatse. Escape annuleert. De gewone knop **+ Project** opent na het aanmaken het dossier. Een lege groep blijft in het overzicht beschikbaar voor haar eerste project. Als een filter de nieuwe rij verbergt, kan je de filters via de melding wissen.

Kies **Structuur beheren** in de bovenbalk. Op een smal scherm herken je de knop aan de drie verbonden vakjes. **Boom**, **Grafisch** en **Invoertabel** staan naast elkaar. **Terug naar overzicht** brengt je terug naar de projectlijst of Kanban. In **Instellingen → Portfolio** opent **Structuur beheren** dezelfde boom met alle projecten, ook afgesloten dossiers. Velden en Journaal blijven in Instellingen.

Met + Groep begin je op het hoogste niveau. De plus op een groep maakt er een subgroep onder. Enter bevestigt, Escape annuleert. Selecteer een groep om een project toe te voegen, de tak te isoleren of een bestemming te kiezen. Slepen en verplaatsen gebruiken dezelfde controles. De laatste structuurwijziging kan je binnen deze weergave ongedaan maken zolang de gegevens niet opnieuw gewijzigd zijn.

Bij archivering gaan onderliggende groepen en actieve projecten naar de gekozen bestemming, ook als ze uit beeld zijn. Bij oudere clusters met eigen topics moeten die eerst verplaatst worden.

### Rechtstreeks bewerken

In Portfolio zijn de drie beheervormen ook bereikbaar via Weergaven. Tabel toont de vlakke projectlijst. Invoertabel laat toe de structuur in te vullen. De zoekterm en filters blijven actief. De filter Groep omvat de hele tak.

Klik eenmaal voor het eigenschappenpaneel rechts. Dubbelklik op het nummer of de naam om die ter plaatse te wijzigen. Met de plus op een groep start je eronder, met de plus tussen rijen vóór de volgende rij op hetzelfde niveau. Kies Groep of Project in de nieuwe rij of kaart. Alleen de naam is nodig. Enter bevestigt, Escape annuleert. De tabel behoudt haar eigen dubbelklik om een dossier te openen.

## Actoren en keuzelijsten

Actoren staan per team in een inklapbare groep. Klik op een naam om de fiche rechts te openen. De gele selectie volgt dezelfde persoon in elke groep. Een klik op een kolomkop sorteert binnen de groepen. Teams sorteert ook de groepen. De telling bovenaan telt personen één keer.

Enter of Tab bevestigt een cel. Escape herstelt de invoer. Typ een naam op de lege rij binnen een groep en druk op Enter. Plak er Excel-rijen zonder koptekst in de volgorde naam, organisatie, rol, e-mail, type en eventueel teams. Een fout in één rij houdt het hele blok tegen. Scheid meerdere teams met een puntkomma. Met **+ Team** start je een groep en met de eerste naam bewaar je ze.

De schakelaar vermeldt Actief of Inactief. Bij open werk toont het paneel de overdracht. Bekijk de open en behouden koppelingen per soort en controleer bij samenvoegen de wijzigingen aan de fiche. De persoonlijke actor blijft onafhankelijk van de rijselectie.

Bij keuzelijsten voegt Enter een suggestie toe. Archiveren haalt de suggestie uit de keuzelijst en bewaart de eerdere invoer. Een begrotingscode kan als gewoon eigen tekstveld worden toegevoegd.

### Structuur ordenen

Sleep naar de bovenste of onderste rand van een rij of kaart om een item op hetzelfde niveau te plaatsen. Het midden van een groep verplaatst het item naar die groep. Een groep verhuist met alle onderliggende items.

In Portfolio → Structuur beheren → Invoertabel kies je onderaan de soort en de bovenliggende groep. Enter voegt een naam toe. Plak één kolom met namen of twee kolommen met nummer en naam zonder hoofding. De volledige reeks vormt één wijziging. Gebruik de pijlen voor de volgorde binnen een groep.

Vink een of meer rijen of kaarten aan. Kies een bestemming en Bovenaan of Onderaan, of sleep de selectie. Een onderliggende selectie reist mee met de geselecteerde groep. Bij verplaatsen openen alleen de nodige bovenliggende groepen.

Controleer bij verwijderen van een actor de opvolger en het aantal koppelingen. Definitieve overleggegevens en auteurs blijven bewaard via een inactieve actor. De actieve gebruiker wordt bij verwijdering afgemeld als huidige actor. Dubbele uitnodigingen worden samengenomen. Afwijkende eigen deelnemersvelden of een actieve koppeling met capaciteit vragen eerst een correctie.

## Eigenschappen en selectie

Vanaf 960 px staat **Eigenschappen** aan de rechterrand van de werkruimte.
Ingeklapt blijft een strook van 34 px met de knop bovenaan. Een geel vlak achter
het pictogram betekent dat er een selectie bewaard is. Op het startscherm
ontbreekt deze bediening. Bij een geopend paneel staat de knop in de paneelkop.
Het paneel heeft een eigen schuifbalk. De werkruimte past zich aan de breedte aan.
Sleep de rand of gebruik de pijltjestoetsen op de scheiding. Dubbelklik herstelt
340 px. De browser onthoudt de breedte. Vastzetten houdt de ruimte in dit
browsertabblad vrij als de selectie verdwijnt. Inklappen behoudt het formulier.
Op smallere schermen vult een nieuw formulier de ruimte onder de bovenbalk.
Kleiner toont het onderaan. Meervoudige selecties starten daar compact.
Op telefoonbreedte maak je een overleg via **Nieuw → Nieuw overlegmoment**.
Op de smalste schermen staat + Asset onder de titel Planning. De bestandsknoppen blijven rechts bereikbaar.
Bij de overgang van desktop naar een smal scherm klapt een geopende fiche
in. De knop in de navigatie toont de invoer opnieuw.

In het journaal identificeert de kop de geselecteerde bijdrage met soort,
datum en topiccode. Voor een topic volstaan code en titel. De pijl klapt in
met behoud van de selectie. Open de rechterbalk om de geselecteerde rij terug te zien.
Escape sluit de selectie als er geen menu of dialoog openstaat. Bij een
titel of tekst in bewerking herstelt Escape eerst de vorige inhoud.
Een kruisje in een apart formulier beëindigt die bewerking.

De labels staan boven de invoervelden. Bij **Bewijs en bestanden** staan titel,
type, pad of link, datum en notities onder elkaar. Een nieuwe versie vertrekt
van de datum van de vorige versie. Controleer die datum bij een nieuwe uitgave.

In Overleg opent een klik op de datum of de rij de samenvatting. Via de titel
of een dubbelklik ga je naar het overleg. Agendapunten en revisies delen de
bediening met de andere formulieren. In de topicwerkruimte toont Context de
gegevens van het topic. Bij een bestaande actie worden eenvoudige wijzigingen
na validatie bij het verlaten van het veld opgeslagen in de sessie. Ongedaan
maken is beschikbaar tot de volgende wijziging. Gebruik Opslaan voor nieuwe
acties, statuswijzigingen, de afwerkingsdatum en eigen velden.

De gedeelde bediening volgt de geopende formulieren met de klasse
`record-inspector`. Bij meerdere formulieren wisselt de keuzelijst tussen
de panelen. Alleen het zichtbare formulier is bereikbaar met het toetsenbord.

Selectievakjes in de structuur, de projecttabel en het actieregister openen
een selectie met het aantal en de beschikbare groepsbewerkingen. Shift
selecteert een bereik. In Structuur toont het paneel voor meerdere projecten de gedeelde velden. Verschillend geeft aan dat de geselecteerde waarden uiteenlopen.
Een groepswijziging vraagt een expliciete opdracht.

In het eigenschappenpaneel werkt het verlaten van een standaardveld na validatie de sessie bij. Knoppen en links behouden hun eigen bediening. Het paneel schuift mee naar het journaal via Open volledig dossier. Onder Project beheren staan de opdrachten voor afsluiten, omzetten, samenvoegen en verwijderen. De laatste wijziging is via de knop of Ctrl+Z
in het formulier terug te draaien zolang de sessie verder ongewijzigd is.
Gebruik Opslaan voor eigen velden of voor het verlaten van een nog gewijzigd
veld. Download de JSON om de wijzigingen ook buiten de browser te bewaren.

## Algemeen en persoonlijke identiteit

Het persoonsicoon rechtsboven opent een zoekveld met actieve personen. Na selectie verschijnen de initialen. Pijltjestoetsen navigeren door de resultaten. Bij één resultaat kiest Enter die persoon. Een nieuwe naam toevoegen vraagt een afzonderlijke klik. Zonder naam blijft Mijn werk bereikbaar met een directe knop voor de naamkeuze.

Mijn werk bevat de persoonlijke voorkeuren. Algemeen bevat de gedeelde werkruimte. De standaardplanning staat onder Planning. Bij tekstvelden past Enter of het verlaten van het veld de wijziging toe. In de omschrijving voegt Enter een nieuwe regel in. Escape herstelt de oude invoer. Ctrl+S verwerkt ook het actieve veld vóór de download.

## Projectvelden

De projectfiche en het eigenschappenpaneel delen dezelfde invoer. Eerst komen de vaste gegevens, vervolgens de zichtbare aanvullende en eigen velden in de gekozen volgorde. Als er geen aanvullende velden zichtbaar zijn, valt het tweede onderdeel weg. De korte invoer in de structuur blijft behouden.

In Instellingen heeft elk projectveld een rij. Je versleept de greep links van de naam of gebruikt de pijlen. Op een smal scherm staat de tekst naast elk selectievakje. Klikken op een onderstreept type opent een editor. Bij Fase, Site, Locatie en Afdeling accepteert die ook een kolom uit Excel. De overlegtypes staan onder Overleg → Overlegtypes. Zie [Objecten en velden](objecten-en-velden.md).

## Bestandsmenu en kladversies

Via **OLV** zie je de bestandsnaam, de toestand van de lokale opslag, het tijdstip van de laatste JSON-download in deze sessie en eventuele kladversies. De stip op OLV volgt de lokale opslag. De bestaande markering bij de downloadknop blijft de nood aan een JSON-back-up aangeven. In het mobiele projectjournaal staat deze oranje markering op OLV. Een opslagfout krijgt daar voorrang.

**Herstellen** toont bij meerdere lokale bestanden een keuzelijst. De beginpagina behoudt de drie bestaande acties. Is hetzelfde bestand elders actief, sluit dan eerst dat tabblad en kies **Bewerking overnemen**. De app leest de nieuwste lokale versie opnieuw.

**Klad · lokaal** betekent dat de bijdrage bij het topic of het agendapunt terugkomt. Pas na verzending verschijnt ze in het journaal en de JSON. Bij een opslagfout blijven de waarschuwing en **Opnieuw proberen** zichtbaar. Download dan de bevestigde gegevens en kopieer nog niet verzonden tekst apart.

## Dagkeuze en opvolging

Boven de persoonlijke lijst staat het volgende overleg. De link met het aantal
acties opent de volledige overlegselectie per eigenaar. Te bespreken beperkt
de persoonlijke lijst tot eigen acties op komende agenda’s. Opvolgen toont
de eigen acties met een opvolgdatum tot en met vandaag.

De ster kiest maximaal drie acties voor vandaag. Het selectievakje in Mijn werk
rondt de actie af. In het centrale actieregister dient het selectievakje voor
groepsbewerkingen. Op mobiel blijven afvinken, de ster en agenderen op de rij
bereikbaar. Details toont de bewerkbare velden en de volledige context.

## Twee projecten samenvoegen

Kies in het eigenschappenpaneel van het te vervangen project **Project beheren → Projecten samenvoegen**. Zoek het te behouden project op code, naam of groep. Gelijke namen staan vooraan. Selecteer bewust één resultaat en controleer het voorstel. Na bevestiging blijft de gebruiker in het huidige overzicht. De afgesloten fiche kan apart worden verwijderd. De app vermeldt eventuele resterende koppelingen bij de knop.

### Veldgroepen

In het eigenschappenpaneel van projecten en topics kun je de kernvelden en aanvullende velden afzonderlijk inklappen. In het journaal heeft de planning een eigen sectie. De app onthoudt de stand per veldgroep binnen het browsertabblad. Inklappen behoudt de invoer. Bij een validatiefout opent de betrokken groep automatisch.

## Overleggen, Verslagen en Archief

De datum opent het eigenschappenpaneel met de reeks. De titel opent het dossier. Voor een eenmalig overleg vandaag volstaat **Ad hoc** met een titel. Voor een reeks kies je **Nieuw → Overleg** en vul je herhaling en aantal in.

Het plusje na een agendapunt opent de invoer voor een topic, actie of bestaand onderwerp. Acties staan onderaan per verantwoordelijke. Bij de voorbereiding tonen de symbolen het doel, tijdens het overleg de afhandeling. De actieve keuze krijgt een tekstlabel. Een automatisch afgeleide afhandeling toont ook **auto**. Een open beslisvraag blijft te bespreken. Een gewone bijdrage volstaat niet om een gevraagde beslissing te bevestigen.

**Verslagen** toont de opgeslagen versie of benoemt de reconstructie expliciet, ook bij export. Onder **Nog te koppelen** kun je openstaande P-000-bronnen toewijzen. Het archief laat historische gegevens raadplegen en herstellen.

## Journaal

De linkerkolom toont de datum boven de soort. Op smalle schermen staan beide boven de tekst. Een lijn markeert de soort van de bijdrage. Blauw staat voor updates, oranje voor acties, paars voor beslisvragen en groen voor beslissingen. Afgesloten bijdragen tonen ook hun status in tekst. De cirkel rechts rondt een actie af.

De vier symbolen links bij de invoer kiezen rechtstreeks een soort. De naam ernaast opent het menu met onder meer eigen soorten en documenten. Bij een wissel blijft de tekst staan en komen eventuele extra velden onder de opmaakbalk. Kies via het symbool rechts op de rij of in de invoerbalk een systeemsoort of eigen soort. Met de pijltoetsen navigeer je in het menu en met Escape sluit je het. In **Instellingen → Portfolio → Journaal** kun je elke naam aanpassen of een eigen soort toevoegen.

De bijlagelink staat naast de verzendknop. Onder de invoer loopt de opmaakbalk over de volledige breedte. **Voorbeeld** toont de bijdrage zoals ze in het journaal verschijnt. **Schrijven** sluit het voorbeeld.

Selecteer tekst en kies vet, cursief, opsomming, checklist, code of link. Dezelfde knoppen staan bij bewerken op de rij en in de fiche van een bijdrage. **Brontekst** toont de opmaaktekens. Bij een nieuwe bijdrage verzendt Enter en begint Shift+Enter een nieuwe regel. Bij het bewerken bewaart Ctrl+Enter de wijziging. Escape annuleert de tekstbewerking.

In de projecttabel volgt het geopende eigenschappenpaneel op desktop de geselecteerde projectcel. Pijltjestoetsen blijven de cel verplaatsen. Een ingeklapt paneel blijft ingeklapt totdat je het opnieuw opent.

Combineer **Openstaand** of **Afgesloten** met de soort en eventueel zoektekst. De cirkel sluit een topic, update, beslissing of open vraag. Het terugkeerpijltje heropent ze. Een antwoord en een besluit hebben elk een eigen aanduiding. De kalender opent meteen de overlegkeuze. Bij meer dan vijf keuzes kun je op titel, nummer of datum zoeken. Bij een bestaand punt meldt de app dat je de aanleiding aanvult.

## Instellingen per object

De tabel **Systeemvelden** toont per veld de oorsprong en het gebruik. Waar opties instelbaar zijn, opent het onderstreepte aantal de keuzerijen. De tabel **Eigen velden** toont de instelbare standaardvelden en eigen velden van hetzelfde object. Elke groep heeft een lege invoerrij en pijlen voor de volgorde. Via **···** kun je ook zonder slepen een veld in een andere groep zetten. Op smalle schermen staan de keuzeknoppen en vinkjes onder de veldnaam.

### Datering in het journaal

Binnen een topic staan bijdragen van oud naar nieuw. Op dezelfde dag bepaalt het aanmaakmoment de volgorde. Klik op de datum van een bijdrage om die te wijzigen. De topicdatum staat in de kernvelden. De deadline en het aanmaakmoment blijven behouden. Na het opslaan komt de gewijzigde rij in beeld op haar nieuwe plaats. Je kunt de datumwijziging tien seconden lang ongedaan maken zolang er geen andere gegevenswijziging volgt.

### Topics ordenen en terugvinden

Het algemene topic 000 blijft bovenaan. Daaronder staan eerst de vastgezette en dan de overige topics. Met de punaise wissel je van groep. Slepen en de verplaatsknoppen werken binnen de eigen groep. Bij een filter wisselen alleen de zichtbare topics van plaats. Wie een nieuw topic vóór een vastgezet topic invoegt, ziet vooraf dat het ook wordt vastgezet.

Zoek op een combinatie van code, titel, tekst en naam. Accenten en hoofdletters maken geen verschil. Met Escape wis je de zoektekst. Via de greep van een bijdrage kun je ook zonder slepen een doel kiezen. Een ingeklapt doel blijft dicht.

## Mijn werk en navigatie op de telefoon

Tot en met 600 CSS-pixels vervangt de onderbalk de smalle navigatiekolom. Mijn werk, Projecten, Nieuw, Acties en Meer blijven binnen duimbereik. Via Meer open je Overleg, Planning en Instellingen. OLV opent het bestandsmenu. Het oranje punt op de downloadknop betekent dat er wijzigingen zijn sinds de laatste download. Een ingeklapt eigenschappenpaneel met inhoud blijft bereikbaar.

Mijn werk groepeert alle open acties van de gekozen persoon standaard per project. De projectkop toont het aantal acties in de selectie. Tik op de titel om de groep in of uit te klappen, op de aktetas voor het dossier of op de plus voor een actie binnen dat project. Acties zonder gekoppeld project staan onderaan bij Zonder project. De snelle filters en het filtervenster laten ook één project of één periode kiezen. Alles wist beide filters.

Tik op een actietitel of veeg naar links voor details, opvolging en agenderen. Afvinken rondt af. Ongedaan maken herstelt gedurende zeven seconden de vorige status met een nieuwe historiekregel. De ster blijft voor de dagkeuze. Lang indrukken of Selecteren start een meervoudige selectie. De centrale plus opent de bestaande journaalinvoer bij het gekozen project, met onder meer actie, update, beslissing, vraag en foto.

Mijn werk en Acties delen op de telefoon dezelfde lijst. De titel toont het aantal resultaten. Het vergrootglas zoekt binnen de selectie. Via OLV → Overal zoeken blijft de globale zoekfunctie beschikbaar. De twee rijen met snelle selecties en groeperingen verdwijnen bij omlaag scrollen en komen terug bij omhoog scrollen. De groepskop blijft in beeld. Met de dubbele pijl open of sluit je alle groepen.

Mijn werk toont de projectgroepen open. Via Filters bereik je Selecteren, de koppeling met het actieregister en het eerstvolgende overleg. De komende overlegmomenten blijven onder de lijst staan.

Acties start met gesloten projectgroepen. Elke groep telt alle passende acties, ook boven 50. Zoeken en filteren openen de resultaten. Open, Achterstallig en Beslissing kiezen een snelle selectie. De initialen openen de eigenaarskeuze. Bij groepering per eigenaar staat de naam al boven de groep. Via Filters zijn ook Lijst, Selecteren, opgeslagen weergaven en de andere filters beschikbaar. Kies Alles onder Snelle selectie om ook afgesloten acties te zien. De bron is bereikbaar via de actietitel.

Een expliciete groepering in een link heeft voorrang. De laatst gekozen groepering wordt voor Mijn werk en het register afzonderlijk onthouden op het toestel, per gegevensset en persoon. Boven 600 pixels blijven de bestaande navigatie, de eerste acht acties en de standaardlijst met pagina’s van 50 acties gelden.

### Overleg op de telefoon

Tot en met 600 pixels staan komende overlegmomenten per maand. De eerstvolgende afspraak is geel gemarkeerd. Via het vergrootglas zoek je binnen de huidige weergave. Filters, reeksen, verslagen, het archief en eerdere overlegmomenten blijven bereikbaar.

De agenda opent met de punten per project. Tik op de titel om te bewerken en op het doelsymbool om het doel te wijzigen. Met Ordenen of lang indrukken verschijnen de pijlen en de sleepgreep. Veeg de titel naar links of tik op de drie puntjes voor onder meer doorschuiven en verwijderen. Verwijderen vraagt bevestiging. Via + Agendapunt kies je bestaande topics, maak je een nieuw topic of voeg je een vrij punt toe. Vrije punten in P-000 kun je later koppelen.

Tijdens het overleg staat één punt centraal. De teller opent de agenda. Veeg horizontaal of gebruik Vorige en Volgende. Besproken en Doorschuiven gaan door naar het volgende punt. Een bijdrage toevoegen laat het huidige punt open. Een project heeft een keuze tussen het algemene journaal en de onderliggende topics. De invoer en camera staan boven de overlegbediening. Historiek en acties per eigenaar zijn uitklapbaar.

Het verslag gebruikt de geselecteerde verslagversie. Het agendajournaal staat open. Beslissingen en doorgeschoven punten verwijzen naar de bijbehorende passage. Een actuele versie heeft een vaste PDF-knop. Kopiëren en definitief maken staan in het menu bovenaan.

Boven 600 pixels blijft de bestaande weergave met doorlopend journaal beschikbaar. Beide weergaven werken met dezelfde gegevens en verslagversies.

## Projecten en projectjournaal op telefoon

Tot en met 600 pixels staan Alle projecten, Recent en Favorieten boven de projectlijst. De ster wijzigt de bestaande lokale favorieten. Recent toont tot twaalf projecten uit de beschikbare geschiedenis. Tik op een rij voor het journaal, veeg naar links voor de eigenschappen of druk lang voor selectie. Via het menu Projecten blijven ook de kolommen, selectiemodus en weergaven bereikbaar.

Het journaal opent met Topics. T-000 bevat de algemene opvolging. Daarna volgen de vastgezette en overige topics. Afgesloten topics staan onderaan in een uitklapbare lijst. De laatste bijdrage is optioneel zichtbaar. Met Ordenen of lang indrukken verschijnen de pijlen en sleepgrepen. De volgorde geldt binnen de eigen groep.

Een geopend topic toont de context, de open acties en de bijdragen met de recentste bovenaan. Gebruik de pijlen of veeg horizontaal om van topic te wisselen. Tik op een bijdrage om tekst te wijzigen. Het menu met de drie punten bevat de eigenschappen en de opties voor het topic. Gebruik de vaste invoerbalk voor een update, actie, beslissing, vraag of foto.

Tijdlijn bundelt dezelfde bijdragen per journaaldatum. Filter op soort, foto of koppeling met overleg. Eén tik opent de bijdrage in het oorspronkelijke topic. De terugknop Journaal brengt je terug bij de lijst. De keuze Topics of Tijdlijn blijft lokaal bewaard per gegevensset en gebruiker.

De centrale plus maakt in de projectlijst een project aan. In Topics en Tijdlijn kies je een nieuw topic of een bijdrage aan een bestaand topic, met T-000 als standaard. In een geopend actief topic gaat de cursor naar de invoerbalk. In de projecttab Acties opent de plus een nieuwe actie met het project ingevuld. Boven 600 pixels blijft het bestaande doorlopende journaal behouden.
