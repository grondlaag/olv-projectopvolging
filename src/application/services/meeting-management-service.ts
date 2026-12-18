import {
  checkedHere,
  previousMinutes,
  minutesActions,
} from "../queries/meeting-query"
import { localDateSchema } from "../../validation"
import { carriedAgenda, seriesHasNumber } from "../queries/meeting-series"
import { isActionOpen } from "../queries/action-query"
import {
  isAgendaObjectInMeetingScope,
  validateAgendaObjectScope,
  validateMeetingScope,
  type AgendaDiscussionStatus,
  type AgendaItem,
  type AgendaObjectType,
  type AuditFields,
  type DateTime,
  type LocalDate,
  type Meeting,
  type MeetingParticipant,
  type MeetingScopeReferences,
  type MeetingScopeType,
  type MeetingStatus,
  type Report,
  type ReportItem,
  type Update,
  type UUID,
} from "../../domain"
import { todayAsLocalDate, formatLocalDate } from "../../utils"
import {
  normalizeDomainState,
  type NormalizedDomainState,
} from "./domain-state"
import { cloneDomainCollections } from "./semantic-comparison"
import {
  buildMeetingJournal,
  isNewMeetingEntry,
} from "../queries/meeting-journal-query"
import type { JournalEntryView } from "../queries/project-journal-query"

export function assignableMeetingActor(
  state: NormalizedDomainState,
  id?: UUID,
) {
  const actor = id && state.indices.actorById.get(id)
  return actor?.active && actor.audit.active ? actor.id : undefined
}

export interface MeetingParticipantInput {
  actorId: UUID
  role?: string
  attended: boolean
}

export interface MeetingInput {
  sourceMeetingId?: UUID
  type: string
  scopeType: MeetingScopeType
  scopeId?: UUID
  number?: string
  title: string
  date: LocalDate
  chairActorId?: UUID
  reporterActorId?: UUID
  status: MeetingStatus
  cadence?: Meeting["cadence"]
  nextMeetingDate?: LocalDate
  participants: readonly MeetingParticipantInput[]
}

export interface AgendaItemInput {
  section?: string
  purpose?: string
  minutes?: number
  recurring?: boolean
  title: string
  reason?: string
  notes?: string
  discussionStatus: AgendaDiscussionStatus
  objectType: Extract<AgendaObjectType, "Project" | "Topic" | "Action">
  objectId: UUID
}

export interface MeetingMutationOptions {
  now?: Date
  createUuid?: () => UUID
}

export interface MeetingMutationResult<T> {
  state: NormalizedDomainState
  record: T
}

export interface MeetingManagementIssue {
  field: string
  message: string
}

export class MeetingManagementError extends Error {
  constructor(readonly issues: readonly MeetingManagementIssue[]) {
    super(issues[0]?.message ?? "De overleginvoer is ongeldig.")
    this.name = "MeetingManagementError"
  }
}

function defaultUuid(): UUID {
  return crypto.randomUUID() as UUID
}

function optionalText(value?: string): string | undefined {
  const normalized = value?.trim()
  return normalized ? normalized : undefined
}

function auditFields(now: Date, actorId?: UUID): AuditFields {
  const timestamp = now.toISOString() as DateTime
  return {
    createdAt: timestamp,
    ...(actorId ? { createdByActorId: actorId } : {}),
    updatedAt: timestamp,
    ...(actorId ? { updatedByActorId: actorId } : {}),
    active: true,
  }
}

function updateAudit(
  audit: AuditFields,
  now: Date,
  actorId?: UUID,
): AuditFields {
  return {
    ...audit,
    updatedAt: now.toISOString() as DateTime,
    ...(actorId ? { updatedByActorId: actorId } : {}),
  }
}

function reportAuthorId(state: NormalizedDomainState, meeting: Meeting): UUID {
  const participantIds = (
    state.indices.meetingParticipantsByMeeting.get(meeting.id) ?? []
  ).map((participant) => participant.actorId)
  const candidates = [
    meeting.reporterActorId,
    meeting.chairActorId,
    ...participantIds,
    state.records.config[0]?.currentActorId,
  ]
  for (const actorId of candidates) {
    const actor = actorId ? state.indices.actorById.get(actorId) : undefined
    if (actor?.active && actor.audit.active) return actor.id
  }
  throw new MeetingManagementError([
    {
      field: "reporterActorId",
      message:
        "Voeg een actieve verslaggever, voorzitter of deelnemer aan het overleg toe.",
    },
  ])
}

function scopeReferences(state: NormalizedDomainState): MeetingScopeReferences {
  return {
    chapterIds: new Set(state.records.chapters.map((item) => item.id)),
    clustersById: state.indices.clusterById,
    projectsById: state.indices.projectById,
    topicsById: state.indices.topicById,
    actionsById: state.indices.actionById,
  }
}

