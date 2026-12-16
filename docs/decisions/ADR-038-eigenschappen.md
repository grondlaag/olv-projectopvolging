# ADR 038 · Eigenschappen en selectie

## Aanleiding

Het projectjournaal, een gekoppeld bestand en een inline actor kunnen tegelijk
een bewerking bevatten. Een tweede formulier kan de navigatiecontrole van het
eerste verdringen. Een ingeklapte fiche kan bij herselectie al bestaan.

## Besluit

De werkruimte kiest het record en geeft de editor een sleutel per record.
Het projectjournaal gebruikt topicId en entryId, ook voor T-000 met het project-ID
als context. De projectplanning houdt één selectie bij. De bestaande
gegevensstructuur en de lokale JSON-uitwisseling blijven behouden.

InspectorDock volgt de aanwezige record-inspector-elementen in de applicatieshell.
Alleen het voorste zichtbare paneel accepteert interactie. Inklappen laat de
formulieren bestaan. Bij herselectie activeert revealInspector het bestaande
element. Bij een nieuw type formulier gebruiken we InspectorDismiss voor
afsluiten en de gemeenschappelijke paneelknop voor inklappen.

FormGuardProvider registreert de openstaande wijzigingen van de werkruimte en
haar formulieren bij één navigatiecontrole van React Router. Het bevestigingsvenster
staat buiten de inactieve panelen. Een geslaagde opslag geeft alleen de eigen
bewerking vrij. Een formulier met expliciete opslag kan useInspectorDraft
gebruiken. Bij een lokale selectiewissel controleert de werkruimte zelf of de
te vervangen fiche nog invoer bevat.

## Gevolgen

Toetsenbordfocus en scrolpositie blijven onafhankelijk van de breedte van het
paneel. De voorkeuren voor breedte en vastzetten blijven in de browser.
De tijdelijke invoer van een formulier is pas na opslaan onderdeel van de sessie.
Voor nieuwe panelen testen we herselectie, wisselen, annuleren en opslaan
zowel met als zonder een onderliggend formulier.
