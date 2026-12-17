# ADR 043 · Bijdragen schrijven en indelen

## Aanleiding

Tijdens een overleg wil de gebruiker een bijdrage snel omzetten en de tekst rechtstreeks opmaken. De betekenis van een eigen benaming moet voorspelbaar blijven voor planning, opvolging en bestaande verslagen.

## Besluit

Het journaal en het overleg gebruiken hetzelfde compacte menu voor systeemsoorten en eigen soorten. Elke systeemsoort heeft één bewerkbare naam. Een eigen soort krijgt bij aanmaak een eigen sleutel en een vaste systeemsoort als basis. De naam kan wijzigen. Archiveren haalt de soort uit de invoer en behoudt de koppeling met bestaande bijdragen. De filter op een systeemsoort omvat ook alle eigen soorten met die basis.

De teksteditor is gedeeld door de invoer, het bewerken op de rij en het eigenschappenpaneel van de bijdrage. De editor vertaalt zichtbare selecties naar posities in de bestaande tekst. Opmaak blijft opgeslagen als tekst met de ondersteunde Markdown-tekens. Plakken gebruikt alleen platte tekst. Het tonen van bestaande inhoud bouwt afzonderlijke tekstelementen op en controleert het protocol van elke link.

## Gevolgen

Een eigen actie blijft meetellen in Acties en in de opvolging per verantwoordelijke. Binnen dezelfde basis behoudt de bijdrage haar ID. Bij een andere basis blijft de bestaande omzetting met historiek gelden. Voor een nieuw soort gedrag is een domeinwijziging nodig. Het JSON-contract blijft achterwaarts leesbaar in de bijgewerkte app. Oudere versies met strikte validatie kunnen nieuwe sleutels weigeren.
