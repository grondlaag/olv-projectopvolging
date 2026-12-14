# ADR-028 · Capaciteit in werkuren

13 december 2026 · Aanvaard op de ontwikkeltak

## Aanleiding

ADR-017 deelde de weekuren door 40 en gebruikte een gemiddelde over alle kalenderdagen. Elke toewijzing die een periode raakte telde volledig mee. Dat vertekende korte opdrachten en verlof. De projectfilter verwijderde ook de inzet voor andere projecten.

## Besluit

Het bestaande profiel volstaat. De voltijdsnorm is het aantal contracturen gedeeld door de totale VTE. De projectcapaciteit per week is de norm maal de project-VTE, begrensd door de contracturen. Bij nul uren of nul VTE geldt voor de omzetting van de vraag de historische norm van 40 uur. Nieuwe profielen starten met 38 uur bij 1 VTE. Een bestaand bestand behoudt zijn waarden en het schema blijft 1.2.

De kalender verdeelt de week gelijkmatig over maandag tot en met vrijdag. Een afwijking verlaagt de beschikbare tijd op de betrokken werkdagen. Bij overlap geldt het laagste resterende percentage. Inzet blijft staan tijdens afwezigheid.

- VTE wordt omgerekend met de profielnorm en de fasefactor.
- Expliciete weekuren worden verdeeld over vijf werkdagen. Een totaalvolume wordt gelijk verdeeld over de werkdagen van de volledige toewijzing. De fasefactor wijzigt expliciete uren niet.
- Een totaalvolume dat uitsluitend in een weekend valt, komt volledig op de eerste dag terecht en geeft bij positieve inzet een waarschuwing. Wekelijkse inzet zonder werkdag levert nul uren op.
- Indicatieve VTE gebruikt de fasefactor en staat als afzonderlijke raming buiten het geboekte totaal. De portefeuilleraming gebruikt enkel projectomvang.

## Gevolgen

De maand telt de uren van de eigen dagen. De week begint op maandag. Elke dag met meer inzet dan beschikbare uren markeert een conflict voor de persoon of asset in die periode, ook bij een positief saldo. Een projectfilter selecteert de betrokken personen en assets en toont hun totale belasting naast de geselecteerde inzet.

Deze beslissing vervangt de rekenregel van ADR-017. De bronwaarden worden niet herschreven. Controleer bij oudere profielen of de weekuren inderdaad contracturen voorstellen. Feestdagen en vaste vrije dagen vragen ingevoerde kalenderafwijkingen. Er is geen automatisch persoonlijk weekrooster.