function validateMeetingInput(
  state: NormalizedDomainState,
  input: MeetingInput,
  meetingId?: UUID,
): void {
  const issues: MeetingManagementIssue[] = []
  if (!input.type.trim()) {
    issues.push({ field: "type", message: "Overlegtype is verplicht." })
  }
  if (!input.title.trim()) {
    issues.push({ field: "title", message: "Titel is verplicht." })
  }
  issues.push(
    ...validateMeetingScope(input, scopeReferences(state)).map((issue) => ({
      field: issue.field,
      message: issue.message,
    })),
  )

  if (!localDateSchema.safeParse(input.date).success)
    issues.push({ field: "date", message: "Kies een geldige overlegdatum." })
  if (
    input.nextMeetingDate &&
    (!localDateSchema.safeParse(input.nextMeetingDate).success ||
      input.nextMeetingDate <= input.date)
  )
    issues.push({
      field: "nextMeetingDate",
      message: "Kies een vervolgdatum na dit overleg.",
    })
  if (meetingId) {
    const child = state.records.meetings.find(
      (m) => m.audit.active && m.sourceMeetingId === meetingId,
    )
    if (child) {
      if (child.date <= input.date)
        issues.push({
          field: "date",
          message: "Kies een datum vóór het bestaande vervolgoverleg.",
        })
      if (
        input.scopeType !== child.scopeType ||
        input.scopeId !== child.scopeId
      )
        issues.push({
          field: "scopeId",
          message: "Behoud de scope van het bestaande vervolgoverleg.",
        })
    }
  }

  if (input.sourceMeetingId) {
    const source = state.indices.meetingById.get(input.sourceMeetingId)
    if (!source?.audit.active) {
      issues.push({
        field: "sourceMeetingId",
        message: "Het oorspronkelijke overleg bestaat niet meer.",
      })
    } else if (source.id === meetingId) {
      issues.push({
        field: "sourceMeetingId",
        message: "Een overleg kan niet zijn eigen vervolg zijn.",
      })
    } else if (
      source.scopeType !== input.scopeType ||
      source.scopeId !== input.scopeId
    ) {
      issues.push({
        field: "scopeId",
        message:
          "Een vervolgoverleg behoudt dezelfde scope als het bronoverleg.",
      })
    }
    if (
      source &&
      state.records.meetings.some(
        (m) =>
          m.audit.active &&
          m.id !== meetingId &&
          m.sourceMeetingId === source.id,
      )
    )
      issues.push({
        field: "date",
        message: "Dit overleg heeft al een vervolg.",
      })
    if (source && input.date <= source.date)
      issues.push({
        field: "date",
        message: "Kies een datum na het vorige overleg.",
      })
  }
  const relatedId = meetingId ?? input.sourceMeetingId
  if (
    relatedId &&
    input.number?.trim() &&
    seriesHasNumber(state, relatedId, input.number, meetingId)
  ) {
    issues.push({
      field: "number",
      message: "Dit nummer is al gebruikt in deze reeks.",
    })
  }

  const actorIds = new Set<UUID>()
  for (const participant of input.participants) {
    const actor = state.indices.actorById.get(participant.actorId)
    if (!actor?.active || !actor.audit.active) {
      issues.push({
        field: "participants",
        message: "Iedere deelnemer moet een actieve actor zijn.",
      })
    }
    if (actorIds.has(participant.actorId)) {
      issues.push({
        field: "participants",
        message: "Een actor kan maar één keer deelnemen aan hetzelfde overleg.",
      })
    }
    actorIds.add(participant.actorId)
  }
  for (const [field, actorId] of [
    ["chairActorId", input.chairActorId],
    ["reporterActorId", input.reporterActorId],
  ] as const) {
    if (!actorId) continue
    const actor = state.indices.actorById.get(actorId)
    if (!actor?.active || !actor.audit.active) {
      issues.push({
        field,
        message: "Kies een actieve actor.",
      })
    }
  }
  if (issues.length) throw new MeetingManagementError(issues)
}

function ensureConceptMeeting(
  state: NormalizedDomainState,
  meetingId: UUID,
): Meeting {
  const meeting = state.indices.meetingById.get(meetingId)
  if (!meeting?.audit.active) {
    throw new MeetingManagementError([
      { field: "meetingId", message: "Overleg niet gevonden." },
    ])
  }
  if (meeting.status !== "Concept") {
    throw new MeetingManagementError([
      {
        field: "status",
        message:
          "Dit overleg is definitief. Maak een verslagrevisie; wijzig de historische inhoud niet.",
      },
    ])
  }
  return meeting
}

function normalizedMeetingInput(input: MeetingInput) {
  const number = optionalText(input.number)
  return {
    ...(input.sourceMeetingId
      ? { sourceMeetingId: input.sourceMeetingId }
      : {}),
    ...(input.cadence ? { cadence: input.cadence } : {}),
    type: input.type.trim(),
    scopeType: input.scopeType,
    ...(input.scopeId ? { scopeId: input.scopeId } : {}),
    ...(number ? { number } : {}),
    title: input.title.trim(),
    date: input.date,
    ...(input.chairActorId ? { chairActorId: input.chairActorId } : {}),
    ...(input.reporterActorId
      ? { reporterActorId: input.reporterActorId }
      : {}),
    status: input.status,
    ...(input.nextMeetingDate
      ? { nextMeetingDate: input.nextMeetingDate }
      : {}),
  }
}

function replaceParticipants(
  records: ReturnType<typeof cloneDomainCollections>,
  meetingId: UUID,
  participants: readonly MeetingParticipantInput[],
  now: Date,
  actorId: UUID | undefined,
  createUuid: () => UUID,
): void {
  const existing = new Map(
    records.meetingParticipants
      .filter((item) => item.meetingId === meetingId)
      .map((item) => [item.actorId, item]),
  )
  records.meetingParticipants = records.meetingParticipants.filter(
    (item) => item.meetingId !== meetingId,
  )
  for (const input of participants) {
    const previous = existing.get(input.actorId)
    const role = optionalText(input.role)
    const prior = previous && { ...previous }
    if (prior) delete prior.role
    if (prior && input.attended) delete prior.excused
    records.meetingParticipants.push({
      ...prior,
      id: previous?.id ?? createUuid(),
      meetingId,
      actorId: input.actorId,
      ...(role ? { role } : {}),
      attended: input.attended,
      audit: previous
        ? updateAudit(previous.audit, now, actorId)
        : auditFields(now, actorId),
    })
  }
}

function objectTitle(
  state: NormalizedDomainState,
  objectType: AgendaObjectType | undefined,
  objectId: UUID | undefined,
): string | undefined {
  if (!objectType || !objectId) return undefined
  if (objectType === "Project") {
    const item = state.indices.projectById.get(objectId)
    return item ? `${item.code} · ${item.title}` : undefined
  }
  if (objectType === "Cluster") {
    const item = state.indices.clusterById.get(objectId)
    return item ? `${item.code} · ${item.title}` : undefined
  }
  if (objectType === "Topic") {
    const item = state.indices.topicById.get(objectId)
    return item ? `${item.code} · ${item.title}` : undefined
  }
  const item = state.indices.actionById.get(objectId)
  return item ? `${item.code} · ${item.title}` : undefined
}

