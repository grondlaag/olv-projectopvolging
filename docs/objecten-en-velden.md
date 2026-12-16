# Objecten en velden

In **Instellingen** kies je de werkruimte waar je het object gebruikt. Bij **Portfolio**, **Planning** en **Overleg** kies je **Velden**. Voor actoren ga je naar **Algemeen → Actorvelden** en voor acties naar **Acties**. Klik op een object om de instelbare velden te bewerken. **Systeemvelden** toont de vaste gegevens en wat ze doen. **Eigen velden** bundelt de instelbare standaardvelden en de velden die je toevoegt. Op objecten die geen eigen velden ondersteunen zie je alleen de systeemvelden.

## Actortypes aanpassen

Open **Algemeen → Actorvelden → Type → Keuzes**. Hernoem een type op de rij. Onderaan kun je een type toevoegen of een kolom uit Excel plakken. Kies **Keuzes opslaan**. De bestaande actoren behouden hun koppeling. De nieuwe naam geldt ook bij zoeken en plakken in **Actoren en teams**.

## Velden in groepen plaatsen

Kies **+ Veldgroep**, typ de naam en druk op Enter. Maak de velden rechtstreeks in de lege rij onder de groepsnaam. Sleep een bestaand eigen veld naar de groepsnaam of kies via **··· → Veldgroep** de bestemming. De pijlen naast de groepsnaam bepalen de volgorde in het eigenschappenpaneel. Lege groepen blijven daar verborgen. Met **Opheffen** verdwijnen alleen de naam en de indeling van de gekozen groep. De velden en hun inhoud blijven bewaard.

## Welke gegevens zijn echt nodig?

Een kernveld geeft een object een herkenbare naam, bepaalt waar het hoort of stuurt de opvolging. De tabel beschrijft de gewone invoerroute. Een voorgestelde waarde kun je waar van toepassing nog wijzigen. Voor een bijdrage of een verslag moet er een actieve auteur beschikbaar zijn. Die kies je eenmalig als de app nog niemand kan voorstellen.

| Onderdeel | Object | Zelf invullen of kiezen | Automatisch, voorgesteld of uit context |
| --- | --- | --- | --- |
| Structuur | Groep | Groepsnaam | Groepscode, bovenliggende groep, volgorde en status |
| Structuur | Project | Projectnaam bij snelle invoer | Projectcode, groep en status |
| Journaal | Topic | Titel | Topiccode, bron, status en volgorde |
| Journaal | Update | Tekst | Bron, type Update, auteur en datum |
| Journaal | Beslissing | Tekst en type Beslissing | Bron, auteur en datum |
| Journaal | Vraag | Vraag | Bron, vraagsteller, datum en status |
| Journaal | Actie | Actie en actieve eigenaar | Bron, actiecode en status |
| Journaal | Document of foto | Titel, eventueel voorgesteld bij een foto | Bron en type |
| Team | Actor | Naam | Actief |
| Overleg | Overleg | Titel | Datum, overlegtype, bereik en status |
| Overleg | Deelnemer | Actor | Overleg en aanwezigheid |
| Overleg | Agendapunt | Titel, eventueel uit de bron | Overleg, volgorde en bespreekstatus |
| Overleg | Verslag | Geen dubbele invoer van de bespreking | Overleg, auteur, versie en status |
| Planning | Projectfase | Naam, start- en einddatum | Project, status en volgorde |
| Planning | Planningstaak | Titel en einddatum | Project, soort en status |
| Planning | Mijlpaal | Naam en datum | Project en status |
| Planning | Capaciteit | Naam, type, uren per week, aanstelling en projectcapaciteit | — |
| Planning | Toewijzing | Capaciteit of rol, start- en einddatum, inzet en eenheid | Project |

## Hoe hangen de objecten samen?

