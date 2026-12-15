# ADR 034 — Eén projectstart en één groepskeuze

## Aanleiding

Start, Portfolio en Structuur stelden verschillende eisen aan een nieuw project.
In Portfolio vroeg de fiche om een code en een hoofdstuk, zelfs als de gebruiker
nog geen indeling had gemaakt. Bij de eerste bijdrage moest de gebruiker na de
naamkeuze opnieuw verzenden.

## Beslissing

De korte invoer vraagt alleen de projectnaam. De applicatie kiest de eerste
vrije code vanaf P-001 en houdt daarbij ook rekening met gearchiveerde projecten.
P-000 blijft voor losse notities. Een nieuw project krijgt status Idee en een
lege fase. Bestaande statussen en fasen blijven behouden. De uitgebreide fiche
behoudt haar veldvalidatie. Een gebruiker kan die fiche ook later invullen.

Het project verwijst naar de gekozen groep via de bestaande hoofdstuk- en
clusterrelaties. Zonder groep maakt de applicatie bij het bewaren zo nodig
H-000 aan. Het zichtbare pad volgt de groepsboom. Een subgroep die vanuit de
fiche wordt gemaakt, bewaart de gekozen ouder in `parentGroupId` en behoudt de
clusterrelatie voor omschrijving en historiek. De JSON-structuur blijft gelijk.

Bij de eerste bijdrage zonder actieve auteur vraagt de editor een naam.
De bevestiging gebruikt het actuele klad en de gekozen actor. Annuleren laat
het klad lokaal staan. De naamkeuze blijft gebonden aan de gegevensset en het
browserprofiel volgens ADR-030. De auteur van een verzonden bijdrage reist
wel mee met het bestand.

## Gevolgen

Start en Portfolio openen het journaal. Structuur behoudt de actieve weergave.
Een korte invoer kan een onvolledige projectfiche opleveren. De gebruiker vult
verplichte detailvelden aan bij het opslaan van de uitgebreide fiche.
