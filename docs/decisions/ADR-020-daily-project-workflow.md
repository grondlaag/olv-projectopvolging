# ADR-020 — Dagelijkse projectflow en gedeelde projecteditor

Status: aanvaard, 2026-09-09.

## Aanleiding

De app bood veel overlappende overzichten en twee afzonderlijke projecteditors.
Het startscherm gaf geen heldere prioriteit aan dagelijks werk. Projectstatus
bestond in het domein maar was niet rechtstreeks vast te leggen in het overzicht.

## Beslissing

- De bestaande `/dashboard`-route heet in de interface **Mijn werk** en toont
  drie werkblokken: persoonlijke open acties, komend overleg en projecten die
  aandacht vragen. Financiële stuurgetallen zonder vastgelegde rekenregel staan
  niet op deze startpagina. De onderliggende queries en budgetpagina blijven bestaan.
- Een projectlink vanuit Mijn werk opent het inhoudelijke dossier. Portfolio
  behoudt zijn bestaande inspectiegedrag en filters. De inspector heeft bovenaan
  een expliciete link naar het volledige dossier.
- De eerste projecttab heet **Overzicht**. Bestaande dashboard- en overview-URLs
  blijven werken. Actuele stand, eerstvolgende actie, volgend planningsmoment en
  aandachtssignalen komen vóór de ingeklapte dossierdetails.
- `ProjectEditor` is de enige projectformulierimplementatie. De volledige pagina
  en inspector delen velden, suggesties, validatie en inline structuur-/actorbeheer.
  Pagina-save keert terug naar de herkomst; inspector-save houdt het paneel open,
  reset de formulierstatus en beschermt ook een volgende bewerking tegen verlies.
- Een nieuwe actuele stand gebruikt `UpdateManagementService.addUpdate` met
  `Projectstatus` en `makeCurrent`. Het project blijft dezelfde identiteit en
  levenscyclusstatus houden; historische updates worden niet overschreven.
- Bestandsfeedback onderscheidt geen geopende set, een geopend bestand,
  wijzigingen waarvoor een back-up nodig is en een gedownload bestand. Een
  formulier-save bevestigt uitsluitend toepassing in de sessie. Een geslaagde
  download wordt niet voorgesteld als bevestigde IndexedDB-opslag.

## Afwijkingen van eerdere UI-afspraken

De dashboardwand en permanent zichtbare projectdetailblokken vervallen als
standaardpresentatie. Financiële details blijven bereikbaar in het dossier en
in Budget. Voortgang en omvang verhuizen uit de dossierkop naar Dossierdetails
en blijven in de gedeelde editor bewerkbaar. De startpagina vormt een expliciete
uitzondering op het algemene inspectiepatroon: haar projectlinks openen dossiers.

## Gevolgen en grenzen

Geen schemawijziging, nieuwe persistente collectie of wijziging van de
financiële rekenregels. Geen deployment. Clustertopics en de verdere
vereenvoudiging van overleg blijven volgende stappen; deze wijziging levert
eerst één complete dagelijkse projectflow als referentie op.

Regressies controleren gedeelde invoer, afsluiten na meerdere bewerkingen,
append-only statusmomenten, actieopvolging en een JSON-roundtrip. Playwright
controleert de dagelijkse keten en responsieve schermen met synthetische data.
