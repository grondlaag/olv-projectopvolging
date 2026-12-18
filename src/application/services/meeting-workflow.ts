import { todayAsLocalDate } from "../../utils"
import { previousMinutes } from "../queries/meeting-query"
import type { MinutesReview } from "../../domain"
import { series } from "./meeting-calendar"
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
  | "completionHistoryIds"
  | "reviews"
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
  const openPoints = new Set(
    (state.indices.agendaItemsByMeeting.get(id) ?? [])
      .filter((row) => {
        if (
          !row.audit.active ||
          row.discussionStatus === "Geannuleerd" ||
          !row.objectId
        )
          return false
        const topic =
          row.objectType === "Topic"
            ? state.indices.topicById.get(row.objectId)
            : undefined
        const projectId =
          row.objectType === "Project" ? row.objectId : topic?.projectId
        const project = projectId
          ? state.indices.projectById.get(projectId)
          : undefined
        if (
          project &&
          (!project.audit.active ||
            ["Afgesloten", "Geannuleerd"].includes(project.status))
        )
          return false
        return (
          row.objectType === "Project" ||
          !!(topic?.audit.active && topic.status === "Open")
        )
      })
      .map((row) => row.id),
  )
  const carryIds = carry ? openPoints : undefined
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
      carryIds ? { carryPointIds: carryIds } : {},
    )
    next = result.state
  } else {
    const sequence = series(state, id)
    if (sequence.invalid) throw Error("Controleer eerst de overlegreeks.")
    const child = sequence.list
      .slice(sequence.list.findIndex((row) => row.id === id) + 1)
      .find((row) => !row.extraSession)
    if (child?.status === "Concept" && !child.endedAt) {
      const ids = new Set(
        (state.indices.agendaItemsByMeeting.get(child.id) ?? [])
          .filter((p) => p.audit.active)
          .map((p) => p.objectId),
      )
      for (const row of carriedAgenda(state, m, carryIds)) {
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

export function followSeriesAction(
  state: State,
  id: UUID,
  action: UUID,
  selected: boolean,
) {
  const m = draft(state, id)
  const { list, invalid } = series(state, id)
  if (invalid) throw Error("Controleer eerst de reeks.")
  const records = cloneDomainCollections(state.records)
  const targets = new Set(
    list.slice(list.findIndex((row) => row.id === m.id)).map((row) => row.id),
  )
  const modify = (items: readonly UUID[] | undefined, include: boolean) => [
    ...(items ?? []).filter((x) => x !== action),
    ...(include ? [action] : []),
  ]
  const actor = records.config[0]?.currentActorId
  for (const row of records.meetings) {
    if (!targets.has(row.id) || row.status !== "Concept" || row.endedAt)
      continue
    if (
      selected &&
      !service.isAgendaObjectRelevant(state, row.id, "Action", action) &&
      row.id !== id
    )
      continue
    row.followActions = modify(row.followActions, selected)
    row.ignoreActions = modify(row.ignoreActions, !selected)
    row.audit = {
      ...row.audit,
      updatedAt: new Date().toISOString() as typeof row.audit.updatedAt,
      ...(actor ? { updatedByActorId: actor } : {}),
    }
  }
  return normalizeDomainState(records)
}

export function reviewMinutes(
  state: State,
  id: UUID,
  reportId: UUID,
  decision: MinutesReview["decision"],
  comment?: { itemId?: UUID; text: string },
  correction?: {
    itemId: UUID
    text: string
    owner?: UUID
    deadline?: LocalDate
    expected: string
  },
) {
  const m = draft(state, id)
  const source = previousMinutes(state, m).find((x) => x.report.id === reportId)
  if (!source) throw Error("Controleer de gekozen verslagversie.")
  const old = m.reviews?.find((r) => r.reportId === reportId)
  const comments = [...(old?.comments ?? [])]
  if (comment) {
    if (
      !comment.text.trim() ||
      (comment.itemId && !source.items.some((i) => i.id === comment.itemId))
    )
      throw Error("Kies een geldig verslagpunt en vul een opmerking in.")
    comments.push({ ...comment, text: comment.text.trim() })
  }
  if (correction) {
    const item = source.items.find((i) => i.id === correction.itemId)
    const key = item?.entryId
    if (!key || !item) throw Error("Deze bron kan niet worden aangepast.")
    const current = sourceText(state, key)
    const actorId = state.records.config[0]?.currentActorId
    if (
      !actorId ||
      !current ||
      correction.expected !== sourceFingerprint(state, key)
    )
      throw Error("Bron gewijzigd. Open de correctie opnieuw.")
    const action = state.indices.actionById.get(key)
    const display = (text: string, owner?: UUID, date?: string) =>
      action
        ? [
            text,
            owner && state.indices.actorById.get(owner)?.displayName,
            date || "zonder deadline",
          ]
            .filter(Boolean)
            .join(" · ")
        : text
    const before = display(current, action?.ownerActorId, action?.deadline)
    const owner = correction.owner ?? action?.ownerActorId
    const due = correction.deadline ?? action?.deadline
    const after = display(correction.text.trim(), owner, due)
    if (before === after) throw Error("De bron is ongewijzigd.")
    const result = journal.editEntry(state, key, {
      content: correction.text,
      ...(owner ? { ownerActorId: owner } : {}),
      ...(due ? { dueDate: due } : {}),
    })
    state = reviseMeeting(result.state, id, {
      edits: [
        ...(m.edits ?? []),
        {
          id: uuid(),
          sourceId: key,
          before,
          after,
          actorId,
          at: new Date().toISOString(),
        },
      ],
    })
    comments.push({
      itemId: item.id,
      text: "Rechtzetting · " + before + " → " + after,
    })
  }
  if (comments.length && decision === "Goedgekeurd")
    decision = "Goedgekeurd met opmerkingen"
  if (decision === "Goedgekeurd met opmerkingen" && !comments.length)
    throw Error("Voeg eerst een opmerking of een correctie toe.")
  const reviews = [
    ...(m.reviews ?? []).filter((r) => r.reportId !== reportId),
    { reportId, decision, comments },
  ]
  return reviseMeeting(state, id, { reviews })
}
export function sourceFingerprint(state: State, key: UUID) {
  const action = state.indices.actionById.get(key)
  return JSON.stringify([
    sourceText(state, key),
    action?.ownerActorId,
    action?.deadline,
    action?.audit.updatedAt,
  ])
}

export function completeDuringMeeting(state: State, id: UUID, key: UUID) {
  const meeting = draft(state, id)
  const action = state.indices.actionById.get(key)
  if (
    !action ||
    action.status === "Geannuleerd" ||
    action.status === "Afgerond"
  )
    throw Error("Deze actie is niet meer open.")
  const today = todayAsLocalDate() as LocalDate
  const result = new ActionManagementService().updateAction(state, key, {
    ...action,
    status: "Afgerond",
    completedAt: meeting.date < today ? meeting.date : today,
  })
  const history = result.history.find((h) => h.field === "status")!
  return {
    state: reviseMeeting(result.state, id, {
      completionHistoryIds: [
        ...(meeting.completionHistoryIds ?? []),
        history.id,
      ],
    }),
  }
}
