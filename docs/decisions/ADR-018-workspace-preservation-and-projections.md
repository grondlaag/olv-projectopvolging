# ADR-018 — Gegevensbehoud en brongebonden werkruimte

## Beslissing

Bekende velden worden nog steeds door Zod en de relationele domeincontroles
gevalideerd. Onbekende record- en auditvelden worden verliesloos doorgelaten;
onbekende envelopevelden en collecties worden in `DataFileSession.preservation`
bewaard, buiten de domeincollecties en indices. Beide downloadacties en lokale
snapshots nemen die metadata mee. Bekende velden krijgen bij export voorrang.
Onbekende schemas blijven geblokkeerd. De verplichte recordvorm van schema 1.2
verandert niet; daarom is geen nieuwe schemaversie nodig.

De migratie van 1.0 vult alleen ontbrekende planningcollecties aan. Zij mag
bestaande gegevens in zulke collecties niet leegmaken. Oudere lokale snapshots
krijgen dezelfde ontbrekende collecties en capaciteitsnormalisatie; onbekende
versies en ongeldige relaties blokkeren herstel. Een onleesbaar snapshot wordt
niet automatisch gewist.

Vóór bevestigde vervanging van een actieve dataset wordt een afzonderlijk
IndexedDB-herstelpunt `before-import` geschreven. Mislukken blokkeert vervanging.
Het bestandspaneel kan dit herstelpunt opnieuw aanbieden. Er is één voorafgaand
herstelpunt, naast de actieve herstelkopie. Dit is geen onbeperkt back-uparchief.

## Projecties en historie

`buildPlanningJournal` projecteert beide bestaande soorten mijlpalen rechtstreeks
uit `planning` en `milestones`. Planningsmutaties registreren wijzigingen in de
bestaande `log`-collectie, met het oorspronkelijke bron-ID. Statuswijzigingen,
mijlpaaldatums en gewijzigde topic-/faseafhankelijkheden komen in de
journaalprojectie; overige veldwijzigingen blijven beschikbaar als historie.
Er worden geen parallelle updates, topics of planningrecords gemaakt.
Historie van vóór deze wijziging kan niet achteraf worden gereconstrueerd.

Bestandsverwijzingen blijven `Evidence`: titel/bestandsnaam, type, notities,
datum en URL of pad. Een correctie maakt een nieuw Evidence-record met behoud
van eventuele onbekende metadata. Een Evidence met type `Bestandsversie` koppelt
de vorige versie aan de nieuwe via een interne hashroute. Binaire bestanden
blijven buiten de dataset. Er is geen automatische bereikbaarheidscontrole van
externe bestanden en geen schrijfverbinding met SharePoint of fileservers.

## Interactie

Project-, actie-, actor- en bewijsinspectie gebruiken de bestaande `record`
queryparameter. Planning gebruikt `inspect`, onafhankelijk van de uitgeklapte
boomrijen. Projectjournaalselectie gebruikt `topicId` en `entryId`; gesloten
topics openen wanneer een directe link ernaar verwijst. Projectbijdragen staan
naast topicbijdragen in hetzelfde dossier. De vaste topiccode is niet bewerkbaar.

Actoren hergebruiken het bestaande instellingenformulier. Budget gebruikt de
bestaande aggregaties en correctiehistorie. Onbesliste financiële kernformules
worden niet ingevuld met veronderstellingen.

## Compatibiliteit

Aanpassing 15 december 2026. De vijf standaardhoofdstukken vervallen. De fasesuggesties blijven behouden. De technische opvang H-000 ontstaat pas bij een eerste ongeordend project of een losse notitie. Bestaande bestanden behouden hun indeling.
Bestaande datasets, codes, hoofdstukken, UUID's en budgetfeiten worden niet
heringedeeld. Excel blijft een geïsoleerde regressie-/migratieadapter volgens
het repositorycontract. Plan Pin blijft buiten de productierouter.
