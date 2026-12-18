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

## Overleg ronde 2 · kalender, selectie en opvolging

- Open **Nieuw** in het overzicht voor Overleg of Ad hoc. Vanuit Overleg toont de globale zoekfunctie eerst treffers in overlegmomenten. De lokale filters blijven beschikbaar. **Reeksen** groepeert gekoppelde momenten en toont het eerstvolgende geplande concept. Kies **Beheren** bij een datum voor de kalenderopties. Een ingeklapte fiche blijft dicht wanneer de selectie wijzigt.
- Een extra moment tussen twee bestaande vergaderingen begint met een lege agenda. Het nummer krijgt waar mogelijk een vrije letter achter het voorgaande reguliere nummer. Voor een historisch moment vóór een bewerkbaar eerste overleg kun je de datum afzonderlijk invoeren. Historische verslagen en bestaande nummers blijven intact. Er kan alleen tussen twee momenten worden ingevoegd als het volgende moment nog bewerkbaar is.
- Via **Projectboom en agendapunten** selecteer je zichtbare topics per groep, project of individueel. Een gedeeltelijke selectie krijgt een tussenstand. De knop **Onderaan toevoegen** legt de geselecteerde topics afzonderlijk vast. Een klik op een bron voegt direct één punt in. Wie het volledige project als bron toevoegt, ziet ook de toekomstige topics van dat project. Een vrij punt blijft een topic onder P-000 tot koppeling.
- De laatst beschikbare reguliere agenda dient als vertrekpunt. Ontbrekende punten zijn vooraf aangevinkt. Een eerdere agendering is herkenbaar aan de datum met een pijl. **Niet geagendeerd** toont eerdere bronnen die nu ontbreken. Afgesloten bronnen zijn opvraagbaar. Sorteren op topicdatum behoudt de positie van andere soorten punten. Handmatig ordenen blijft mogelijk.
- Bij **Overleg afronden** vult de standaardkeuze de eerstvolgende bewerkbare reguliere agenda aan zonder bestaande punten te vervangen. De extra vergadering blijft apart. Vaste en doorgeschoven punten volgen hun eigen regels. De actieselectie werkt ook door naar al geplande concepten in dezelfde reeks. De compacte historiek houdt rekening met de vorige bespreking van het topic. Bekijk alle bijdragen via **Volledige historiek**.
- De browserproef in `meeting-cycle.spec.ts` oefent de selectie op 860 pixels breed en het tussenvoegen van een vergadering. De test in `meeting-calendar.test.ts` controleert zowel de voorbereide agenda als de extra vergadering, de nummering en de uitwisseling via JSON.

## Overleg ronde 3 · verslaggeving

1. Open Overleg en registreer de aanwezigen. Gebruik Verontschuldigd voor afgemelde deelnemers. De overige deelnemers staan als afwezig in het verslag.
2. Open Vorige verslagen. Behandel per versie de algemene opmerkingen en opmerkingen bij afzonderlijke punten. Bron corrigeren vertrekt van de actuele tekst en werkt die bij in het hele project. Het vorige verslag blijft leesbaar zoals het was. Een uitgestelde beoordeling komt terug. Een goedkeuring geldt na het definitief maken van dit verslag. Een nieuwe revisie vraagt opnieuw een beoordeling.
3. In het agendajournaal volgen de punten de vrije agendavolgorde. De topiccode blijft herkenbaar. Gebruik de knop bij een bijdrage om historiek toe te voegen of tekst weg te laten. Gebruik In verslag om de volledige selectie, inclusief acties, te controleren. Een onbehandeld punt blijft zichtbaar als Niet besproken.
4. Afvinken werkt de actie meteen bij. Open acties van de agenda en de gekoppelde opvolging staan per verantwoordelijke onderaan. Recente afrondingen en gekende annuleringen komen eenmaal mee. Een afzonderlijke vermelding toont wat via Afvinken in dit overleg is afgewerkt. De actiestand bij latere opmaak is de gekende stand bij opmaak.

Controleer het concept voor je het definitief maakt. Het scherm, de Outlook-kopie en de pdf gebruiken dezelfde opgeslagen hoofdstukken.
