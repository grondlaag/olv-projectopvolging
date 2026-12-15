# Objecten en velden

Ga naar **Instellingen → Objecten en velden** en kies links een object. Op een telefoon kies je het object bovenaan. Via **Gerelateerd** spring je naar een andere veldlijst zonder het dossier te openen.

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

Kernvelden liggen vast. Open **Aanvullende velden** voor bestaande gegevens die je bij de snelle invoer meestal kunt overslaan, zoals site, afdeling en coördinator. Sommige aanvullende velden hebben een standaardwaarde of worden in een specifieke stap gevraagd. **Systeemgegevens** beschrijft de technische identificatie en historiek.

Bij **Groepen, Projecten, Topics, Acties, Actoren en Overleg** kun je eigen velden toevoegen. Een nieuw groepsveld geldt op alle niveaus. Een waarde wordt per groep ingevuld en wordt niet doorgegeven aan onderliggende groepen of projecten. Bestaande velden met beperkter bereik blijven behouden. Een administratieve code met voorloopnullen maak je als tekstveld aan.

De indeling in Instellingen beschrijft welke invoer nodig is. De uitgebreide bewerkformulieren en de opslag van bestaande velden blijven behouden. De app zet aanvullende velden niet automatisch om in eigen velden.