function reportSnapshots(
  state: NormalizedDomainState,
  meeting: Meeting,
  reportId: UUID,
  now: Date,
  actorId: UUID,
  createUuid: () => UUID,
): ReportItem[] {
  const snapshots: ReportItem[] = []
  let order = 0
  const add = (
    section: string,
    contentType: string,
    titleSnapshot: string,
    textSnapshot: string,
    source?: Pick<AgendaItem, "objectType" | "objectId">,
  ) => {
    order += 1
    snapshots.push({
      id: createUuid(),
      reportId,
      order,
      section,
      contentType,
      ...(source?.objectType ? { objectType: source.objectType } : {}),
      ...(source?.objectId ? { objectId: source.objectId } : {}),
      titleSnapshot,
      textSnapshot,
      audit: auditFields(now, actorId),
    })
  }

  function chapter(title: string, empty = "") {
    add("Rubriek", "Rubriek", title, empty)
  }
  chapter("1. Aanwezigheden")
  const participants = [
    ...(state.indices.meetingParticipantsByMeeting.get(meeting.id) ?? []),
  ].sort((left, right) => {
    const leftName =
      state.indices.actorById.get(left.actorId)?.displayName ?? ""
    const rightName =
      state.indices.actorById.get(right.actorId)?.displayName ?? ""
    return leftName.localeCompare(rightName, "nl")
  })
  add(
    "Deelnemers",
    "Deelnemers",
    "Deelnemers",
    participants.length
      ? participants
          .map((participant) => {
            const actor = state.indices.actorById.get(participant.actorId)
            return `${actor?.displayName ?? "Onbekende actor"}${participant.role ? ` — ${participant.role}` : ""} — ${participant.attended ? "aanwezig" : participant.excused ? "verontschuldigd" : "afwezig"}`
          })
          .join("\n")
      : "Geen deelnemers geregistreerd.",
  )

  const previous = previousMinutes(state, meeting)
  chapter(
    "2. Vorige verslagen",
    previous.length ? "" : "Geen eerdere verslagen te behandelen.",
  )
  for (const entry of previous) {
    const review = meeting.reviews?.find((x) => x.reportId === entry.report.id)
    const title = [
      entry.meeting.number,
      entry.meeting.title,
      formatLocalDate(entry.meeting.date),
      "versie " + entry.report.version,
    ]
      .filter(Boolean)
      .join(" · ")
    const comments = (review?.comments ?? []).map((note) => {
      const point = entry.items.find((i) => i.id === note.itemId)
      if (!point) return "Algemeen — " + note.text
      const context =
        point.entryId && point.section !== "Acties"
          ? entry.items
              .slice(0, entry.items.indexOf(point))
              .reverse()
              .find(
                (x) =>
                  x.contentType === "Agendapunt" || x.contentType === "Topic",
              )
          : undefined
      return (
        [context?.titleSnapshot, point.titleSnapshot]
          .filter(Boolean)
          .join(" · ") +
        " — " +
        note.text
      )
    })
    add(
      "Goedkeuring",
      "Goedkeuring",
      title,
      [review?.decision ?? "Nog niet behandeld", ...comments].join("\n"),
    )
  }
  chapter("3. Agendajournaal")
  const journal = buildMeetingJournal(state, meeting.id)
  const groups = minutesActions(state, meeting)
  const excluded = new Set([
    ...(meeting.omittedEntries ?? []),
    ...(meeting.ignoreActions ?? []),
  ])
  const included = new Set(meeting.includedEntries)
  const followUpIds = new Set(
    groups.flatMap((group) => group.actions.map(({ action }) => action.id)),
  )
  const emitted = new Set<UUID>()
  const listedActions = groups
    .flatMap((g) => g.actions.map((x) => x.action))
    .filter((a) => !excluded.has(a.id))
  const newActions = new Map<UUID, string[]>()
  for (const action of listedActions) {
    if (action.sourceMeetingId !== meeting.id) continue
    const refs = newActions.get(action.objectId) ?? []
    refs.push(action.code)
    newActions.set(action.objectId, refs)
  }
  const newTopics = new Set(
    state.records.evidence
      .filter(
        (item) =>
          item.audit.active &&
          item.type === "MeetingTopicCreation" &&
          item.description === meeting.id,
      )
      .map((item) => item.objectId),
  )
  const addEntry = (
    entry: JournalEntryView,
    source: Pick<AgendaItem, "objectType" | "objectId">,
  ) => {
    if (
      followUpIds.has(entry.id) ||
      excluded.has(entry.id) ||
      emitted.has(entry.id) ||
      (!included.has(entry.id) && !isNewMeetingEntry(entry, meeting.id))
    )
      return
    emitted.add(entry.id)
    const label = {
      update: "Update",
      action: "Actie",
      decision: "Beslissing",
      decision_request: "Beslissing nodig",
    }[entry.type]
    add(
      entry.type === "decision" ? "Beslissingen" : "Journaal",
      label,
      `${label} · ${isNewMeetingEntry(entry, meeting.id) ? meeting.date : entry.date}`,
      entry.content +
        (entry.owner ? `\nVerantwoordelijke: ${entry.owner.displayName}` : "") +
        (entry.dueDate ? `\nDeadline: ${entry.dueDate}` : ""),
      source,
    )
    snapshots.at(-1)!.entryId = entry.id
    snapshots.at(-1)!.isNewInMeeting = isNewMeetingEntry(entry, meeting.id)
  }
  let previousContext: (typeof journal.blocks)[number]["context"] | undefined
  for (const block of journal.blocks) {
    const { item, context } = block
    const chapterChanged =
      !previousContext || previousContext.chapter?.id !== context.chapter?.id
    const clusterChanged =
      chapterChanged || previousContext?.cluster?.id !== context.cluster?.id
    if (chapterChanged)
      add(
        "Agenda",
        "Hoofdstuk",
        context.chapter?.title ?? "Zonder hoofdstuk",
        "",
      )
    if (clusterChanged)
      add("Agenda", "Cluster", context.cluster?.title ?? "Zonder cluster", "")
    if (
      context.project &&
      (clusterChanged || previousContext?.project?.id !== context.project.id)
    )
      add(
        "Agenda",
        "Project",
        context.project.code + " · " + context.project.title,
        "",
      )
    previousContext = context
    const contributions = [
      ...block.projectEntries,
      ...block.topics.flatMap((t) => t.entries),
    ]
    const status =
      block.automatic ??
      (item.discussionStatus !== "Te bespreken"
        ? item.discussionStatus
        : contributions.some((e) => isNewMeetingEntry(e, meeting.id))
          ? "Besproken · afhandeling open"
          : "Niet besproken")
    add(
      "Agenda",
      "Agendapunt",
      `3.${item.order}  ${item.section ? item.section + " · " : ""}${context.topic && !item.title.startsWith(context.topic.code + " · ") ? context.topic.code + " · " : ""}${item.title}`,
      [
        item.purpose ?? "",
        item.objectId && newActions.has(item.objectId)
          ? "Nieuwe actie · " + newActions.get(item.objectId)!.join(", ")
          : "",
        item.reason ? `Aanleiding: ${item.reason}` : "",
        `Afhandeling: ${status}`,
      ]
        .filter(Boolean)
        .join("\n"),
      item,
    )
    snapshots.at(-1)!.isNewInMeeting = Boolean(
      context.topic && newTopics.has(context.topic.id),
    )
    for (const entry of block.projectEntries) addEntry(entry, item)
    for (const topic of block.topics) {
      if (
        item.objectType === "Project" &&
        !newTopics.has(topic.topic.id) &&
        !newActions.has(topic.topic.id) &&
        !topic.entries.some(
          (entry) =>
            !followUpIds.has(entry.id) &&
            !excluded.has(entry.id) &&
            (included.has(entry.id) || isNewMeetingEntry(entry, meeting.id)),
        )
      )
        continue
      const source = { objectType: "Topic" as const, objectId: topic.topic.id }
      add(
        "Journaal",
        "Topic",
        `${topic.topic.code} · ${topic.topic.title}`,
        item.objectType === "Project" && newActions.has(topic.topic.id)
          ? "Nieuwe actie · " + newActions.get(topic.topic.id)!.join(", ")
          : "",
        source,
      )
      snapshots.at(-1)!.isNewInMeeting = newTopics.has(topic.topic.id)
      for (const entry of topic.entries) addEntry(entry, source)
    }
  }
  const notes = new Map<UUID, Update[]>()
  // Older meeting contributions may predate agenda links; keep them in the report.
  for (const update of state.indices.updatesByMeeting.get(meeting.id) ?? []) {
    if (
      !update.audit.active ||
      excluded.has(update.id) ||
      emitted.has(update.id)
    )
      continue
    if (
      update.objectType === "Action" &&
      followUpIds.has(update.objectId) &&
      !excluded.has(update.objectId)
    ) {
      const list = notes.get(update.objectId) ?? []
      list.push(update)
      notes.set(update.objectId, list)
      continue
    }
    add(
      update.type === "Beslissing" ? "Beslissingen" : "Updates",
      update.type,
      objectTitle(
        state,
        update.objectType as AgendaObjectType,
        update.objectId,
      ) ?? meeting.title,
      update.text,
    )
    snapshots.at(-1)!.entryId = update.id
    snapshots.at(-1)!.isNewInMeeting = true
  }
  const done = listedActions.filter((a) => a.status === "Afgerond").length
  const cancelled = listedActions.filter(
    (a) => a.status === "Geannuleerd",
  ).length
  chapter(
    "4. Actieoverzicht",
    listedActions.length
      ? [
          String(listedActions.length - done - cancelled) + " open",
          done + " afgerond",
          cancelled ? cancelled + " geannuleerd" : "",
          listedActions.filter((a) => a.sourceMeetingId === meeting.id).length +
            " nieuw",
        ]
          .filter(Boolean)
          .join(" · ")
      : "Geen acties voor dit overleg.",
  )
  for (const group of groups) {
    for (const { action, contextLabel } of group.actions) {
      if (excluded.has(action.id)) continue
      const scheduled = journal.actionAgenda.get(action.id)
      add(
        "Acties",
        group.owner?.displayName ?? "Onbekende actor",
        `${action.code} · ${action.title}`,
        [
          contextLabel,
          scheduled?.reason && "Aanleiding: " + scheduled.reason,
          scheduled && "Bespreekstatus: " + scheduled.discussionStatus,
          `Verantwoordelijke: ${group.owner?.displayName ?? "Onbekende actor"}`,
          `Deadline: ${action.deadline ?? "niet bepaald"}`,
          `Status: ${action.status}`,
          checkedHere(state, meeting, action) &&
            "Afgevinkt tijdens dit overleg",
          action.completedAt &&
            "Afgerond op " + formatLocalDate(action.completedAt),
          action.description,
        ]
          .filter(Boolean)
          .join("\n"),
        { objectType: "Action", objectId: action.id },
      )
      snapshots.at(-1)!.entryId = action.id
      snapshots.at(-1)!.isNewInMeeting = action.sourceMeetingId === meeting.id
      for (const note of notes.get(action.id) ?? []) {
        add(
          "Acties",
          group.owner?.displayName ?? "Onbekende actor",
          note.type + " · " + action.code,
          note.text,
          { objectType: "Action", objectId: action.id },
        )
        snapshots.at(-1)!.entryId = note.id
        snapshots.at(-1)!.isNewInMeeting = true
      }
    }
  }
  return snapshots
}

