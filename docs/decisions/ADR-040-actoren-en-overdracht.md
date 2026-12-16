# ADR 040 · Actoren, teams en overdracht

## Beslissing

Een actor kan in meerdere teams zichtbaar zijn. Elke rij bewerkt dezelfde fiche. De teamnaam is een kenmerk van de actor. Een leeg team bestaat alleen tijdens de invoer. De eerste actor bewaart het team in het bestaande JSON-formaat. Bij plakken binnen een groep telt de groepsnaam mee naast eventuele teams uit de zesde kolom.

## Open werk en historiek

De eis van een actieve eigenaar geldt voor nieuw en open werk. Een afgesloten of geannuleerd project of topic, een afgeronde of geannuleerde actie of fase en een behaalde of geannuleerde mijlpaal behouden hun eigenaar. Ook gearchiveerd werk behoudt zijn eigenaar. Elk item volgt zijn eigen status. Een open actie onder een afgesloten project gaat dus mee, net als een gemiste mijlpaal. Bij heropening moet een toegewezen eigenaar opnieuw actief zijn.

Bij een conceptoverleg gaan voorzitterschap, verslaggeving en open uitnodigingen mee, ook als het concept in het archief staat en later kan worden hersteld. Een geregistreerde aanwezigheid blijft altijd staan. Een afgelopen of definitief overleg en opgeslagen verslagversies blijven intact.

## Gevolgen

- Inactief zetten bewaart de fiche. Bij open werk leidt de schakelaar naar Overdragen. Een actieve personeelskoppeling vraagt eerst een aanpassing in Planning.
- Overdragen is bedoeld voor twee personen. De opvolger neemt het open werk over. De oorspronkelijke persoon behoudt de fiche, de teams en de historiek.
- Samenvoegen is bedoeld voor twee fiches van dezelfde persoon. De gekozen fiche behoudt haar naam en ingevulde contactgegevens. Ontbrekende gegevens en teams worden aangevuld. Bij strijdige eigen velden stopt de bewerking. De oude fiche verdwijnt alleen als geen verwijzingen overblijven.
- De controle en de bevestiging gebruiken hetzelfde voorstel op een kopie. Annuleren schrijft niets. Wanneer de sessie intussen verandert, vervalt het oude voorstel.
- Bij een gekozen gebruiker bewaart de actiehistoriek de namen op het moment van overdracht en de auteur van de wijziging. Zonder gekozen gebruiker meldt het paneel dat deze nieuwe historiekregel ontbreekt. De persoonlijke keuze van de vertrekkende actor gaat nooit over naar de opvolger.

Deze beslissing verfijnt [ADR 037](ADR-037-instellingen.md). De bestandsversie blijft gelijk.
