# ADR 044 · Herstel, traceerbaarheid en begrensde prestatieverbetering

Datum: 23 december 2026. Status: aanvaard.

## Aanleiding

De integrale controle vond een ontbrekende herstelmigratie voor schema 1.3,
stilzwijgend gecorrigeerde versieconflicten in oudere JSON en overdrachten zonder
actiehistoriek. Kleine actiewijzigingen kopieerden bovendien alle collecties.

## Beslissingen

- JSON en lokale versie-2-snapshots delen de ondersteunde schemaversies 1.0 tot
  en met 1.4. Een verschil tussen kop- en configuratieversie blokkeert vóór de
  migratie. De aparte versie-1-legacyherstelroute blijft behouden.
- Overdracht van open verantwoordelijkheden, ook tijdens samenvoegen, vereist
  een gekozen actieve uitvoerder. Elke eigenaarwijziging van een actie krijgt
  historie; alle gewijzigde verantwoordelijkheden krijgen actuele auditvelden.
  Dit vervangt de anonieme overdrachtuitzondering uit ADR 040. Bestaande
  historische records worden niet herschreven.
- Gewone actiemutaties delen ongewijzigde collecties en indices. Nieuwe of
  gewijzigde actie-indices moeten equivalent blijven aan volledige normalisatie.
  Bronverplaatsingen mogen volledig normaliseren. Andere services behouden hun
  bestaande strategie: dit is geen algemene herschrijving van mutaties.
- Directe IndexedDB-opslag gebruikt een schrijfview op de onveranderlijke
  sessietoestand. `put` maakt de opslagkopie. Expliciete snapshots voor herstel,
  overdracht en tests blijven onafhankelijke kopieën. Er komt geen debounce of
  vertraagde autosave bij.
- Profiling van 45–62 MiB JSON toont seconden werk voor parsing en validatie.
  De browseradapter verwerkt bestanden vanaf 5 MiB in een lokale moduleworker.
  Deze gebruikt dezelfde JSON-adapter en validatie. De worker wordt na succes
  of fout beëindigd. Zonder Worker-ondersteuning blijft de gewone lokale route
  bruikbaar. Geen gegevens verlaten de browser. Er verandert geen JSON-schema.
- Documentinhoud en exportorkestratie horen bij de applicatielaag. De
  compositielaag verbindt de exportpoort met de lazy geladen PDF-/clipboardadapter.
  Legacy MeetingLink-metadata wordt door een applicatieprojectie gelezen.
- De releasecontrole parseert JSON onafhankelijk van witruimte, BOM en escapes
  en vereist `dist/index.html`. LF wordt expliciet vastgelegd voor alle
  tekstbestanden, inclusief Windows-checkouts.

## Afwegingen en verificatie

IndexedDB moet nog steeds de volledige sessie opslaan: deze wijziging introduceert
geen deels opgeslagen sessies. Een groot bestand kost nog geheugen en de worker
moet het resultaat naar de hoofdthread kopiëren. De benchmark rapporteert daarom
ook browseropslag en de complete wijzigingsflow; losse servicetijden zijn geen
garantie voor de totale interactietijd.

De regressies vergelijken indices met volledige normalisatie, doorlopen herstel
van iedere ondersteunde versie en vergelijken export/heropening semantisch.
Playwright controleert de echte worker, IndexedDB, schema-1.3-herstel en klad.
De synthetische fotopayloads testen bestandsgrootte en opslag, geen camerakwaliteit.
Vitest wacht expliciet op echte lazy route-imports en ruimt iedere router op.
Er worden geen routeassertions verwijderd en geen willekeurige sleeps toegevoegd.

Zie [auditrapport](../overhaul-audit-2026-12-23.md) voor de uitgevoerde resultaten.
