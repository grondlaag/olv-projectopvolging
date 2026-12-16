# ADR 036 — Van afspraak naar Mijn werk

## Aanleiding

Een verantwoordelijke wil soms eerst informatie opvragen en later het resultaat
opleveren. Ook voor acties zonder deadline is dagelijkse opvolging zinvol.

## Beslissing

Een actie behoudt één identiteit in overleg, journaal en register. De
opvolgdatum is een optionele gedeelde kalenderdatum bij die actie. Ze mag
voor of na de deadline vallen. De bestaande datumfilters, laattijdigheid
en planning blijven de deadline gebruiken. De actiedienst registreert
wijzigingen in de historiek. Bewerkingen van de brontekst laten de opvolgdatum
intact. Afronden bewaart beide datums en de bestaande definitieve verslagen.

Te bespreken toont de eigen open acties op actieve conceptagenda’s vanaf
vandaag. Afgeronde vergaderingen vallen weg, ook als het verslag nog in
voorbereiding is. Bij samenloop verwijst de actie naar de eerstvolgende
vergadering. Via het actieregister blijft elk conceptoverleg afzonderlijk
filterbaar, ook een eerdere vergadering waarvan de opvolging doorloopt.

De ster bewaart voor één lokale dag maximaal drie actie-ID’s per actor en
gegevensset in de browser. Alleen eigen open acties tellen. De dagkeuze
wijzigt geen gedeelde gegevens en vereist geen nieuwe download.

## Gevolgen

Het bestandscontract gaat naar 1.4.0. De expliciete migratie uit 1.3 wijzigt
uitsluitend de bestandsversie en de configuratieversie. Eerdere versies van
de app kunnen nieuwe downloads weigeren. De dagkeuze blijft op dit apparaat.
