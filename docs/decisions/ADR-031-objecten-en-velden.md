# ADR 031 — Objecten en velden

## Besluit

De getypeerde catalogus in `src/application/services/object-catalog.ts` beschrijft de gebruikersobjecten, kernvelden, herkomst bij invoer, aanvullende velden en navigatie. De domeinregels blijven de invoer valideren. De lijst van technische collecties bepaalt de schermindeling niet. Zo delen updates en beslissingen een collectie en tonen we de twee historische groepscollecties als één object.

Het nieuwe veldbereik `groups` dekt beide groepscollecties met één definitie en één veld-ID. De gegevens blijven bij de oorspronkelijke groep. Een bestaand veld behouden we met zijn oorspronkelijke bereik, ook als het op het andere bereik een naamgenoot heeft. Naam- en typecontroles houden rekening met overlap. Voor nieuwe of hernoemde velden reserveren we ook de leesbare namen uit de catalogus. Voorheen geldige namen blijven bij import en ongewijzigd opslaan toegestaan.

## Gevolgen

De app leest bestaande bestanden zonder conversie. Een bestand met een nieuw groepsveld vereist een appversie die dit bereik ondersteunt. De catalogus wijzigt geen historische waarden en voegt geen verplichte invoer toe. De context van een topic mag leeg blijven. De app controleert de structuur en de waarden afzonderlijk. Zie [objecten en velden](../objecten-en-velden.md).
