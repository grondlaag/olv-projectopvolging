import type { Meeting, UUID, LocalDate, ReportItem } from "../../domain"
import {
  normalizeDomainState,
  type NormalizedDomainState as State,
} from "./domain-state"
import { cloneDomainCollections } from "./semantic-comparison"
import {
  MeetingManagementService,
  assignableMeetingActor,
} from "./meeting-management-service"
import { UpdateManagementService } from "./update-management-service"
import { inbox } from "./project-inbox"
import { ProjectJournalService } from "./project-journal-service"
import { ActionManagementService } from "./action-management-service"
import { buildMeetingJournal } from "../queries/meeting-journal-query"
import {
  carriedAgenda,
  followingNumber,
  followingTitle,
} from "../queries/meeting-series"

const service = new MeetingManagementService()
const journal = new ProjectJournalService()
const uuid = () => crypto.randomUUID() as UUID
function draft(state: State, id: UUID) {
  const m = state.indices.meetingById.get(id)
  if (!m?.audit.active || m.status !== "Concept")
    throw Error("Alleen een concept kan gewijzigd worden.")
  return m
}

type Options = Pick<
  Meeting,
  | "includedEntries"
  | "omittedEntries"
  | "ignoreActions"
  | "followActions"
  | "reportStyle"
  | "agendaVersions"
  | "outcomes"
  | "edits"
  | "endedAt"
  | "nextMeetingDate"
>
export function reviseMeeting(
  state: State,
  id: UUID,
  changes: Options,
  refresh = false,
) {
  draft(state, id)
  const records = cloneDomainCollections(state.records)
  const m = records.meetings.find((i) => i.id === id)!
  Object.assign(m, changes)
  m.audit = {
    ...m.audit,
    updatedAt: new Date().toISOString() as typeof m.audit.updatedAt,
    ...(state.records.config[0]?.currentActorId
      ? { updatedByActorId: state.records.config[0].currentActorId }
      : {}),
  }
  const next = normalizeDomainState(records)
  return refresh ? service.saveDraftReport(next, id).state : next
}
export function archiveAgenda(state: State, id: UUID, text: string) {
  const m = draft(state, id)
  return reviseMeeting(state, id, {
    agendaVersions: [
      ...(m.agendaVersions ?? []),
      { id: uuid(), createdAt: new Date().toISOString(), text },
    ],
  })
}
export function insertSubject(
  state: State,
  id: UUID,
  title: string,
  source: string,
  after?: UUID | "first",
) {
  draft(state, id)
  const [type, key] = source.split(":")
  let objectId = key as UUID
  if (type === "new") {
    if (!objectId) {
      const general = inbox(state)
      state = general.state
      objectId = general.project.id
    }
    const topic = journal.createTopic(state, objectId, title)
    state = topic.state
    objectId = topic.record!.id
  }
  const created =
    type === "new"
      ? service.addCreatedMeetingTopic(state, id, objectId)
      : undefined
  const result = service.saveAgendaItem(
    created?.state ?? state,
    id,
    {
      title,
      objectType: type === "Project" ? "Project" : "Topic",
      objectId,
      discussionStatus: "Te bespreken",
      ...(type === "new" && !key ? { section: "Varia" } : {}),
    },
    created?.record.id,
  )
  const ordered = [...(state.indices.agendaItemsByMeeting.get(id) ?? [])]
    .filter((item) => item.audit.active)
    .sort((a, b) => a.order - b.order)
  const target =
    after === "first"
      ? ordered[0]
      : after
        ? ordered[ordered.findIndex((x) => x.id === after) + 1]
        : undefined
  return {
    id: result.record.id,
    state: target
      ? service.reorderAgendaItem(result.state, result.record.id, target.id)
          .state
      : result.state,
  }
}
export function requestOutcome(
  state: State,
  agendaId: UUID,
  requestId: UUID,
  kind: "answer" | "decision",
  text: string,
  action: string,
  owner: string,
  date: string,
) {
  const item = state.indices.agendaItemById.get(agendaId)
  if (!item) throw Error("Agendapunt ontbreekt.")
  const m = draft(state, item.meetingId)
  const block = buildMeetingJournal(state, m.id).blocks.find(
    (b) => b.item.id === agendaId,
  )
  const entry =
    block &&
    [...block.projectEntries, ...block.topics.flatMap((t) => t.entries)].find(
      (e) => e.id === requestId && e.requestStatus === "pending",
    )
  if (!entry) throw Error("Deze vraag is niet meer open.")
  const target =
    entry.source.objectType === "Update"
      ? state.indices.updateById.get(entry.source.objectId)!.objectId
      : entry.source.objectId
  const topic = entry.source.objectType === "Topic" ? target : undefined
  const response = journal.resolveDecisionRequest(
    state,
    requestId,
    topic,
    text,
    {},
    kind,
  )
  const responseId = (response.record as { id: UUID }).id
  let next = journal.linkMeetingContribution(
    response.state,
    agendaId,
    responseId,
    "Verwerkt",
  ).state
  let actionId: UUID | undefined
  if (action.trim()) {
    if (!owner) throw Error("Kies een verantwoordelijke.")
    const added = new ActionManagementService().createAction(next, {
      objectType: topic ? "Topic" : "Project",
      objectId: target,
      title: action.trim(),
      status: "Open",
      priority: "Normaal",
      ownerActorId: owner as UUID,
      sourceMeetingId: m.id,
      ...(date ? { deadline: date as LocalDate } : {}),
    })
    actionId = added.record.id
    next = journal.linkMeetingContribution(
      added.state,
      agendaId,
      actionId,
      "Actie toegevoegd",
    ).state
  }
  return reviseMeeting(next, m.id, {
    outcomes: [
      ...(m.outcomes ?? []),
      {
        id: uuid(),
        requestId,
        responseId,
        kind,
        ...(actionId ? { actionId } : {}),
      },
    ],
  })
}

