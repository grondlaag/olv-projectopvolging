# ADR-029 · Fasetabel en verschuivingen

13 december 2026 · Aanvaard op de ontwikkeltak

## Aanleiding

De projectplanning moet korte wijzigingen in datums en inzet ondersteunen zonder telkens een eigenschappenpaneel te openen. Een fase kan mensen op verschillende tijdstippen inzetten. Een verschuiving moet daarom ook de gevolgen voor die inzet tonen.

## Besluit

Het project toont bewerkbare cellen naast de Gantt. De tabel en de balken gebruiken dezelfde fase- en toewijzingsrecords. Eén rij kan tegelijk in bewerking zijn. De bestaande planningsdienst maakt een kandidaatversie in het geheugen. Voor de betrokken personen gebruikt de voorvertoning de weekberekening van ADR-028 met alle projecten. Toepassen vervangt de lokale toestand alleen als de bron ondertussen ongewijzigd is. Annuleren bewaart geen wijzigingen of logregels.

De planningsdienst past dezelfde datumregels toe bij opslaan via het eigenschappenpaneel.

- Een fase start op zijn vroegst de kalenderdag na het einde van haar voorganger. Een verplaatsing die een voorganger of opvolger overlapt wordt geweigerd. De cycluscontrole blijft gelden. Bestaande bestanden worden bij openen niet herschreven.
- Bij gelijkblijvende duur verschuiven actieve toewijzingen met dezelfde kalenderdagen als hun fase. Bij een gewijzigde duur volgen toewijzingen die exact de hele fase besloegen beide nieuwe grenzen. Deeltoewijzingen behouden dan hun datums. Een wijziging die een eerder ingesloten deeltoewijzing buiten de fase zou plaatsen wordt geweigerd.
- Een toewijzing kan afzonderlijk worden gepland. De fasetabel waarschuwt bij inzet buiten de fase en overbelasting. Deze waarschuwingen blokkeren het opslaan niet.
- Opvolgers, mijlpalen, contractuele projectdatums en journaalbronnen behouden hun datums. De tabel meldt mijlpalen die buiten de nieuwe periode vallen.

## Gevolgen

De beperking tot alleen bekijken uit ADR-009 vervalt voor fase- en inzetbalken in de projectplanning. Portfolio blijft een overzicht. Het JSON-schema en de oorspronkelijke ID's blijven behouden. De lengte van een balk volgt uit de twee datumcellen. Slepen verplaatst de volledige balk.
