# ADR 030 — Persoonlijke identiteit per gegevensset

## Besluit

Het uitwisselen van een JSON-bestand mag de huidige gebruiker van de ontvanger niet bepalen. De browser bewaart alleen de gekozen actor-ID onder `olv.actor.<dataSetId>`. Bestandsnaam en pad zijn geen sleutel. Twee kopieën met dezelfde gegevensset-ID delen dus dezelfde lokale voorkeur. Verschillende browserprofielen hebben elk hun eigen voorkeur.

Bij een eerste import blijft de keuze leeg. De gebruiker mag meteen een naam kiezen of de gegevens bekijken zonder naam. Bevestigen van de bestandskeuze past de lokale voorkeur toe. Annuleren laat de actieve sessie en de bewaarde keuze ongemoeid. Een verwijderde of gedeactiveerde actor wordt nooit automatisch gekozen. Bij geblokkeerde browseropslag geldt de keuze alleen in het geopende tabblad.

## Werkmodel

De app plaatst de geldige keuze tijdens het werken in `config.currentActorId`. Daardoor blijven de bestaande controles voor auteurs, acties en auditgegevens bruikbaar. De keuze zelf wijzigt geen gedeelde gegevens of tijdstempels. Een nieuwe persoon aan het register toevoegen is wel een gedeelde wijziging.

JSON en nieuwe herstelkopieën gebruiken de gedeelde configuratie zonder de persoonlijke keuze. Bij heropening en herstel negeert de app de actor uit oudere bestanden. Semantische vergelijking van de gedeelde gegevens sluit alleen deze keuze uit. Bestaande auteurs, auditvelden en verantwoordelijken behouden hun ID.

Dit biedt geen authenticatie of rechtenbeheer. Wie een browserprofiel deelt, kan de laatst gekozen naam zien en wijzigen.
