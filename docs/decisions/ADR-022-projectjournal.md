# ADR 022 — Projectjournaal, verplaatsingen en foto's

## Besluit

Het vaste systeemtopic T-000 projecteert projectrecords. Het project-ID
identificeert de bestemming binnen de werkruimte. Er komt geen fictief
topicrecord bij. Een expliciete volgorde in JournalLayout krijgt voorrang
op de chronologische topicsortering uit ADR 014. Binnen elk topic blijft
de bestaande chronologie van acties, updates en vragen behouden.

Een verplaatsing past de ouder van bestaande records aan. Beslissingsvragen
en hun gekoppelde beslissing reizen samen. De toepassing weigert een ander
project, een gesloten bestemming en het verplaatsen van een actuele stand.
De gebruiker kiest eerst een nieuwe actuele stand. De validatie controleert
de relaties voordat de nieuwe toestand wordt gepubliceerd.

Een foto hoort bij een bijdrage via het ID. Daardoor blijft de koppeling
behouden na herschikking. De browser leest de camera pas na een bewuste
keuze en vraagt geen audio. Een canvas levert een verkleinde JPEG. De app
bewaart de foto lokaal in de gegevensset en stuurt ze niet naar een server.

## Gevolgen

De lokale gegevensset, herstelkopieën en exports bevatten ook de foto's.
Wie het bestand ontvangt, kan ze lezen. De omvang neemt toe per afbeelding.
Dit is geschikt voor incidentele werffoto's. Grote verzamelingen vragen
afzonderlijk documentbeheer. Gebruik bij voorkeur beelden zonder personen,
naamkaartjes, patiëntinformatie of schermen met gevoelige gegevens.
