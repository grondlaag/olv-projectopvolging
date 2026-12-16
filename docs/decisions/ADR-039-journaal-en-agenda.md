# ADR 039 · Journaal en agenda

## Aanleiding

Een project kan meerdere updates en beslisvragen over hetzelfde onderwerp bevatten. Een gebruiker wil één daarvan agenderen en later extra context toevoegen zonder dubbel agendapunt. Een eerder gestelde vraag kan in het overleg beantwoord worden.

## Besluit

Het gegevensbestand kan eigen benamingen voor de vier soorten bijdragen bevatten. De soort blijft de sleutel voor sneltoetsen, gedrag en verslaggeving. De filters combineren zoektekst, soort en de eigen toestand van de bijdrage. De titel van het topic blijft als context staan. Zo blijft ook een open actie in een gesloten topic vindbaar.

Een bijdrage uit T-000 gebruikt het project als agendapunt. Een bijdrage uit een topic gebruikt het topic. Bij een bestaand punt vult de dienst de aanleiding aan en behoudt hij de voorbereiding en de volgorde. Een open actie gebruikt haar eigen actie-ID en volgt de bestaande groepering per verantwoordelijke.

Bij een gekozen overleg verbindt de app de bijdrage met het punt via MeetingLink. Een ingeplande bijdrage blijft als context zichtbaar in de compacte overlegweergave. Voor een nieuwe beslisvraag in de notulen moet de koppeling de status discussed hebben. De aanleiding wordt bij het opbouwen van het verslag bewaard. Latere wijzigingen in het journaal laten de opgeslagen versie intact.

## Gevolgen

Een verwijderd agendapunt telt niet meer mee voor de gekoppelde planning. Dezelfde bijdrage kan dan opnieuw worden ingepland. De wachtrij van een reeks zonder concrete datum blijft werken per project of topic met de ingevulde aanleiding. Ze maakt pas bij het aanmaken van het vervolg een agendapunt aan.

De browser onthoudt de oorspronkelijke inklapstand per dossier. Bij filteren houdt het journaal de tijdelijke inklapstand apart. Een index per object-ID beperkt het opzoeken van foto's, afsluitingen en overlegkoppelingen in lange historieken.
