# ADR-021 — Eigen velden en draagbare portfolioweergaven

Status: aanvaard, 11 september 2026.

## Aanleiding

Projecten hebben bijkomende administratieve kenmerken nodig, zoals een
begrotingscode. Gebruikers willen velden zelf beheren en per portfolioweergave
kolommen, filters, sortering en groepering kiezen. Die configuratie moet met
het operationele JSON-bestand meereizen. Berekende velden zijn expliciet buiten
deze uitbreiding gehouden.

## Beslissing

Schema 1.3.0 behoudt de 26 bestaande collecties. Het singleton `Config` krijgt
optioneel `customization` met `fields`, `portfolioViews` en
`selectedPortfolioViewId`. De zeven ondersteunde basisentiteiten — projecten,
topics, clusters, hoofdstukken, actoren, acties en overleg — krijgen optioneel
`customFields`, een woordenboek van veld-ID naar één getypeerde waarde.

Definities en weergaven krijgen UUID v4. Waarden horen bij het bestaande
bronrecord en krijgen geen eigen record-ID. Velden kennen hun entiteit en
gebruiken tekst, eindig getal, kalenderdatum, boolean of één keuze. Een
begrotingscode is tekst: voorloopnullen, letters en streepjes blijven behouden.
Een getalveld is geen financieel geldrecord en heeft geen invloed op budgetten.

Instellingen → Velden toont vaste domeinvelden als beschermd overzicht en biedt
beheer van eigen velden. De actie ‘Begrotingscode toevoegen’ vult een tekstveld
voor projecten voor. De gebruiker slaat dit expliciet op; bestaande bestanden
krijgen geen ongevraagde velddefinities of waarden tijdens migratie.

Alle zeven hoofdformulieren ondersteunen eigen waarden; aanvullend zijn die
via het centrale veldenoverzicht per record te beheren. De bestaande inline
snelcreatie van een actor of structuurrecord mag een onvolledig record blijven
maken, net als bestaande dossiers zonder een later toegevoegd verplicht veld.
Verplichting wordt bij expliciete opslag van eigen waarden en in de zeven
hoofdformulieren gecontroleerd. Zij blokkeert geen import, back-up of afzonderlijke
statusmutatie. Lege invoer verwijdert een waarde; `false` en `0` zijn ingevuld.

Hernoemen behoudt het veld-ID. Archiveren behoudt definities en waarden;
gearchiveerde waarden zijn alleen-lezen en blijven in details beschikbaar.
Een gebruikt veldtype kan niet worden gewijzigd en gebruikte keuzemogelijkheden
kunnen niet worden verwijderd. Er is geen harde veldverwijdering.

Portfolio biedt benoemde weergaven met geordende kolom-ID's, de bestaande
portfoliofilters, tekstfilters op eigen velden, sorteerkeuze en richting, en
groepering per hoofdstuk/cluster of zonder groepering. Kolommen kunnen met
slepen of toetsenbordbedienbare verplaatsknoppen worden geordend. Bestaande
aantalkolommen blijven beschikbaar; er komen geen nieuwe berekeningen bij.

Een weergave wordt expliciet opgeslagen, zet de dirty state en reist mee met
JSON en IndexedDB-herstel. Selecteren bewaart de laatst gekozen weergave.
Bij het openen van portfolio zonder expliciete URL-filters worden de filters
van de gekozen weergave hersteld. Expliciete URL-filters krijgen voorrang.
Veldarchivering verbergt een eigen kolom en schakelt het eigen filter uit,
zonder de opgeslagen verwijzing te verwijderen.

## Afwijking van de eerdere voorkeurenafspraak

Architectuur, productbrief en JSON-contract bepaalden eerder dat alle benoemde
weergaven apparaatgebonden waren. De expliciete gebruikersvraag vervangt die
afspraak voor portfolio. De overige werkruimtevoorkeuren blijven lokaal:
recente/favoriete dossiers, tabeldichtheid en de bestaande weergaven van acties,
planning, budget en overleg. Er wordt geen localStorage-configuratie automatisch
naar operationele data gekopieerd.

## Opslag en validatie

`customization-service.ts` beheert applicatiemutaties. Componenten serialiseren
geen JSON. De JSON-grens valideert de nieuwe properties met Zod. Integriteit
controleert veld-ID's, entiteit, waardetype, keuzes en weergaveverwijzingen.
Onbekende velden of verkeerde entiteitsrelaties zijn blokkerend.

Schema 1.0 en 1.1 behouden hun bestaande planningmigratie en eindigen op 1.3.
Schema 1.2 wordt expliciet naar 1.3 opgewaardeerd zonder recordwaarden te
wijzigen. Zowel JSON als lokale sessieback-ups ondersteunen deze migratie.

## Verificatie

Gerichte tests controleren alle waardetypes, `false`, `0`, voorloopnullen,
verplichting, archiveren, hernoemen, ongeldige relaties, type-/keuzebescherming,
sortering en semantische JSON-roundtrip. Playwright controleert veldbeheer,
projectinvoer, kolomkeuze/-volgorde, filters, weergaveopslag en heropening op
desktop en mobiel. De bestaande hoofdflows blijven regressiedekking.
