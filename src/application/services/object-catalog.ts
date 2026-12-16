import type { DecisionRequestPayload } from "../queries/project-journal-query"
import type { CustomFieldTarget } from "../../domain"
import type { DomainCollections } from "./domain-state"

// Each entry describes one user-facing object. Several entries can use the
// same collection. The third column describes how a value is obtained.
type Source =
  "Invullen" | "Automatisch" | "Uit context" | "Vooringevuld" | "Kiezen"
type Key<C extends keyof DomainCollections> =
  | (keyof DomainCollections[C][number] & string)
  | (C extends "evidence" ? keyof DecisionRequestPayload : never)
type ObjectDefinition<C extends keyof DomainCollections> = {
  label: string
  section: "Structuur" | "Journaal" | "Overleg" | "Team" | "Planning"
  hint: string
  core: readonly (readonly [Key<C>, string, Source, string])[]
  extra: Partial<Record<Key<C>, string>>
  target?: CustomFieldTarget
}
function object<C extends keyof DomainCollections>(
  collection: C,
  definition: ObjectDefinition<C>,
) {
  return { collection, ...definition }
}
export const objectCatalog = {
  groups: object("chapters", {
    label: "Groepen",
    section: "Structuur",
    target: "groups",
    hint: "Geef de groep een naam. De plaats in de boom bepaalt het niveau.",
    core: [
      ["title", "Groepsnaam", "Invullen", "Herkenbare naam in alle weergaven."],
      [
        "code",
        "Groepscode",
        "Automatisch",
        "De eerstvolgende vrije code, bijvoorbeeld G-1.",
      ],
      [
        "parentGroupId",
        "Bovenliggende groep",
        "Uit context",
        "Leeg op het hoogste niveau. Maximaal zes groepsniveaus.",
      ],
      [
        "order",
        "Volgorde",
        "Automatisch",
        "Verslepen bepaalt de plaats binnen de groep.",
      ],
      ["status", "Status", "Vooringevuld", "Een nieuwe groep is actief."],
    ],
    extra: {},
  }),
  projects: object("projects", {
    label: "Projecten",
    section: "Structuur",
    target: "projects",
    hint: "In de structuur volstaat de projectnaam. Een project kan rechtstreeks op het hoogste niveau staan.",
    core: [
      [
        "title",
        "Projectnaam",
        "Invullen",
        "Verschijnt in Portfolio, het journaal en verslagen.",
      ],
      [
        "code",
        "Projectcode",
        "Automatisch",
        "Bij snelle invoer krijgt het project een vrije code. Je kunt die wijzigen.",
      ],
      [
        "chapterId",
        "Groep",
        "Uit context",
        "Volgt de gekozen plaats in de structuur.",
      ],
      [
        "status",
        "Status",
        "Vooringevuld",
        "Bepaalt onder meer of het project nog open is.",
      ],
    ],
    extra: {
      coordinatorActorId: "Coördinator",
      phase: "Fase",
      description: "Beschrijving",
      site: "Site",
      location: "Locatie",
      department: "Afdeling",
      startDate: "Startdatum",
      plannedEndDate: "Geplande einddatum",
      actualEndDate: "Werkelijke einddatum",
      progressPercent: "Voortgang",
      size: "Omvang",
      planningStatus: "Planningsstatus",
      documentsUrl: "Documenten",
      currentUpdateId: "Actuele stand",
    },
  }),
  topics: object("topics", {
    label: "Topics",
    section: "Journaal",
    target: "topics",
    hint: "Geef het onderwerp een titel. Losse bijdragen komen bij Algemeen (000).",
    core: [
      ["title", "Titel", "Invullen", "Benoemt het onderwerp in het journaal."],
      ["code", "Topiccode", "Automatisch", "Volgnummer binnen het dossier."],
      [
        "parentType",
        "Bron",
        "Uit context",
        "Het project of de groep waarbij het topic hoort.",
      ],
      ["status", "Status", "Vooringevuld", "Een nieuw topic start open."],
      ["order", "Volgorde", "Automatisch", "Volgt de positie in het journaal."],
    ],
    extra: {
      context: "Context",
      ownerActorId: "Eigenaar",
      priority: "Prioriteit",
      currentUpdateId: "Actuele stand",
    },
  }),
  updates: object("updates", {
    label: "Updates",
    section: "Journaal",
    hint: "De tekst staat eenmaal in het journaal. Je kunt een update aanduiden als actuele stand.",
    core: [
      ["text", "Tekst", "Invullen", "Wat is er veranderd?"],
      [
        "objectId",
        "Bron",
        "Uit context",
        "Het onderwerp of dossier waarin je schrijft.",
      ],
      ["type", "Type", "Vooringevuld", "Update is de standaardbijdrage."],
      [
        "authorActorId",
        "Auteur",
        "Uit context",
        "De actieve persoon of de gekozen auteur.",
      ],
      ["date", "Datum", "Vooringevuld", "Vandaag of de datum van het overleg."],
    ],
    extra: { meetingId: "Overleg" },
  }),
  decisions: object("updates", {
    label: "Beslissingen",
    section: "Journaal",
    hint: "Een beslissing is een journaalbijdrage van het type Beslissing.",
    core: [
      ["text", "Beslissing", "Invullen", "Leg vast wat beslist is."],
      [
        "objectId",
        "Bron",
        "Uit context",
        "Het bijbehorende onderwerp of dossier.",
      ],
      ["type", "Type", "Kiezen", "Selecteer Beslissing bij de bijdrage."],
      [
        "authorActorId",
        "Auteur",
        "Uit context",
        "De actieve of gekozen persoon.",
      ],
      ["date", "Datum", "Vooringevuld", "Vandaag of de datum van het overleg."],
    ],
    extra: { meetingId: "Overleg" },
  }),
  questions: object("evidence", {
    label: "Vragen",
    section: "Journaal",
    hint: "Een beslissingsvraag blijft open tot ze wordt verwerkt.",
    core: [
      ["title", "Vraag", "Invullen", "Wat moet beantwoord of beslist worden?"],
      [
        "objectId",
        "Bron",
        "Uit context",
        "Het project of topic waarin de vraag ontstaat.",
      ],
      ["authorActorId", "Vraagsteller", "Uit context", "De actieve persoon."],
      ["date", "Datum", "Automatisch", "Wanneer de vraag gesteld werd."],
      [
        "status",
        "Status",
        "Vooringevuld",
        "De vraag start als openstaande vraag.",
      ],
    ],
    extra: {
      requestedFromIds: "Gevraagd aan",
      dueDate: "Gewenste antwoorddatum",
    },
  }),
  actions: object("actions", {
    label: "Acties",
    section: "Journaal",
    target: "actions",
    hint: "Een actie heeft altijd een verantwoordelijke. Controleer de voorgestelde naam.",
    core: [
      ["title", "Actie", "Invullen", "Wat moet er gebeuren?"],
      [
        "ownerActorId",
        "Eigenaar",
        "Kiezen",
        "Eén actieve actor voor de opvolging in Mijn werk.",
      ],
      ["objectId", "Bron", "Uit context", "Project, groep, topic of overleg."],
      ["code", "Actiecode", "Automatisch", "Unieke verwijzing naar de actie."],
      [
        "status",
        "Status",
        "Vooringevuld",
        "Start open. Afronden vereist een afrondingsdatum.",
      ],
    ],
    extra: {
      deadline: "Deadline",
      followUpDate: "Opvolgdatum",
      priority: "Prioriteit",
      description: "Beschrijving",
      completedAt: "Afronddatum",
      sourceMeetingId: "Bronoverleg",
    },
  }),
  documents: object("evidence", {
    label: "Documenten en foto’s",
    section: "Journaal",
    hint: "Een document of foto hoort bij een bron. Een nieuwe versie behoudt de koppeling.",
    core: [
      [
        "title",
        "Titel",
        "Invullen",
        "Bij een foto kan de app een titel voorstellen.",
      ],
      [
        "objectId",
        "Bron",
        "Uit context",
        "Het dossier of de bijdrage waarbij de bijlage hoort.",
      ],
      ["type", "Type", "Vooringevuld", "Bijvoorbeeld document of foto."],
    ],
    extra: {
      urlOrReference: "Bestandsverwijzing",
      date: "Datum",
      authorActorId: "Auteur",
      description: "Beschrijving",
    },
  }),
  actors: object("actors", {
    label: "Actoren",
    section: "Team",
    target: "actors",
    hint: "Een naam volstaat voor een nieuwe actor. De persoonlijke naamkeuze blijft lokaal.",
    core: [
      [
        "displayName",
        "Naam",
        "Invullen",
        "Weergavenaam voor toewijzingen en historiek.",
      ],
      [
        "active",
        "Actief",
        "Vooringevuld",
        "Alleen actieve actoren zijn beschikbaar voor nieuwe toewijzingen.",
      ],
    ],
    extra: {
      type: "Type",
      organization: "Organisatie",
      role: "Rol",
      email: "E-mail",
    },
  }),
  meetings: object("meetings", {
    label: "Overleg",
    section: "Overleg",
    target: "meetings",
    hint: "Geef het overleg een titel en controleer datum, type en bereik.",
    core: [
      ["title", "Titel", "Invullen", "Naam op agenda en verslag."],
      [
        "date",
        "Datum",
        "Vooringevuld",
        "Vandaag of de volgende geplande datum.",
      ],
      ["type", "Overlegtype", "Vooringevuld", "Beschrijft het soort overleg."],
      [
        "scopeType",
        "Bereik",
        "Uit context",
        "Portfolio of een gekoppeld dossier. Controleer de selectie.",
      ],
      [
        "status",
        "Status",
        "Vooringevuld",
        "Een nieuw overleg start als concept.",
      ],
    ],
    extra: {
      number: "Nummer",
      chairActorId: "Voorzitter",
      reporterActorId: "Verslaggever",
      cadence: "Herhaling",
      nextMeetingDate: "Volgende datum",
      reportStyle: "Verslagopmaak",
    },
  }),
  participants: object("meetingParticipants", {
    label: "Deelnemers",
    section: "Overleg",
    hint: "Een deelnemer koppelt een bestaande actor aan één overleg.",
    core: [
      ["actorId", "Actor", "Kiezen", "Selecteer wie deelneemt."],
      ["meetingId", "Overleg", "Uit context", "De geopende vergadering."],
      [
        "attended",
        "Aanwezig",
        "Vooringevuld",
        "Aanwezigheid kan je tijdens het overleg aanpassen.",
      ],
    ],
    extra: { role: "Rol in dit overleg" },
  }),
  agenda: object("agendaItems", {
    label: "Agendapunten",
    section: "Overleg",
    hint: "Een agendapunt kan vrij staan of verwijzen naar een bestaand dossier of topic.",
    core: [
      [
        "title",
        "Titel",
        "Invullen",
        "Bij een koppeling kan de titel uit de bron komen.",
      ],
      [
        "meetingId",
        "Overleg",
        "Uit context",
        "Het overleg waarvoor de agenda wordt opgesteld.",
      ],
      ["order", "Volgorde", "Automatisch", "Volgt de plaats op de agenda."],
      [
        "discussionStatus",
        "Bespreekstatus",
        "Vooringevuld",
        "Geeft aan of het punt al behandeld is.",
      ],
    ],
    extra: {
      objectId: "Bron",
      purpose: "Doel",
      section: "Rubriek",
      minutes: "Duur",
      reason: "Aanleiding",
      recurring: "Terugkerend",
      notes: "Notities",
    },
  }),
  reports: object("reports", {
    label: "Verslagen",
    section: "Overleg",
    hint: "Het verslag wordt samengesteld uit het overleg en het journaal. Een definitieve versie bewaart de inhoud van dat moment.",
    core: [
      [
        "meetingId",
        "Overleg",
        "Uit context",
        "Bepaalt de vergadering en de inhoud.",
      ],
      [
        "authorActorId",
        "Auteur",
        "Uit context",
        "Een actieve auteur is nodig om het verslag te maken.",
      ],
      [
        "version",
        "Versie",
        "Automatisch",
        "Elke revisie krijgt een eigen versie.",
      ],
      [
        "status",
        "Status",
        "Automatisch",
        "Concept of definitief, volgens de verslagstap.",
      ],
    ],
    extra: {
      draftDate: "Conceptdatum",
      finalDate: "Definitieve datum",
      pdfReference: "PDF-verwijzing",
    },
  }),
  phases: object("projectPhases", {
    label: "Projectfasen",
    section: "Planning",
    hint: "Een planningsfase heeft een periode. Eén project kan meerdere fasen bevatten.",
    core: [
      ["name", "Naam", "Invullen", "Benoemt de fase in de planning."],
      [
        "projectId",
        "Project",
        "Uit context",
        "Het dossier waar de fase bij hoort.",
      ],
      ["startDate", "Startdatum", "Kiezen", "Begin van de periode."],
      ["endDate", "Einddatum", "Kiezen", "Einde van de periode."],
      ["status", "Status", "Vooringevuld", "Geeft de stand van de fase weer."],
      ["order", "Volgorde", "Automatisch", "Positie in de fasetabel."],
    ],
    extra: {
      progressPercent: "Voortgang",
      intensity: "Intensiteit",
      ownerActorId: "Eigenaar",
      dependsOnPhaseId: "Voorgaande fase",
    },
  }),
  planning: object("planning", {
    label: "Planningstaken",
    section: "Planning",
    hint: "Een taak kan bij een project of bij een specifiek topic horen.",
    core: [
      ["title", "Titel", "Invullen", "Naam in de planning."],
      [
        "projectId",
        "Project",
        "Uit context",
        "Het project waarin de taak wordt gepland.",
      ],
      [
        "kind",
        "Soort",
        "Uit context",
        "Bijvoorbeeld een topic of een vrije taak.",
      ],
      [
        "plannedEndDate",
        "Einddatum",
        "Kiezen",
        "Bepaalt wanneer de taak klaar moet zijn.",
      ],
      ["status", "Status", "Vooringevuld", "De actuele planningsstatus."],
    ],
    extra: {
      startDate: "Startdatum",
      actualEndDate: "Werkelijke einddatum",
      topicId: "Topic",
      progressPercent: "Voortgang",
    },
  }),
  milestones: object("milestones", {
    label: "Mijlpalen",
    section: "Planning",
    hint: "Een mijlpaal staat op één datum.",
    core: [
      ["name", "Naam", "Invullen", "Welk resultaat moet bereikt zijn?"],
      ["date", "Datum", "Kiezen", "Het tijdstip van de mijlpaal."],
      ["projectId", "Project", "Uit context", "Het bijbehorende dossier."],
      ["status", "Status", "Vooringevuld", "De stand van de mijlpaal."],
    ],
    extra: { phaseId: "Fase", ownerActorId: "Eigenaar" },
  }),
  resources: object("resources", {
    label: "Capaciteit",
    section: "Planning",
    hint: "Een capaciteitsprofiel beschrijft hoeveel tijd beschikbaar is voor projecten.",
    core: [
      ["name", "Naam", "Invullen", "Herkenbare naam in de teamplanning."],
      ["type", "Type", "Kiezen", "Bijvoorbeeld een persoon, rol of team."],
      [
        "weeklyCapacityHours",
        "Uren per week",
        "Invullen",
        "De normale werkweek.",
      ],
      [
        "capacityFte",
        "Aanstelling",
        "Invullen",
        "Totale capaciteit in voltijdse equivalenten.",
      ],
      [
        "projectAvailabilityFte",
        "Projectcapaciteit",
        "Invullen",
        "Het deel dat beschikbaar is voor projecten.",
      ],
    ],
    extra: {
      actorId: "Actor",
      role: "Rol",
      availabilityExceptions: "Afwijkende periodes",
    },
  }),
  assignments: object("resourceAssignments", {
    label: "Toewijzingen",
    section: "Planning",
    hint: "Een toewijzing reserveert capaciteit voor een project of fase.",
    core: [
      [
        "projectId",
        "Project",
        "Uit context",
        "Het dossier waarvoor tijd wordt gereserveerd.",
      ],
      [
        "resourceId",
        "Capaciteitsprofiel",
        "Kiezen",
        "Kies een capaciteit of rol. Het type volgt uit de selectie.",
      ],
      ["startDate", "Startdatum", "Kiezen", "Eerste dag van de inzet."],
      ["endDate", "Einddatum", "Kiezen", "Laatste dag van de inzet."],
      ["allocation", "Inzet", "Invullen", "Hoeveel capaciteit is nodig?"],
      [
        "allocationMode",
        "Eenheid",
        "Kiezen",
        "Bepaalt hoe de inzet wordt berekend.",
      ],
    ],
    extra: { phaseId: "Fase" },
  }),
}
export type ObjectKey = keyof typeof objectCatalog
export const objectKeys = Object.keys(objectCatalog) as ObjectKey[]

// Shortcuts reflect relationships in the app, not ownership or cascading deletion.
export const relatedObjects: Record<ObjectKey, readonly ObjectKey[]> = {
  groups: ["projects"],
  projects: ["groups", "topics", "actions", "phases"],
  topics: [
    "projects",
    "updates",
    "decisions",
    "questions",
    "actions",
    "documents",
  ],
  updates: ["topics", "meetings", "documents"],
  decisions: ["topics", "meetings", "reports"],
  questions: ["topics", "actors", "decisions"],
  actions: ["projects", "topics", "actors", "meetings"],
  documents: ["topics", "updates"],
  actors: ["actions", "participants", "resources"],
  meetings: ["participants", "agenda", "reports", "actions"],
  participants: ["meetings", "actors"],
  agenda: ["meetings", "projects", "topics", "actions"],
  reports: ["meetings", "agenda", "updates", "decisions"],
  phases: ["projects", "milestones", "assignments"],
  planning: ["projects", "topics"],
  milestones: ["projects", "phases"],
  resources: ["actors", "assignments"],
  assignments: ["projects", "phases", "resources"],
}
