# ADR 033 — Lokaal herstel per gegevensset

## Aanleiding

Tijdens een herlaadproef kon de laatste bevestigde bijdrage verdwijnen. De opslag wachtte 250 ms na de laatste wijziging. Twee tabbladen konden bovendien dezelfde herstelkopie vervangen.

## Beslissing

Een abonnement op de sessiestore start meteen een IndexedDB-transactie bij een bevestigde wijziging. De app meldt succes wanneer de nieuwste transactie voltooid is. Een nieuwe bijdrage en het wissen van de bijbehorende kladversie gebeuren binnen dezelfde transactie. Tijdens het typen schrijft de app alleen het kladgedeelte van de gegevensset. De status van de laatste JSON-download blijft onafhankelijk van lokaal herstel.

Een exclusief Web Lock op de gegevensset-ID beschermt openen, herstel en verwijderen binnen dezelfde browseropslag. Bij herstel leest de app de kopie opnieuw nadat het slot verkregen is. Het tweede tabblad kan de bewerking overnemen zodra het eerste tabblad sluit of van bestand wisselt. Een bestandswissel reserveert eerst het nieuwe slot en geeft het vorige pas vrij bij de overstap. Een hernoemde JSON met dezelfde ID valt onder hetzelfde slot.

De bestaande IndexedDB bevat per gegevensset de sessie, de lijstgegevens, een afzonderlijk kladgedeelte en eventueel een herstelpunt van vóór import. De sleutel `active` verwijst naar de laatste opgeslagen gegevensset. De app herkent ook de vroegere volledige kopie onder die sleutel. Een tabblad onthoudt zijn eigen laatst bewaarde gegevensset-ID in sessionStorage. Project en overleg gebruiken aparte kladsleutels op basis van topic en eventueel agendapunt.

## Grenzen

Lokale kopieën en kladversies zijn beschikbaar binnen het browserprofiel, ook wanneer iemand de actieve actor wijzigt. De actorselectie is geen toegangsbeveiliging. Wie browsergegevens wist, kan lokale kopieën verliezen. De JSON bevat alleen bevestigde inhoud. Browserprofielen en apparaten synchroniseren niet met elkaar.

Bij ontbrekende Web Locks schakelt de app lokaal schrijven uit en blijft JSON-download mogelijk. Bij een opslagfout blijft de waarschuwing staan tot een geslaagde schrijfactie. Een onderbroken transactie kan nog verloren gaan. Controleer daarom het bestandsmenu en download na het werk een JSON-back-up.

## Herladen onmiddellijk na invoer

Tijdens een proef met onmiddellijk herladen ontbraken twee bevestigde
bijdragen in de export. De opslag controleert nu per verbinding of de oude
volledige kopie nog onder de actieve sleutel staat. Alleen die migratie vraagt
nog een leesopdracht tijdens het schrijven. Bij gewone wijzigingen vraagt de
app onmiddellijk na het klaarzetten van de schrijfopdrachten een expliciete
commit aan in browsers die dit ondersteunen. De app meldt lokaal succes pas
wanneer IndexedDB bevestigt dat de transactie is voltooid.
