# Compacte werkruimte — architectuurreview

12 december 2026 · uitgangspunt main op 0cb605c · sessie 01

## Besluit

Behoud de statische React-app, hashrouter en lokale gegevensstroom. De eerste
ontwerpwijziging kan de bestaande navigatie en inspectoren hergebruiken.
De opslag, domeinregels en het gegevensschema blijven daarbij gelijk.
Deze review verandert geen productieschermen.

## Waar de volgende wijziging thuishoort

| Onderdeel | Bestaand gedrag | Aanpak voor sessie 02 |
| --- | --- | --- |
| AppShell en AppHeader in src/design-system/components | De shell beheert herstel, navigatie en de inspector. De kop combineert zoeken, aanmaken en bestandsstatus. | Maak de kop compacter. Houd zoeken, nieuw en onbewaarde wijzigingen zichtbaar. Groepeer secundaire bestandsacties. Behoud sneltoetsen en focusbeheer. |
| src/features/portfolio/portfolio-page.tsx | De platte en gegroepeerde weergave bouwen projectrijen apart op. Beide openen al een inspector via de URL-parameter record. | Gebruik één rijcomponent voor beide. Een klik op een celbediening mag niet tegelijk de rij openen. Bewaar filters en scrollpositie. |
| src/app/preferences/workspace-preferences.ts | Andere tabellen kennen al compacte en ruime weergave. Portfolio bewaart benoemde weergaven in de gegevensset volgens ADR-021. | Gebruik lokale voorkeuren voor dichtheid en ingeklapte navigatie. Wijzig bij het in- of uitklappen geen projectgegevens. |
| src/application/queries en src/application/services | Queries leveren de rijen. Services bewaken relaties en historiek. | Laat inline wijzigingen via dezelfde services lopen als het formulier. Bewaak ook bij toetsenbordbediening de selectie en valideer vóór opslaan. |
| src/infrastructure/json en sessieherstel | De appversie is 1.2.0. Het bestandsformaat is 1.3.0. Oudere schema’s 1.0 tot en met 1.2 worden genormaliseerd. | Behoud beide versies afzonderlijk. Houd eigen velden, onbekende metadata en UUID’s intact. Een herstelpunt is geen bevestiging van een download. |

## Eerste gebruikstest voor het ontwerp

1. Open een synthetisch portfolio met lange namen, meerdere clusters en eigen velden.
2. Filter op een hoofdstuk. Open een project met één klik of via het toetsenbord.
3. Wijzig een eenvoudig veld rechtstreeks. Controleer dat de inspector niet onverwacht opent.
4. Sluit de inspector met Escape. Controleer focus, positie en filters in beide rijweergaven.
5. Wissel van dichtheid. Deze stap mag op zichzelf de gegevensset niet als gewijzigd markeren.
6. Herhaal op 390, 768 en 1440 pixels. Meet het aantal zichtbare projectrijen en het aantal handelingen vóór en na. Alleen de tabel mag horizontaal scrollen.
7. Exporteer en heropen. Controleer dat uitsluitend de bedoelde recordwijziging, bijbehorende historiek en verwachte exportmetadata verschillen.

## Risico’s en grenzen

- De productiepublicatie volgt main. Gebruik de ontwikkelbranch voor de proefversie.
- Houd bestandsherstel en niet-bewaarde invoer bereikbaar bij een smallere kop.
- Profileer globaal zoeken los van renderen. De synthetische proef met 500 projecten en 20.000 acties duurde 247 ms voor zoeken. De algemene richtwaarde voor geïndexeerde queries is 150 ms. Eén meting onder gelijktijdige testbelasting bewijst geen regressie.
- De lokale modus blijft zonder netwerk werken. Gedeeld bewerken en machtigingen vereisen een afzonderlijke beslissing en een test met twee gebruikers.
