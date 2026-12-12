# ADR 026 — Eén werkbalk voor de overzichten

## Beslissing

Mijn werk, Acties, Planning, Budget, Overleg en Instellingen gebruiken met een geopend bestand dezelfde kop als het portfolio. De pagina levert één h1 en eventuele lokale acties aan via ModuleHeading en WorkspaceBar. De shell behoudt de navigatie, het bestandsmenu, globaal zoeken en de sneltoetsen. Zonder geopende sessie blijft de instap voor bestandsbeheer beschikbaar.

FilterPanel scheidt de zoekopdracht of projectkeuze, de weergave en de overige filters. De pagina beheert de waarden en de URL. Een mobiele categorie- of weergavewissel gebruikt dezelfde status als de desktopbediening.

## Laden en gegevens

Het dashboard is direct beschikbaar. De shell vangt het laden van de andere routes op rond de Outlet. De projecteditor krijgt een afzonderlijke laadgrens zodat het huidige overzicht blijft staan. Het inline actorformulier kan zonder de projecteditor geladen worden. Eén functie koppelt validatiefouten van de formulieren aan hun velden.

De globale zoekopdracht behoudt de bestaande volgorde. Bij voldoende resultaten stopt de scan. Een tijdelijke cache hergebruikt de genormaliseerde dossiernaam binnen dezelfde zoekopdracht en vervalt daarna. Dit voorkomt verouderde resultaten na een wijziging of bestandswissel.

## Gevolgen

De eerste opening van een module kan een extra netwerkverzoek naar een statisch bestand vereisen. Een zoekterm met weinig treffers doorloopt nog steeds alle relevante records. De JSON-structuur, domeinregels en hashadressen blijven gelijk. Er is geen migratie nodig.
