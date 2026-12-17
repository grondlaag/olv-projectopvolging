# Overlegwerkruimte — controle en oplevering

8 september 2026. Vervolg op de werkruimte-audit en de aanvullende feedback
over hoofdstukgroepering, een compacter journaal en de volledige actielijst.

## Gedrag en beslissingen

- Agenda-items blijven in hun vrije volgorde. Sleepgrepen en pijlen wijzigen
  dezelfde opgeslagen volgorde. Opeenvolgende hoofdstukken, clusters en projecten
  worden afzonderlijk samengevoegd; één hoofdstuk kan dus meerdere clusters
  bevatten zonder herhaalde hoofdstukkop. De hiërarchie gebruikt de uitklappers
  en visuele stijl van het portfolio.
- Verwerken toont één doorlopend journaal van geselecteerde project- en
  clustertopics. Een geselecteerd project neemt zijn topics mee. Expliciet
  geagendeerde topics behouden hun eigen plaats en verschijnen niet dubbel.
- De puntenlijst is standaard ingeklapt. De kop is kleiner, KPI's staan in
  Voorbereiden en topictitels verschijnen één keer. De huidige vergadering
  wordt niet bij iedere journaalbijdrage opnieuw als link herhaald.
- Composer, inline bewerken, typewisseling en eigenschappen zijn gedeeld met
  het projectjournaal. Nieuwe records uit het eigenschappenpaneel krijgen ook
  hun overlegkoppeling. Bestaande historische tekst wordt niet door een gewone
  bewerking als nieuw aangemerkt.
- De actielijst bevat **alle actieve openstaande acties in het bestand**, ook
  buiten de agenda en overlegscope, per verantwoordelijke. De optionele
  persoonsfilter verandert uitsluitend de weergave. Het verslag bevat de
  volledige lijst, inclusief broncontext, eigenaar, status en deadline.
- Nieuwe bijdragen, acties en topics worden vet weergegeven. De markering
  wordt opgeslagen in de verslagsnapshot en blijft na JSON-heropening behouden.
  Definitieve verslagen veranderen niet door latere wijzigingen aan bronnen.
- Agenda, verslagscherm, PDF en Outlook-kopie respecteren dezelfde volgorde.
  Herhaalde directe topictitels zijn in de verslagpresentatie samengevoegd.

Het domein- en compatibiliteitsbesluit staat in
[ADR-019](decisions/ADR-019-continuous-meeting-journal.md).

## Gewijzigde bestanden

| Onderdeel | Bestanden |
| --- | --- |
| Queries | `src/application/queries/meeting-query.ts`, `meeting-journal-query.ts`, `project-journal-query.ts` |
| Use cases | `src/application/services/meeting-management-service.ts`, `project-journal-service.ts` |
| Overleginterface | `src/features/meetings/meeting-detail-page.tsx`, `meeting-processing-workspace.tsx`, `meeting-journal-workspace.tsx`, `meeting-journal.css` |
| Gedeeld journaal | `src/features/journal/project-journal.tsx`, `journal-properties-panel.tsx` |
| Domein en adapters | `src/domain/entities/index.ts`, `src/infrastructure/json/schema/json-data-schema.ts`, `src/infrastructure/excel/schema/excel-schema.ts`, `src/infrastructure/files/meeting-document-service.ts` |
| Ontwerptokens | `src/design-system/tokens/tokens.css` |
| Tests | `src/tests/meeting-journal-flow.test.ts`, `meeting-workspace.test.tsx`, `project-journal-service.test.ts`; `e2e/meeting-journal-layout.spec.ts`, `phase8-meetings.spec.ts`, `phase9-master-release.spec.ts` |
| Documentatie | `README.md`, `docs/domain-model.md`, `docs/json-contract.md`, `docs/testing.md`, `docs/visual-design.md`, ADR-019 en dit verslag |

## Verificatie

Uitgevoerde commando's:

```text
npm.cmd run format
npm.cmd run verify
npm.cmd run test:e2e
npm.cmd run test:e2e -- e2e/meeting-journal-layout.spec.ts e2e/phase8-meetings.spec.ts e2e/phase9-master-release.spec.ts
npm.cmd run audit:release
git diff --check
```

De volledige verificatie omvat formattering, lint, TypeScript, 209 tests in
40 testbestanden en de productiebuild. De volledige Playwrightset bevat
20 hoofdflowtests. Gerichte overlegtests controleren drag-and-drop over
hoofdstukken, clustertopics, nieuw-markering, uitklapbare puntenlijst,
onafhankelijke open acties en JSON-heropening.

De interface is met synthetische gegevens gecontroleerd op 1440, 768, 390 en
320 px. Hersteld zijn overlap bij verplaatsknoppen, brede verslagknoppen,
een overlopende verslagbadge en een zijpaneel dat de verslagactie bedekte.
Schermbeelden en PDF's staan lokaal in de genegeerde map `test-results/`.
Agenda- en verslag-PDF zijn daarnaast gerenderd en visueel gecontroleerd op
tekstafbreking, paginaovergangen en vetdruk.

De in-app Browser kon niet starten door ontbrekende sandboxmetadata. De
visuele controle gebruikte daarom de bestaande Playwrightconfiguratie.

## Beperkingen en regressiestatus

- De build meldt de bestaande waarschuwing voor een grote hoofdchunk
  (ongeveer 741 kB ongecomprimeerd). De PDF-code blijft apart geladen.
- De PDF gebruikt de bestaande Helvetica-lettertypen; niet-ondersteunde
  tekens worden vervangen door `?` zodat export niet vastloopt.
- Historisch losse agendapunten blijven leesbaar en kunnen opnieuw gekoppeld
  worden. Zij krijgen geen verzonnen bronjournaal.
- De release-audit vond geen netwerk-, gegevensbestand- of secretbevindingen.
  JSON is het operationele formaat; Excel blijft een geïsoleerde synthetische
  regressieadapter. De productie blijft een statische frontend.

Aanbevolen volgende taak: een acceptatieronde met een representatieve lange
agenda en de volledige actielijst, om informatiedichtheid en PDF-paginering
verder te beoordelen in het dagelijkse gebruik.

## Overleg achteraf en snel invoegen

Via **Nieuw overleg** open je het volledige formulier. **Ad hoc** vraagt alleen een titel en laat de overlegdatum aanpassen. Voor een voorbije vergadering voeg je de besproken punten toe en kies je Verslag. Een later opgemaakt verslag vermeldt beide datums op het scherm, in de PDF en in de Outlook-kopie. Acties komen uit de gekozen onderwerpen en de gekoppelde opvolging. De actiestand bij opmaak is geen reconstructie van de toestand op de overlegdatum. De opgeslagen versies en het JSON-formaat blijven ongewijzigd.

**Snel invoegen** zoekt op meerdere woorden en codes binnen het bereik van het overleg. Klik op een resultaat of druk bij één beschikbare treffer op Enter. Al toegevoegde bronnen herken je aan het vinkje. Een eigen titel kan ook dienen voor een nieuw topic bij een project of in P-000. Bij een lege agenda is er geen positiekeuze. Daarna zijn bovenaan, onderaan en tussen twee zichtbare punten beschikbaar.

De proef voor een eerder overleg in `e2e/meeting-cycle.spec.ts` controleert het invoegen, de volgorde, de datumvermelding, definitief maken en PDF downloaden op telefoonbreedte.