export class MeetingManagementService {
  addCreatedMeetingTopic(
    state: NormalizedDomainState,
    meetingId: UUID,
    topicId: UUID,
  ): MeetingMutationResult<AgendaItem> {
    const topic = state.indices.topicById.get(topicId)
    if (!topic?.audit.active)
      throw new MeetingManagementError([
        { field: "topicId", message: "Topic niet gevonden." },
      ])
    const result = this.saveAgendaItem(state, meetingId, {
      title: `${topic.code} · ${topic.title}`,
      discussionStatus: "Te bespreken",
      objectType: "Topic",
      objectId: topic.id,
    })
    const records = cloneDomainCollections(result.state.records)
    records.evidence.push({
      id: defaultUuid(),
      objectType: "Topic",
      objectId: topic.id,
      type: "MeetingTopicCreation",
      title: "Nieuw topic tijdens overleg",
      description: meetingId,
      audit: auditFields(new Date(), state.records.config[0]?.currentActorId),
    })
    return { state: normalizeDomainState(records), record: result.record }
  }
  reorderAgendaItem(
    state: NormalizedDomainState,
    agendaItemId: UUID,
    targetId: UUID,
    options: MeetingMutationOptions = {},
  ): MeetingMutationResult<AgendaItem> {
    const item = state.indices.agendaItemById.get(agendaItemId)
    const target = state.indices.agendaItemById.get(targetId)
    if (!item || !target || item.meetingId !== target.meetingId)
      throw new MeetingManagementError([
        {
          field: "agendaItemId",
          message: "Kies twee punten uit hetzelfde overleg.",
        },
      ])
    ensureConceptMeeting(state, item.meetingId)
    const ordered = [
      ...(state.indices.agendaItemsByMeeting.get(item.meetingId) ?? []),
    ].sort((a, b) => a.order - b.order)
    const from = ordered.findIndex((candidate) => candidate.id === item.id)
    const to = ordered.findIndex((candidate) => candidate.id === target.id)
    ordered.splice(from, 1)
    ordered.splice(to, 0, item)
    const positions = new Map(
      ordered.map((entry, index) => [entry.id, index + 1]),
    )
    const records = cloneDomainCollections(state.records)
    const now = options.now ?? new Date()
    const actorId = state.records.config[0]?.currentActorId
    records.agendaItems = records.agendaItems.map((entry) => {
      const order = positions.get(entry.id)
      return order === undefined || order === entry.order
        ? entry
        : {
            ...entry,
            order,
            audit: updateAudit(entry.audit, now, actorId),
          }
    })
    const next = normalizeDomainState(records)
    return { state: next, record: next.indices.agendaItemById.get(item.id)! }
  }