- **Structuur.** Een groep kan groepen en projecten bevatten. Er zijn maximaal zes groepsniveaus. Een project kan ook op het hoogste niveau staan. De naam en code zijn zichtbaar voor de gebruiker. De app koppelt de gegevens via een stabiel ID.
- **Journaal.** Een topic bundelt bijdragen. Een losse bijdrage hoort bij Algemeen (000). Een beslissing gebruikt dezelfde opslag als een update met een eigen type. Een vraag heeft een eigen opvolging. Een actie heeft één eigenaar en kan ook uit overleg komen. Bij afronding is een afrondingsdatum nodig.
- **Team.** Een actor kan auteur, eigenaar of deelnemer zijn. Een rol in een overleg hoort bij de deelname aan dat overleg. De lokale keuze van de huidige persoon blijft gescheiden van de actorlijst in het bestand.
- **Overleg.** Een agendapunt kan vrij zijn of naar een bestaand object verwijzen. Het verslag gebruikt de inhoud van het overleg en het journaal. Een definitieve versie legt die inhoud vast.
- **Planning.** De fase op de projectfiche is een label. Een geplande projectfase heeft een periode. Een topic kan zonder planning bestaan. Een mijlpaal heeft één datum. Een toewijzing koppelt capaciteit aan een project en eventueel een fase.

## Wat kun je wijzigen?

De kernvelden horen bij de systeemvelden. Bij **Groepen, Projecten, Topics, Acties, Actoren en Overleg** kun je eigen velden toevoegen. Een nieuw groepsveld geldt op alle niveaus. Een waarde wordt per groep ingevuld en wordt niet doorgegeven aan onderliggende groepen of projecten. Bestaande velden met beperkter bereik blijven behouden. Een administratieve code met voorloopnullen maak je als tekstveld aan.

## Eigen velden in tabelvorm

Typ een naam in de lege rij. Tekst is standaard. Klik voor een ander type op de gewenste knop. Voor een keuzelijst vul je één keuze per regel in. Met **Enter** in de naam of met **✓** bewaar je de rij. Ook bij het verlaten van de rij wordt een geldige wijziging toegepast. Met **Esc** annuleer je de lopende bewerking.

Plak eventueel meerdere rijen uit Excel in de lege naamcel, zonder kolomkoppen. De kolommen zijn in deze volgorde **naam**, **type**, **keuzes** en **toelichting**. Alleen de naam is altijd nodig. Bij een keuzelijst scheid je de opties in de derde kolom met een puntkomma. Een ongeldige rij houdt het hele blok tegen.

Onder **Waarden** staat één rij per object en één kolom per actief eigen veld. Zoek op naam of code. Met **Tab** ga je naar rechts, met **Enter** naar beneden en met **Shift+Enter** naar boven. Een plakactie volgt de zichtbare volgorde. Controleer de eerste rij en kolom voor je plakt. Plak maximaal tot het einde van de zichtbare pagina van 50 rijen. Cellen met interne regeleinden of tabs worden geweigerd. Een lege cel wist een optionele waarde. Ondersteund zijn onder meer decimale komma’s, datums als 15/12/2026 en ja of nee. Een fout houdt de hele plakactie tegen. Archiveren bewaart de waarden en herstellen maakt ze opnieuw bewerkbaar.

## Projecten configureren

Kies **Instellingen → Portfolio → Velden → Projecten**. De tabel bevat twaalf ingebouwde projectvelden en je eigen velden. Je kunt meerdere instellingen achter elkaar wijzigen. Vinkjes en verplaatsingen werken meteen in de sessie. Gebruik **JSON opslaan** om ze mee te nemen naar een ander toestel.

| Instelling | Effect |
| --- | --- |
| Fiche | Toont het veld in de projectfiche en in het eigenschappenpaneel. Je kunt een veld verbergen zonder de waarden te wissen. |
| Verplicht | Maakt het veld zichtbaar en controleert het bij het opslaan van de fiche. Vink eerst Verplicht uit om het veld te verbergen. |
| Portfolio | Maakt het veld beschikbaar bij Kolommen en bij de bijbehorende filters. De gebruiker kiest in Portfolio welke kolommen in een weergave staan. |
| Volgorde | Versleep de veldnaam of gebruik de pijlen. De volgorde geldt voor de fiche en het paneel. Elke portfolioweergave houdt zijn eigen kolomvolgorde. |

