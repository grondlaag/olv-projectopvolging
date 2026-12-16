# ADR 035 — Van agenda naar vervolgoverleg

## Aanleiding

Een lange lijst met suggesties duwde de agenda uit beeld. De twee routes voor
een vervolg hanteerden verschillende datumregels. Een nummer dat de datum
voorstelde werd opgehoogd als volgnummer.

## Beslissing

De voorbereiding toont maximaal vijf suggesties per pagina. Kritieke topics
komen eerst, daarna bronnen van achterstallige acties, bronnen die op een
beslissing wachten en overige open topics. Een actie kan aanleiding zijn om
een project of topic toe te voegen. De actietekst blijft in de opvolging onder
de eigenaar. Een controle beperkt zich tot de deelnemers en de geselecteerde
open acties. De aanduiding ‘Nog toe te wijzen’ geldt daarbij als ontbrekende
eigenaar. De gebruiker kan een toewijzing wijzigen via hetzelfde veld als in
het actieregister. Een definitief verslag toont geen actuele controles.

De vergadering en haar opvolger blijven gekoppeld via de bestaande bron-ID.
Beide routes gebruiken dezelfde datumcontrole en overname van punten. Een
vooraf gekozen latere afspraak heeft voorrang op de herhaling. Zonder afspraak
of herhaling kiest de gebruiker de datum. Afronden zonder vervolg blijft
mogelijk. Een bestaande opvolger kan direct geopend worden.

Een nummer dat eindigt op de exacte brondatum in JJMMDD of JJJJMMDD volgt de
gekozen datum. Een ander numeriek achtervoegsel telt door met behoud van
voorloopnullen. Een afsluitende brondatum in de titel volgt de nieuwe datum
bij DD/MM/JJJJ of JJJJ-MM-DD. Een handmatig aangepast voorstel blijft behouden.
Nummercontrole geldt binnen gekoppelde overleggen. Losse overleggen met gelijke
titels vormen geen automatische reeks.

De overname combineert vaste en doorgeschoven punten met de wachtrij en bij
afronden eventueel de punten met open vragen. Per brontype en bron-ID ontstaat
één punt. Bij overlap bewaart het punt de herhaling en het doel, met de titel
en eventuele aanleiding uit de wachtrij. De wachtrij wordt verbruikt bij
aanmaak. Privénotities, aanwezigheid en afgesloten acties gaan niet mee.

## Grenzen

Het JSON-contract blijft gelijk. De controles gelden bij het aanmaken en
bewerken van overleggen. De app herschrijft eerdere datums, nummers en
verslagversies in geïmporteerde bestanden niet. De controle op ontbrekende
eigenaars en deelnemers blijft een waarschuwing.