export function sourceText(state: State, id: UUID) {
  return (
    state.indices.updateById.get(id)?.text ??
    state.indices.actionById.get(id)?.title ??
    state.records.evidence.find(
      (e) => e.id === id && e.type === "DecisionRequest",
    )?.title
  )
}
export function editMinutes(
  state: State,
  id: UUID,
  item: ReportItem,
  text: string,
  owner?: UUID,
  deadline?: LocalDate,
) {
  const m = draft(state, id)
  const actorId = state.records.config[0]?.currentActorId
  const source = item.entryId
  if (
    !actorId ||
    !source ||
    !service.isDraftCurrent(state, id) ||
    !state.indices.reportItemsByReport
      .get(item.reportId)
      ?.some((i) => i.id === item.id && i.entryId === source) ||
    !state.records.reports.some(
      (r) =>
        r.id === item.reportId && r.meetingId === id && r.status === "Concept",
    )
  )
    throw Error("Actualiseer het concept en controleer de gebruiker.")
  const before = sourceText(state, source)
  if (!before) throw Error("Bron ontbreekt.")
  const oldAction = state.indices.actionById.get(source)
  const due = deadline === undefined ? oldAction?.deadline : deadline
  const result = journal.editEntry(state, source, {
    content: text,
    ...(owner ? { ownerActorId: owner } : {}),
    ...(due ? { dueDate: due } : {}),
  })
  return reviseMeeting(
    result.state,
    id,
    {
      edits: [
        ...(m.edits ?? []),
        {
          id: uuid(),
          sourceId: source,
          before,
          after: text.trim(),
          actorId,
          at: new Date().toISOString(),
        },
      ],
    },
    true,
  )
}

export function pendingPoints(state: State, id: UUID) {
  return buildMeetingJournal(state, id)
    .blocks.filter((b) =>
      [...b.projectEntries, ...b.topics.flatMap((t) => t.entries)].some(
        (e) => e.requestStatus === "pending",
      ),
    )
    .map((b) => b.item)
}
export function closeMeeting(
  state: State,
  id: UUID,
  date: string,
  carry: boolean,
) {
  const m = draft(state, id)
  const records = cloneDomainCollections(state.records)
  const source = records.meetings.find((x) => x.id === id)!
  source.endedAt = new Date().toISOString()
  if (date) source.nextMeetingDate = date as LocalDate
  let next = normalizeDomainState(records)
  if (date) {
    const number = followingNumber(m.number, m.date, date)
    const result = service.createMeeting(
      next,
      {
        type: m.type,
        scopeType: m.scopeType,
        ...(m.scopeId ? { scopeId: m.scopeId } : {}),
        title: followingTitle(m, date),
        sourceMeetingId: id,
        number,
        date: date as LocalDate,
        status: "Concept",
        cadence: m.cadence,
        ...(m.chairActorId && assignableMeetingActor(state, m.chairActorId)
          ? { chairActorId: m.chairActorId }
          : {}),
        ...(m.reporterActorId &&
        assignableMeetingActor(state, m.reporterActorId)
          ? { reporterActorId: m.reporterActorId }
          : {}),
        participants: (state.indices.meetingParticipantsByMeeting.get(id) ?? [])
          .filter(
            (p) => p.audit.active && assignableMeetingActor(state, p.actorId),
          )
          .map((p) => ({
            actorId: p.actorId,
            attended: false,
            ...(p.role ? { role: p.role } : {}),
          })),
      },
      carry
        ? {
            carryPointIds: new Set(
              pendingPoints(state, id).map((item) => item.id),
            ),
          }
        : {},
    )
    next = result.state
  } else {
    const child = state.records.meetings.find(
      (x) => x.audit.active && x.sourceMeetingId === id,
    )
    if (child?.status === "Concept" && !child.endedAt) {
      const ids = new Set(
        (state.indices.agendaItemsByMeeting.get(child.id) ?? [])
          .filter((p) => p.audit.active)
          .map((p) => p.objectId),
      )
      for (const row of carriedAgenda(
        state,
        m,
        carry ? new Set(pendingPoints(state, id).map((p) => p.id)) : undefined,
      )) {
        if (
          !row.objectId ||
          ids.has(row.objectId) ||
          !row.objectType ||
          row.objectType === "Cluster"
        )
          continue
        next = service.saveAgendaItem(next, child.id, {
          ...row,
          notes: "",
          objectType: row.objectType,
          objectId: row.objectId,
          discussionStatus: "Te bespreken",
        }).state
        ids.add(row.objectId)
      }
    }
  }
  return service.saveDraftReport(next, id).state
}

export function progressNote(
  state: State,
  id: UUID,
  actionId: UUID,
  text: string,
) {
  const m = draft(state, id)
  const action = state.indices.actionById.get(actionId)
  if (
    !action ||
    !buildMeetingJournal(state, id).actionOwnerGroups.some((g) =>
      g.actions.some((x) => x.action.id === actionId),
    )
  )
    throw Error("Actie valt buiten de opvolging.")
  const result = new UpdateManagementService().addUpdate(state, {
    objectType: "Action",
    objectId: actionId,
    text,
    date: m.date,
    meetingId: id,
    type: "Update",
  })
  return result.state
}