**Voorbeeld.** Klik in de rij Site op het onderstreepte type. Plak de sitenamen uit één Excelkolom, één per regel. Met **Alleen waarden uit de lijst** kies je voortaan uit de lijst. Laat het vinkje uit om ook vrije invoer toe te laten. Kies **Keuzes opslaan**. Een bestaande site die niet op de lijst staat, blijft behouden. Wis een regel om een keuze te archiveren. Open **Gearchiveerde keuzes** om ze terug te zetten en sla opnieuw op.

Gebruik **Hernoemen in bestaande projecten…** om ook bestaande waarden en opgeslagen filters voor dit veld bij te werken. Controleer het aantal projecten vooraf. Ook vrije tekst die exact overeenkomt met de oude naam verandert mee. Een tekst aanpassen in de gewone lijst laat de bestaande projectteksten intact.

| Projectvelden | Mogelijkheden |
| --- | --- |
| Fase, Site, Locatie en Afdeling | Tekst, suggesties of een vaste keuzelijst. Keuzes zijn per veld instelbaar. |
| Beschrijving, Coördinator, Startdatum, Geplande einddatum, Werkelijke einddatum, Voortgang, Omvang en Documenten | Het type blijft gekoppeld aan de functie in de app. Je kunt zichtbaarheid, verplichting, volgorde en beschikbaarheid in Portfolio wijzigen. |
| Eigen velden | Tekst, getal, datum, ja/nee of keuzelijst. Bewerk de naam en het type in de rij. Onder **···** staan de toelichting, **Archiveren** en **Verwijderen**. Archiveren bewaart waarden. Definitief verwijderen wist na bevestiging het veld en alle bijbehorende waarden uit de fiches en past opgeslagen weergaven aan. Historische registraties en eerdere exports blijven bestaan. Gebruikte types en gebruikte eigen keuzewaarden blijven beschermd. |
| Planningsstatus en actuele stand | Worden beheerd via de planning en het journaal. |

Bij snelle aanmaak in de structuur volstaat de projectnaam. Een volledig formulier controleert ook verplichte projectvelden. Portfolio controleert bij bewerken en plakken alleen de gewijzigde velden op verplichting. Als één wijziging in een geplakt bereik ongeldig is, wordt het hele bereik geweigerd.

De instelling voor zichtbaarheid regelt het invoerscherm en de kolomkeuze. Ze verleent geen toegangsrechten. De gegevens blijven in het bestand staan en kunnen elders gebruikt worden, bijvoorbeeld in Planning. Voor een team dat een bestand deelt, is het belangrijk dat iedereen de bijgewerkte versie van de app gebruikt.

## Aanvullende standaardvelden beheren

Open **···** naast de veldnaam. Bij projecten kun je hier ook Fiche, Verplicht en Portfolio instellen. **Archiveren** verbergt het veld in de fiche en bewaart de waarden en instellingen. **Verwijderen** toont eerst het aantal ingevulde waarden en de gevolgen voor opgeslagen weergaven en gekoppelde planning. Pas na **Definitief verwijderen** worden de waarden uit de fiches gewist. De afzonderlijke planning, historiek en eerdere exports blijven bestaan.

Onder **Inactieve standaardvelden** herstelt **Herstellen** het gearchiveerde veld met zijn waarden. **Leeg terugzetten** activeert de standaarddefinitie opnieuw zonder de gewiste waarden. Een prioriteit krijgt intern de basiswaarde Normaal. De keuzemogelijkheden blijven beschikbaar.

- Projecten ondersteunen alle twaalf aanvullende velden in de tabel.
- Topics ondersteunen context, eigenaar en prioriteit. Acties ondersteunen omschrijving, deadline, opvolgdatum en prioriteit.
- Actoren ondersteunen organisatie, rol en e-mail. Overleg ondersteunt nummer, voorzitter en verslaggever. Waarden uit definitief overleg zijn beschermd tegen definitief verwijderen.
- Bij Groepen kun je eigen velden toevoegen. Beschermde gegevens staan bij **Systeemvelden**.
