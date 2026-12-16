# ADR 041 · Veldgroepen en de identiteit van keuzes

## Beslissing

Een veldgroep ordent eigen velden van één objectsoort. Ze krijgt een ID en een naam. De lijst van groepen bepaalt de leesvolgorde. Binnen elke groep blijft de bestaande veldvolgorde gelden. Velden zonder groep komen achteraan. In een project zonder groepen mag de gebruiker standaardvelden en eigen velden blijven mengen. Zodra er groepen bestaan, komen de instelbare standaardvelden voor de groepen.

Een veld behoudt zijn ID bij een verplaatsing. Het opheffen van een groep verwijdert alleen de groep en de verwijzingen ernaar, ook bij gearchiveerde velden. Een projectgroep in de structuur en een veldgroep in het formulier staan los van elkaar.

## Keuzes en historiek

Actortypes gebruiken de vroegere zeven sleutels en een UUID voor elke toevoeging. De naam is wijzigbaar. De keuzeknoppen, zoekfunctie, sortering en invoer vanuit het klembord delen deze namen. Bij een ontbrekende lijst levert de app dezelfde zeven types als vroeger. De lijst bevat geen personen.

Projecten bewaren keuzetekst. Een uitdrukkelijke hernoeming bewaart de keuzerecord en werkt exact overeenkomende teksten van hetzelfde projectveld en de bijbehorende opgeslagen filters bij. Losse tekst en een keuze met dezelfde tekst zijn hier technisch niet te onderscheiden. De interface toont daarom eerst het aantal betrokken projecten. Het vervangen van een regel in de gewone lijst werkt zoals beschreven in ADR 032.

Bij een hernoemd overlegtype volgen alleen open concepten met dezelfde tekst. Afgelopen en definitieve overleggen en bewaarde verslagversies blijven ongewijzigd. Waarden die gedrag sturen, zoals de status van een actie, blijven vast.

## Controle

Bij import valideert de app de sleutels, namen, doelen en verwijzingen. Een foutieve koppeling blokkeert het gebruik van dat bestand. De nieuwe gegevens zijn optioneel. Werk met dezelfde actuele appversie bij het uitwisselen van een bestand met nieuwe instellingen.