  queueNext(
    state: NormalizedDomainState,
    meetingId: UUID,
    input: AgendaItemInput,
  ): NormalizedDomainState {
    const records = cloneDomainCollections(state.records)
    const meeting = records.meetings.find((m) => m.id === meetingId)
    if (
      input.objectType === "Action" ||
      !meeting?.audit.active ||
      !meeting.cadence ||
      !input.title.trim() ||
      records.meetings.some(
        (m) => m.audit.active && m.sourceMeetingId === meetingId,
      ) ||
      validateAgendaObjectScope(
        meeting,
        input.objectType,
        input.objectId,
        scopeReferences(state),
      ).length ||
      meeting.nextAgenda?.some(
        (item) =>
          item.objectType === input.objectType &&
          item.objectId === input.objectId,
      )
    )
      throw new MeetingManagementError([
        {
          field: "agenda",
          message: "Dit punt staat al klaar of past niet in de reeks.",
        },
      ])
    const { objectType, objectId, title, reason } = input
    ;(meeting.nextAgenda ??= []).push({
      id: defaultUuid(),
      objectType,
      objectId,
      title,
      ...(reason?.trim() ? { reason: reason.trim() } : {}),
    })
    return normalizeDomainState(records)
  }

  unqueue(state: NormalizedDomainState, meetingId: UUID, id: UUID) {
    const records = cloneDomainCollections(state.records)
    const meeting = records.meetings.find((m) => m.id === meetingId)
    if (meeting?.nextAgenda)
      meeting.nextAgenda = meeting.nextAgenda.filter((item) => item.id !== id)
    return normalizeDomainState(records)
  }

  addTopics(state: NormalizedDomainState, meetingId: UUID, ids: UUID[]) {
    const meeting = ensureConceptMeeting(state, meetingId)
    const refs = scopeReferences(state)
    const siblings = state.indices.agendaItemsByMeeting.get(meetingId) ?? []
    const existing = new Set(
      siblings
        .filter((i) => i.audit.active && i.objectType === "Topic")
        .map((i) => i.objectId),
    )
    const records = cloneDomainCollections(state.records)
    let order = Math.max(0, ...siblings.map((i) => i.order))
    const now = new Date()
    for (const id of new Set(ids)) {
      if (existing.has(id)) continue
      const topic = state.indices.topicById.get(id)
      if (
        !topic?.audit.active ||
        validateAgendaObjectScope(meeting, "Topic", id, refs).length
      )
        throw Error("Controleer het bereik van de geselecteerde topics.")
      records.agendaItems.push({
        id: defaultUuid(),
        meetingId,
        order: ++order,
        title: topic.title,
        objectType: "Topic",
        objectId: id,
        discussionStatus: "Te bespreken",
        audit: auditFields(now, state.records.config[0]?.currentActorId),
      })
    }
    return normalizeDomainState(records)
  }

