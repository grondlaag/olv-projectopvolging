# ADR 037 · Instellingen per werkruimte en veilig opruimen

## Aanleiding

De zichtbare groepsstructuur kon afwijken van de oude interne indeling. Een verplaatste tak kon daardoor het archiveren van een lege groep beletten. De overdracht van een actor vormde een tweede risico zodra de opvolger al op de deelnemerslijst stond.

## Besluit

- De zichtbare ouder bepaalt de structuur. De services synchroniseren de interne koppeling van de betrokken tak en herstellen oude verwijzingen wanneer de gebruiker een groep archiveert. Alleen openen van een bestand wijzigt geen records.
- Toekomstige uitnodigingen aan dezelfde persoon voor hetzelfde overleg worden één deelname. Bestaande rollen blijven leesbaar en strijdige eigen velden blokkeren de overdracht. Geregistreerde aanwezigheid en afgesloten vergaderingen blijven bij de oorspronkelijke actor. Een vervolg neemt alleen actieve actoren mee.
- Een overdracht bewaart de oude fiche als inactief. Bij samenvoeging krijgen de contactgegevens van de gekozen fiche voorrang. De app vult ontbrekende contactgegevens aan en combineert teams. Zolang een verwijzing overblijft, blijft de oude fiche raadpleegbaar.
- Teams zijn optionele namen per actor. Ze regelen de filters. Ze verlenen geen rechten en leggen geen capaciteit vast.
- Projecten samenvoegen behoudt beide sets projectvelden. De bron sluit en de inhoud verhuist naar het bestaande doel. Omzetten naar topic maakt wel een nieuw topic. Bij een eigen projectplanning, projectgebonden conceptoverleg of onverenigbare relaties stopt de bewerking voor het opslaan.
- Het wijzigen van meerdere projecten gebeurt in één gecontroleerde stap. Alleen de gekozen velden veranderen. Voor een afzonderlijk project werkt een eenvoudige wijziging bij het verlaten van het veld de sessie bij. Een expliciete download maakt de externe kopie.

## Gevolgen

Instellingen volgt de zes werkruimtes. De veldentabel is per werkruimte beschikbaar. De persoonlijke periode van Mijn werk blijft in de browser. De configuratie, teams en projectgegevens reizen met de bestaande JSON mee.

De controles staan in de tests voor groepsstructuur, instellingen, dossieromzetting en in de browserproeven voor Instellingen.
