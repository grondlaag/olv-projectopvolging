import type { AgendaItem, DateTime, UUID } from "../../domain"
import {
  normalizeDomainState,
  type NormalizedDomainState as State,
} from "./domain-state"
import { cloneDomainCollections } from "./semantic-comparison"
import { validateDomainIntegrity } from "./domain-integrity"
import { MeetingManagementService } from "./meeting-management-service"
import { ActionManagementService } from "./action-management-service"
import { inbox } from "./project-inbox"
import { insertSubject } from "./meeting-workflow"
import { nextTopicCode } from "./project-journal-service"

const service = new MeetingManagementService()
function editable(state: State, id: UUID) {
  const m = state.indices.meetingById.get(id)
  if (!m?.audit.active || m.status !== "Concept")
    throw Error("Deze agenda is alleen-lezen.")
}
export function freePoint(
  state: State,
  meetingId: UUID,
  title: string,
  owner?: UUID,
  after?: UUID,
) {
  editable(state, meetingId)
  if (!title.trim()) throw Error("Vul een titel in.")
  if (!owner)
    return insertSubject(state, meetingId, title.trim(), "new:", after).state
  const box = inbox(state)
  const result = new ActionManagementService().createAction(box.state, {
    objectType: "Project",
    objectId: box.project.id,
    sourceMeetingId: meetingId,
    ownerActorId: owner,
    title: title.trim(),
    priority: "Normaal",
    status: "Open",
  })
  return service.saveAgendaItem(result.state, meetingId, {
    objectType: "Action",
    objectId: result.record.id,
    title: title.trim(),
    section: "Varia",
    purpose: "Opvolging",
    discussionStatus: "Te bespreken",
  }).state
}
export function inboxPoint(state: State, item: AgendaItem) {
  if (!item.objectId) return false
  const a =
    item.objectType === "Action"
      ? state.indices.actionById.get(item.objectId)
      : undefined
  const id =
    a?.objectType === "Project"
      ? a.objectId
      : item.objectType === "Topic"
        ? state.indices.topicById.get(item.objectId)?.projectId
        : undefined
  return !!(id && state.indices.projectById.get(id)?.systemInbox)
}
export function connectPoint(
  state: State,
  id: UUID,
  destination: UUID,
  topicId?: UUID,
) {
  const item = state.indices.agendaItemById.get(id)
  if (!item?.audit.active || !inboxPoint(state, item))
    throw Error("Kies een vrij punt uit P-000.")
  if (!state.indices.meetingById.get(item.meetingId)?.audit.active)
    throw Error("Herstel eerst het overleg uit het archief.")
  const project = state.indices.projectById.get(destination)
  if (
    !project?.audit.active ||
    project.systemInbox ||
    !service.isAgendaObjectRelevant(
      state,
      item.meetingId,
      "Project",
      destination,
    )
  )
    throw Error("Kies een project binnen de overlegscope.")
  const records = cloneDomainCollections(state.records)
  const actor = records.config[0]?.currentActorId
  const audit = {
    updatedAt: new Date().toISOString() as DateTime,
    ...(actor ? { updatedByActorId: actor } : {}),
  }
  if (item.objectType === "Topic") {
    const topic = records.topics.find((t) => t.id === item.objectId)!
    const siblings = records.topics.filter((t) => t.projectId === destination)
    topic.projectId = destination
    topic.order = 1 + Math.max(0, ...siblings.map((t) => t.order))
    if (siblings.some((t) => t.code.toLowerCase() === topic.code.toLowerCase()))
      topic.code = nextTopicCode(state, destination)
    topic.audit = { ...topic.audit, ...audit }
    for (const row of [...records.planning, ...records.budgets])
      if (row.topicId === topic.id) {
        row.projectId = destination
        row.audit = { ...row.audit, ...audit }
      }
  } else {
    const action = records.actions.find((a) => a.id === item.objectId)!
    const topic = topicId && state.indices.topicById.get(topicId)
    if (topicId && (!topic?.audit.active || topic.projectId !== destination))
      throw Error("Kies een topic van dit project.")
    action.objectType = topicId ? "Topic" : "Project"
    action.objectId = topicId ?? destination
    action.audit = { ...action.audit, ...audit }
  }
  for (const row of records.agendaItems)
    if (
      row.objectId === item.objectId &&
      row.objectType === item.objectType &&
      row.section === "Varia" &&
      state.indices.meetingById.get(row.meetingId)?.status === "Concept"
    ) {
      delete row.section
      row.audit = { ...row.audit, ...audit }
    }
  const issue = validateDomainIntegrity(records)[0]
  if (issue) throw Error("Koppelen lukt niet. " + issue.message)
  return normalizeDomainState(records)
}
export function setPoint(
  state: State,
  id: UUID,
  patch: Partial<Pick<AgendaItem, "purpose" | "discussionStatus">>,
) {
  const item = state.indices.agendaItemById.get(id)
  if (!item?.objectId || !item.objectType || item.objectType === "Cluster")
    throw Error("Koppel eerst een bron.")
  return service.saveAgendaItem(
    state,
    item.meetingId,
    { ...item, objectId: item.objectId, objectType: item.objectType, ...patch },
    id,
  ).state
}
export function removePoint(state: State, id: UUID) {
  const item = state.indices.agendaItemById.get(id)
  if (!item) throw Error("Agendapunt niet gevonden.")
  editable(state, item.meetingId)
  const records = cloneDomainCollections(state.records)
  records.agendaItems = records.agendaItems.filter((i) => i.id !== id)
  records.agendaItems
    .filter((i) => i.meetingId === item.meetingId && i.audit.active)
    .sort((a, b) => a.order - b.order)
    .forEach((row, i) => (row.order = i + 1))
  if (item.objectType === "Action" && item.objectId) {
    const m = records.meetings.find((m) => m.id === item.meetingId)!
    m.ignoreActions = [...new Set([...(m.ignoreActions ?? []), item.objectId])]
    m.followActions = m.followActions?.filter((x) => x !== item.objectId) ?? []
  }
  return normalizeDomainState(records)
}
