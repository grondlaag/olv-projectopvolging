# ADR 042 · Structuurbeheer in Portfolio

## Beslissing

De projectstructuur heeft één beheerplek in Portfolio. De knop in de werkbalk en het menu Weergaven openen dezelfde component. In de gewone gegroepeerde projectlijst staat daarnaast een plus per groep voor snelle invoer. De standaardkeuze is Project. In de beheerboom is de standaardkeuze bij een groep een subgroep.

## Navigatie

De parameter `structuur` in de hashroute bewaart de keuze `boom`, `grafisch` of `tabel`. Zonder geldige keuze verschijnt het projectoverzicht. De vlakke projecttabel en de invoertabel hebben een eigen functie. In de eerste ligt de nadruk op projectvelden en sorteren. In de tweede vul je groepen en projecten in en wijzig je hun onderlinge volgorde.

Bij het wisselen binnen Portfolio blijven de projectfilters van kracht. De structuur toont ook lege groepen zodat de gebruiker altijd een bestemming kan kiezen. De link vanuit Instellingen en de eerdere route `#/settings?tab=structure` openen `#/portfolio?structuur=boom&weergave=all`. Zo zijn ook afgesloten projecten bereikbaar. De bewaarde voorkeur van de gebruiker blijft intact.

## Gegevens

De korte invoer en het plakken van rijen delen de toewijzing van de ouder, nummering, validatie en plaatsing. Een mislukte rij onderbreekt de volledige plakbewerking voor de nieuwe toestand wordt toegepast. Het JSON-contract blijft gelijk. De technische groep H-000 blijft buiten beeld. De naam van een nieuw project volstaat om het onder de gekozen groep te bewaren.