  createMeeting(
    state: NormalizedDomainState,
    input: MeetingInput,
    options: MeetingMutationOptions & {
      extraSession?: boolean
      carryPointIds?: ReadonlySet<UUID>
    } = {},
  ): MeetingMutationResult<Meeting> {
    validateMeetingInput(state, input)
    const now = options.now ?? new Date()
    const createUuid = options.createUuid ?? defaultUuid
    const actorId = state.records.config[0]?.currentActorId
    const meeting: Meeting = {
      id: createUuid(),
      ...normalizedMeetingInput({ ...input, status: "Concept" }),
      audit: auditFields(now, actorId),
    }
    const records = cloneDomainCollections(state.records)
    records.meetings.push(meeting)
    replaceParticipants(
      records,
      meeting.id,
      input.participants,
      now,
      actorId,
      createUuid,
    )
    if (input.sourceMeetingId) {
      const source = records.meetings.find(
        (m) => m.id === input.sourceMeetingId,
      )!
      if (source.reportStyle) meeting.reportStyle = source.reportStyle
      if (source.ignoreActions)
        meeting.ignoreActions = [...source.ignoreActions]
      if (source.followActions)
        meeting.followActions = [...source.followActions]
      if (options.extraSession) meeting.extraSession = true
      const items = options.extraSession
        ? []
        : carriedAgenda(state, source, options.carryPointIds)
      if (!options.extraSession) delete source.nextAgenda
      records.agendaItems.push(
        ...items.map((item, index): AgendaItem => ({
          id: createUuid(),
          meetingId: meeting.id,
          order: index + 1,
          title: item.title,
          ...("recurring" in item && item.recurring ? { recurring: true } : {}),
          ...("purpose" in item && item.purpose
            ? { purpose: item.purpose }
            : {}),
          ...("section" in item && item.section
            ? { section: item.section }
            : {}),
          ...("minutes" in item && item.minutes
            ? { minutes: item.minutes }
            : {}),
          ...(item.reason ? { reason: item.reason } : {}),

          objectType: item.objectType as AgendaItemInput["objectType"],
          objectId: item.objectId!,
          discussionStatus: "Te bespreken",
          audit: auditFields(now, actorId),
        })),
      )
    }
    return { state: normalizeDomainState(records), record: meeting }
  }

  updateMeeting(
    state: NormalizedDomainState,
    meetingId: UUID,
    input: MeetingInput,
    options: MeetingMutationOptions = {},
  ): MeetingMutationResult<Meeting> {
    const existing = ensureConceptMeeting(state, meetingId)
    if (existing.sourceMeetingId !== input.sourceMeetingId)
      throw new MeetingManagementError([
        {
          field: "sourceMeetingId",
          message:
            "De koppeling met het bronoverleg kan niet gewijzigd worden.",
        },
      ])
    validateMeetingInput(state, input, meetingId)
    if (
      existing.nextAgenda?.length &&
      (!input.cadence ||
        input.scopeType !== existing.scopeType ||
        input.scopeId !== existing.scopeId)
    )
      throw new MeetingManagementError([
        {
          field: "cadence",
          message:
            "Verwijder eerst de wachtende agendapunten om de reeks te stoppen of de scope te wijzigen.",
        },
      ])
    const now = options.now ?? new Date()
    const createUuid = options.createUuid ?? defaultUuid
    const actorId = state.records.config[0]?.currentActorId
    const record: Meeting = {
      ...existing,
      ...normalizedMeetingInput({ ...input, status: "Concept" }),
      audit: updateAudit(existing.audit, now, actorId),
    }
    for (const field of [
      "scopeId",
      "number",
      "chairActorId",
      "reporterActorId",
      "cadence",
      "nextMeetingDate",
      "sourceMeetingId",
    ] as const) {
      if (!(field in normalizedMeetingInput(input))) delete record[field]
    }
    const records = cloneDomainCollections(state.records)
    const index = records.meetings.findIndex((item) => item.id === meetingId)
    // Archived participants are historical. The active-only picker cannot edit them.
    const historical = records.meetingParticipants.filter(
      (p) =>
        p.meetingId === meetingId &&
        (p.attended || p.excused || existing.endedAt) &&
        !assignableMeetingActor(state, p.actorId),
    )
    if (existing.endedAt) {
      for (const field of ["chairActorId", "reporterActorId"] as const) {
        const person = existing[field]
        if (person && !assignableMeetingActor(state, person) && !input[field])
          record[field] = person
      }
    }
    records.meetings[index] = record
    replaceParticipants(
      records,
      meetingId,
      input.participants,
      now,
      actorId,
      createUuid,
    )
    records.meetingParticipants.push(...historical)
    return { state: normalizeDomainState(records), record }
  }

