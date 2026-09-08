# ADR-019 — Vrije agenda en doorlopend overlegjournaal

## Status

Aanvaard, 8 september 2026.

## Beslissing

- `AgendaItem.order` bepaalt de volgorde, onafhankelijk van hoofdstuk, cluster
  en project. Opeenvolgende punten worden per niveau samengevoegd: één
  hoofdstukkop boven opeenvolgende clusters, één clusterkop boven opeenvolgende
  projecten. De uitklapbare hiërarchie gebruikt de portfolio-opmaak. Een
  terugkerende groep na een ander hoofdstuk blijft op haar nieuwe positie.
- Slepen en de omhoog/omlaagknoppen veranderen dezelfde agenda-items. Slepen
  verplaatst naar de positie van het doelpunt. Definitieve agenda's zijn gesloten.
- Verwerken toont alle geselecteerde project- en clustertopics in één doorlopend journaal,
  inclusief hun historiek. Een geselecteerd project toont zijn topics; expliciet
  geagendeerde topics behouden hun eigen plaats en verschijnen niet dubbel.
- Composer, Markdownbediening, rijbewerking en eigenschappen worden gedeeld met
  het projectjournaal. Nieuwe bijdragen behouden hun bronobject en krijgen de
  bestaande `meetingId`, `sourceMeetingId` of `MeetingLink`-relatie.
  Voor clustertopics gebruiken MeetingLink en DecisionRequest de bestaande
  clusterouder (`clusterId`) in plaats van een fictief project. Het gedeelde
  eigenschappenpaneel ondersteunt beide topicsoorten; projectgebonden promotie
  en planning van een volgende vergadering blijven bij het projectjournaal.
- Verwerken heeft een compacte kop, één titel per topic en een standaard
  gesloten uitklaplijst met de te bespreken punten.
- Alle actieve openstaande acties uit het volledige gegevensbestand staan
  onderaan, standaard gegroepeerd per verantwoordelijke. Een persoonsfilter is
  uitsluitend weergavestate; het verslag neemt alle openstaande acties op.
- Een tijdens verwerking aangemaakt topic krijgt een `MeetingTopicCreation`
  Evidence-relatie: `objectType=Topic`, `objectId=topic.id`, `description=meeting.id`.
  Dit is een aanmaakregistratie, geen kopie van het topic.
- `ReportItem.isNewInMeeting?: boolean` legt de nieuw-markering vast in de
  snapshot. Ontbrekend betekent niet gemarkeerd; bestaande verslagen worden
  niet achteraf geïnterpreteerd. Nieuwe bijdragen en topics worden vet weergegeven
  op scherm, in de Outlook-kopie en in PDF.
- Verslaginhoud en volgorde komen uitsluitend uit de opgeslagen ReportItems.
  De presentatie groepeert een oud verslag niet opnieuw met actuele brongegevens.

## Compatibiliteit

De JSON-envelope blijft 1.2.0. De optionele snapshotmarkering is een compatibele
recorduitbreiding binnen het extensiebehoud van ADR-018; bestaande bestanden
hebben geen migratie nodig. Zod valideert de markering wanneer aanwezig.
De geïsoleerde Exceladapter krijgt alleen een optionele regressiekolom, zodat
synthetische tests dezelfde snapshotsemantiek blijven behouden.

De bestaande client-side PDF-export blijft behouden. Lange titels worden
afgebroken in een kop met passende hoogte, lange woorden blijven binnen de
tekstkolom, en nieuwe tekst gebruikt het vette PDF-lettertype.

## Afweging

Historiek is zichtbaar ter voorbereiding en context. “Nieuw” wordt bepaald door
een expliciete aanmaakrelatie met dit overleg, niet door een toevallige datum
of een latere bewerking van een oud record. Oude rapporten behouden dus hun
oorspronkelijke betekenis.