  saveAgendaItem(
    state: NormalizedDomainState,
    meetingId: UUID,
    input: AgendaItemInput,
    agendaItemId?: UUID,
    options: MeetingMutationOptions = {},
  ): MeetingMutationResult<AgendaItem> {
    const meeting = ensureConceptMeeting(state, meetingId)
    const issues: MeetingManagementIssue[] = []
    if (!input.title.trim()) {
      issues.push({ field: "title", message: "Titel is verplicht." })
    }
    if (
      input.objectType !== "Project" &&
      input.objectType !== "Topic" &&
      input.objectType !== "Action"
    ) {
      issues.push({
        field: "objectType",
        message: "Koppel een agendapunt aan een project of topic.",
      })
    }
    issues.push(
      ...validateAgendaObjectScope(
        meeting,
        input.objectType,
        input.objectId,
        scopeReferences(state),
      ).map((issue) => ({ field: issue.field, message: issue.message })),
    )
    const existing = agendaItemId
      ? state.indices.agendaItemById.get(agendaItemId)
      : undefined
    if (agendaItemId && (!existing || existing.meetingId !== meetingId)) {
      issues.push({
        field: "agendaItemId",
        message: "Agendapunt niet gevonden.",
      })
    }
    const newAction =
      input.objectType === "Action" &&
      (existing?.objectType !== "Action" ||
        existing.objectId !== input.objectId)
    if (newAction) {
      const action = state.indices.actionById.get(input.objectId)
      if (!action || !isActionOpen(action))
        issues.push({ field: "objectId", message: "Kies een open actie." })
    }
    const siblings = state.indices.agendaItemsByMeeting.get(meetingId) ?? []
    if (
      input.objectType &&
      input.objectId &&
      siblings.some(
        (item) =>
          item.audit.active &&
          item.id !== existing?.id &&
          item.objectType === input.objectType &&
          item.objectId === input.objectId,
      )
    ) {
      issues.push({
        field: "objectId",
        message: "Dit record staat al op de agenda van dit overleg.",
      })
    }
    if (issues.length) throw new MeetingManagementError(issues)

    const now = options.now ?? new Date()
    const createUuid = options.createUuid ?? defaultUuid
    const actorId = state.records.config[0]?.currentActorId
    const reason = optionalText(input.reason)
    const notes = optionalText(input.notes)
    const record: AgendaItem = {
      id: existing?.id ?? createUuid(),
      meetingId,
      order:
        existing?.order ??
        Math.max(0, ...siblings.map((item) => item.order)) + 1,
      title: input.title.trim(),
      ...(input.section?.trim() ? { section: input.section.trim() } : {}),
      ...(input.purpose ? { purpose: input.purpose } : {}),
      ...(input.minutes ? { minutes: input.minutes } : {}),
      ...(input.recurring ? { recurring: true } : {}),
      ...(reason ? { reason } : {}),
      ...(notes ? { notes } : {}),
      ...(input.objectType ? { objectType: input.objectType } : {}),
      ...(input.objectId ? { objectId: input.objectId } : {}),
      discussionStatus: input.discussionStatus,
      audit: existing
        ? updateAudit(existing.audit, now, actorId)
        : auditFields(now, actorId),
    }
    const records = cloneDomainCollections(state.records)
    if (newAction && meeting.ignoreActions?.includes(input.objectId)) {
      records.meetings.find((m) => m.id === meetingId)!.ignoreActions =
        meeting.ignoreActions.filter((id) => id !== input.objectId)
    }
    if (existing) {
      const index = records.agendaItems.findIndex(
        (item) => item.id === existing.id,
      )
      records.agendaItems[index] = record
    } else {
      records.agendaItems.push(record)
    }
    return { state: normalizeDomainState(records), record }
  }

  moveAgendaItem(
    state: NormalizedDomainState,
    agendaItemId: UUID,
    direction: "up" | "down",
    options: MeetingMutationOptions = {},
  ): MeetingMutationResult<AgendaItem> {
    const item = state.indices.agendaItemById.get(agendaItemId)
    if (!item) {
      throw new MeetingManagementError([
        { field: "agendaItemId", message: "Agendapunt niet gevonden." },
      ])
    }
    ensureConceptMeeting(state, item.meetingId)
    const ordered = [
      ...(state.indices.agendaItemsByMeeting.get(item.meetingId) ?? []),
    ].sort((left, right) => left.order - right.order)
    const index = ordered.findIndex((candidate) => candidate.id === item.id)
    const target = ordered[index + (direction === "up" ? -1 : 1)]
    if (!target) return { state, record: item }

    const now = options.now ?? new Date()
    const actorId = state.records.config[0]?.currentActorId
    const records = cloneDomainCollections(state.records)
    const currentIndex = records.agendaItems.findIndex(
      (candidate) => candidate.id === item.id,
    )
    const targetIndex = records.agendaItems.findIndex(
      (candidate) => candidate.id === target.id,
    )
    records.agendaItems[currentIndex] = {
      ...item,
      order: target.order,
      audit: updateAudit(item.audit, now, actorId),
    }
    records.agendaItems[targetIndex] = {
      ...target,
      order: item.order,
      audit: updateAudit(target.audit, now, actorId),
    }
    const next = normalizeDomainState(records)
    return { state: next, record: next.indices.agendaItemById.get(item.id)! }
  }

  setParticipantAttendance(
    state: NormalizedDomainState,
    participantId: UUID,
    attended: boolean | "excused",
    options: MeetingMutationOptions = {},
  ): MeetingMutationResult<MeetingParticipant> {
    const participant = state.indices.meetingParticipantById.get(participantId)
    if (!participant) {
      throw new MeetingManagementError([
        { field: "participantId", message: "Deelnemer niet gevonden." },
      ])
    }
    ensureConceptMeeting(state, participant.meetingId)
    if (!assignableMeetingActor(state, participant.actorId))
      throw new MeetingManagementError([
        {
          field: "participantId",
          message: "De aanwezigheid van een inactieve actor blijft bewaard.",
        },
      ])
    const now = options.now ?? new Date()
    const actorId = state.records.config[0]?.currentActorId
    const record: MeetingParticipant = {
      ...participant,
      attended: attended === true,
      excused: attended === "excused",
      audit: updateAudit(participant.audit, now, actorId),
    }
    const records = cloneDomainCollections(state.records)
    const index = records.meetingParticipants.findIndex(
      (item) => item.id === participant.id,
    )
    records.meetingParticipants[index] = record
    return { state: normalizeDomainState(records), record }
  }

  saveDraftReport(
    state: NormalizedDomainState,
    meetingId: UUID,
    options: MeetingMutationOptions = {},
  ): MeetingMutationResult<Report> {
    const meeting = ensureConceptMeeting(state, meetingId)
    const now = options.now ?? new Date()
    const createUuid = options.createUuid ?? defaultUuid
    const actorId = reportAuthorId(state, meeting)
    const reports = state.indices.reportsByMeeting.get(meetingId) ?? []
    const existing = reports.find((report) => report.status === "Concept")
    const version =
      existing?.version ??
      Math.max(0, ...reports.map((report) => report.version)) + 1
    const report: Report = {
      id: existing?.id ?? createUuid(),
      meetingId,
      version,
      status: "Concept",
      draftDate: todayAsLocalDate(now) as LocalDate,
      authorActorId: actorId,
      audit: existing
        ? updateAudit(existing.audit, now, actorId)
        : auditFields(now, actorId),
    }
    const records = cloneDomainCollections(state.records)
    if (existing) {
      const index = records.reports.findIndex((item) => item.id === existing.id)
      records.reports[index] = report
      records.reportItems = records.reportItems.filter(
        (item) => item.reportId !== existing.id,
      )
    } else {
      records.reports.push(report)
    }
    const snapshotState = normalizeDomainState(records)
    records.reportItems.push(
      ...reportSnapshots(
        snapshotState,
        meeting,
        report.id,
        now,
        actorId,
        createUuid,
      ),
    )
    return { state: normalizeDomainState(records), record: report }
  }

  isDraftCurrent(state: NormalizedDomainState, meetingId: UUID): boolean {
    const meeting = state.indices.meetingById.get(meetingId)
    const draft = state.indices.reportsByMeeting
      .get(meetingId)
      ?.find((report) => report.status === "Concept")
    if (!meeting || !draft) return false
    const saved = [
      ...(state.indices.reportItemsByReport.get(draft.id) ?? []),
    ].sort((a, b) => a.order - b.order)
    const fresh = reportSnapshots(
      state,
      meeting,
      draft.id,
      new Date(),
      draft.authorActorId,
      () => draft.id,
    )
    return (
      fresh.length === saved.length &&
      fresh.every((item, i) => {
        const previous = saved[i]!
        return (
          item.entryId === previous.entryId &&
          item.order === previous.order &&
          item.section === previous.section &&
          item.contentType === previous.contentType &&
          item.objectId === previous.objectId &&
          item.objectType === previous.objectType &&
          item.isNewInMeeting === previous.isNewInMeeting &&
          item.titleSnapshot === previous.titleSnapshot &&
          item.textSnapshot === previous.textSnapshot
        )
      })
    )
  }

  finalizeReport(
    state: NormalizedDomainState,
    meetingId: UUID,
    options: MeetingMutationOptions = {},
  ): MeetingMutationResult<Report> {
    const draft = (state.indices.reportsByMeeting.get(meetingId) ?? []).find(
      (report) => report.status === "Concept",
    )
    if (!draft || !this.isDraftCurrent(state, meetingId))
      throw new MeetingManagementError([
        {
          field: "report",
          message: "Concept verouderd. Actualiseer en controleer het verslag.",
        },
      ])
    const meeting = ensureConceptMeeting(state, meetingId)
    const now = options.now ?? new Date()
    const actorId = draft.authorActorId
    const status = draft.version === 1 ? "Definitief" : "Gereviseerd"
    const report: Report = {
      ...draft,
      status,
      finalDate: todayAsLocalDate(now) as LocalDate,
      audit: updateAudit(draft.audit, now, actorId),
    }
    const records = cloneDomainCollections(state.records)
    const reportIndex = records.reports.findIndex(
      (item) => item.id === draft.id,
    )
    records.reports[reportIndex] = report
    const handled = new Map(
      buildMeetingJournal(state, meetingId).blocks.map((b) => [
        b.item.id,
        b.automatic,
      ]),
    )
    for (const point of records.agendaItems) {
      const status = handled.get(point.id)
      if (status === "Besproken" || status === "Ter info") {
        point.discussionStatus = status
        point.audit = updateAudit(point.audit, now, actorId)
      }
    }
    const meetingIndex = records.meetings.findIndex(
      (item) => item.id === meetingId,
    )
    records.meetings[meetingIndex] = {
      ...meeting,
      status: "Definitief",
      audit: updateAudit(meeting.audit, now, actorId),
    }
    return { state: normalizeDomainState(records), record: report }
  }

  createRevision(
    state: NormalizedDomainState,
    meetingId: UUID,
    reason: string,
    options: MeetingMutationOptions = {},
  ): MeetingMutationResult<Report> {
    const meeting = state.indices.meetingById.get(meetingId)
    const normalizedReason = reason.trim()
    if (!meeting || meeting.status !== "Definitief") {
      throw new MeetingManagementError([
        {
          field: "meetingId",
          message: "Alleen een definitief overleg kan worden gereviseerd.",
        },
      ])
    }
    if (!normalizedReason) {
      throw new MeetingManagementError([
        { field: "reason", message: "Een revisiereden is verplicht." },
      ])
    }
    const now = options.now ?? new Date()
    const createUuid = options.createUuid ?? defaultUuid
    const actorId = reportAuthorId(state, meeting)
    const reports = state.indices.reportsByMeeting.get(meetingId) ?? []
    const previous = [...reports].sort(
      (left, right) => right.version - left.version,
    )[0]
    if (!previous) {
      throw new MeetingManagementError([
        {
          field: "report",
          message: "Er is geen definitief verslag om te reviseren.",
        },
      ])
    }
    const report: Report = {
      id: createUuid(),
      meetingId,
      version: previous.version + 1,
      status: "Gereviseerd",
      draftDate: todayAsLocalDate(now) as LocalDate,
      finalDate: todayAsLocalDate(now) as LocalDate,
      authorActorId: actorId,
      audit: auditFields(now, actorId),
    }
    const records = cloneDomainCollections(state.records)
    records.reports.push(report)
    const previousItems =
      state.indices.reportItemsByReport.get(previous.id) ?? []
    records.reportItems.push({
      id: createUuid(),
      reportId: report.id,
      order: 1,
      section: "Revisie",
      contentType: "Correctie",
      objectType: "Report",
      objectId: previous.id,
      titleSnapshot: `Correctie op verslag versie ${previous.version}`,
      textSnapshot: normalizedReason,
      audit: auditFields(now, actorId),
    })
    for (const item of previousItems) {
      records.reportItems.push({
        ...item,
        id: createUuid(),
        reportId: report.id,
        order: item.order + 1,
        audit: auditFields(now, actorId),
      })
    }
    return { state: normalizeDomainState(records), record: report }
  }

  isAgendaObjectRelevant(
    state: NormalizedDomainState,
    meetingId: UUID,
    objectType: AgendaObjectType,
    objectId: UUID,
  ): boolean {
    const meeting = state.indices.meetingById.get(meetingId)
    return Boolean(
      meeting &&
      isAgendaObjectInMeetingScope(
        meeting,
        objectType,
        objectId,
        scopeReferences(state),
      ),
    )
  }
}
