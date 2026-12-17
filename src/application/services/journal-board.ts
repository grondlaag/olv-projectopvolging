import { layout } from "../queries/journal-layout"
export { layout }
import type {
  UUID,
  DateTime,
  LocalDate,
  Priority,
  Evidence,
} from "../../domain"
import {
  normalizeDomainState,
  type NormalizedDomainState as State,
} from "./domain-state"
import { validateDomainIntegrity } from "./domain-integrity"
import { decisionRequestsForProject } from "../queries/project-journal-query"
import { ActionManagementService } from "./action-management-service"
import { UpdateManagementService } from "./update-management-service"
import { EvidenceManagementService } from "./evidence-management-service"
import {
  ProjectJournalService,
  checkJournalKind,
} from "./project-journal-service"
import { todayAsLocalDate } from "../../utils"

function audit(state: State) {
  const now = new Date().toISOString() as DateTime
  const actor = state.records.config[0]?.currentActorId
  return { updatedAt: now, ...(actor ? { updatedByActorId: actor } : {}) }
}
function event(
  state: State,
  project: UUID,
  type: string,
  title: string,
  description: string,
): Evidence {
  const change = audit(state)
  return {
    id: crypto.randomUUID() as UUID,
    objectType: "Project",
    objectId: project,
    type,
    title,
    description,
    audit: {
      ...change,
      createdAt: change.updatedAt,
      active: true,
      ...(change.updatedByActorId
        ? { createdByActorId: change.updatedByActorId }
        : {}),
    },
  }
}
export function organize(
  state: State,
  project: UUID,
  visibleIds: UUID[],
  id: UUID,
  before: UUID | undefined,
  pin?: boolean,
) {
  // Keep the slots of hidden and temporarily closed topics in the saved layout.
  const allowed = new Set(visibleIds)
  const projectIds = (state.indices.topicsByProject.get(project) ?? [])
    .filter((t) => t.audit.active)
    .sort(
      (a, b) =>
        b.audit.createdAt.localeCompare(a.audit.createdAt) ||
        b.code.localeCompare(a.code, "nl"),
    )
    .map((t) => t.id)
  const { order, pins, saved } = layout(state, project, projectIds)
  if (!allowed.has(id) || !order.includes(id) || id === before) return state
  let rest: UUID[]
  if (pin !== undefined) {
    if (pin === pins.has(id)) return state
    rest = order.filter((x) => x !== id)
    if (pin) pins.add(id)
    else pins.delete(id)
    const at = before && pins.has(before) === pin ? rest.indexOf(before) : -1
    rest.splice(at < 0 ? 0 : at, 0, id)
  } else {
    const group = order.filter(
      (x) => allowed.has(x) && pins.has(x) === pins.has(id),
    )
    if (before && !group.includes(before)) return state
    const moved = group.filter((x) => x !== id)
    moved.splice(before ? moved.indexOf(before) : moved.length, 0, id)
    let index = 0
    rest = order.map((x) =>
      allowed.has(x) && pins.has(x) === pins.has(id) ? moved[index++]! : x,
    )
    if (rest.every((x, i) => x === order[i])) return state
  }
  const records = structuredClone(state.records)
  const value = JSON.stringify({ order: rest, pins: [...pins] })
  const existing = records.evidence.find((e) => e.id === saved?.id)
  if (existing) {
    existing.description = value
    Object.assign(existing.audit, audit(state))
  } else
    records.evidence.push(
      event(state, project, "JournalLayout", "Journaalvolgorde", value),
    )
  return normalizeDomainState(records)
}
export function relocate(state: State, project: UUID, id: UUID, to: UUID) {
  const records = structuredClone(state.records)
  const dest = to === project ? "Project" : "Topic"
  const own = (key: UUID) =>
    records.topics.some(
      (t) =>
        t.id === key &&
        t.projectId === project &&
        t.audit.active &&
        t.status === "Open",
    )
  if (!state.indices.projectById.has(project) || (dest === "Topic" && !own(to)))
    throw Error("Kies een open topic van dit project.")
  const moving = new Set([id])
  const requests = decisionRequestsForProject(state, project)
  for (const r of requests) {
    const decision = r.resolvedByDecisionEntryId
    if (
      moving.has(r.evidence.id) ||
      (decision && moving.has(decision)) ||
      (r.parentType === "Update" && moving.has(r.parentId))
    ) {
      moving.add(r.evidence.id)
      if (decision) moving.add(decision)
      if (
        r.parentType === "Update" &&
        state.indices.updateById
          .get(r.parentId)
          ?.text.startsWith("Beslissingsvraag · ")
      )
        moving.add(r.parentId)
    }
  }
  let from: UUID | undefined
  for (const key of moving) {
    const record =
      records.actions.find((a) => a.id === key) ??
      records.updates.find((a) => a.id === key) ??
      records.evidence.find(
        (e) =>
          e.id === key &&
          (e.type === "DecisionRequest" ||
            e.type === "Document" ||
            !!e.urlOrReference),
      )
    if (!record?.audit.active) throw Error("Deze bijdrage is niet beschikbaar.")
    if (record.objectType === "Update" && moving.has(record.objectId)) continue
    if (!(
      (record.objectType === "Project" && record.objectId === project) ||
      (record.objectType === "Topic" && own(record.objectId))
    ))
      throw Error("Alleen binnen hetzelfde project verplaatsen.")
    if (record.objectId === to) continue
    from = record.objectId
    if (
      records.projects.some((p) => p.currentUpdateId === key) ||
      records.topics.some((t) => t.currentUpdateId === key)
    )
      throw Error("Kies eerst een andere actuele stand.")
    record.objectType = dest
    record.objectId = to
    Object.assign(record.audit, audit(state))
  }
  if (!from) return state
  records.evidence.push(
    event(
      state,
      project,
      "JournalMove",
      "Bijdrage verplaatst",
      JSON.stringify({ from, to, ids: [...moving] }),
    ),
  )
  const issues = validateDomainIntegrity(records)
  if (issues.length) throw Error(issues[0]!.message)
  return normalizeDomainState(records)
}
export type ContributionKind =
  "action" | "update" | "decision" | "decision_request" | "document"
export function contribute(
  state: State,
  project: UUID | undefined,
  target: UUID,
  kind: ContributionKind,
  text: string,
  data: {
    actor?: UUID | undefined
    deadline?: LocalDate | undefined
    priority: Priority
    reference: string
    photo: string
    journalKindId?: UUID | undefined
    agendaItemId?: UUID | undefined
    current: boolean
  },
) {
  const context = {
    objectType: target === project ? ("Project" as const) : ("Topic" as const),
    objectId: target,
  }
  checkJournalKind(state, kind, data.journalKindId)
  const agenda = data.agendaItemId
    ? state.indices.agendaItemById.get(data.agendaItemId)
    : undefined
  const date =
    (agenda && state.indices.meetingById.get(agenda.meetingId)?.date) ??
    (todayAsLocalDate() as LocalDate)
  if (project && !state.indices.projectById.get(project)?.audit.active)
    throw Error("Project niet gevonden.")
  if (!project && !agenda) throw Error("Geen project of overleg gekozen.")
  const topic = state.indices.topicById.get(target)
  if (
    target !== project &&
    (!topic?.audit.active ||
      (!agenda && topic.status !== "Open") ||
      topic.projectId !== project)
  )
    throw Error("Kies een open topic.")
  const actor = data.actor ?? state.records.config[0]?.currentActorId
  if (!text.trim()) throw Error("Vul een omschrijving in.")
  const files = new EvidenceManagementService()
  if (kind === "document" && !data.reference.trim() && !data.photo)
    throw Error("Kies een foto of geef een verwijzing op.")
  if (kind === "action" && !actor) throw Error("Kies een eigenaar.")
  const result =
    kind === "action"
      ? new ActionManagementService().createAction(state, {
          ...context,
          title: text,
          ownerActorId: actor!,
          priority: data.priority,
          status: "Open",
          ...(data.deadline ? { deadline: data.deadline } : {}),
        })
      : kind === "decision_request"
        ? new ProjectJournalService().addDecisionRequest(
            state,
            project,
            context.objectType,
            target,
            text,
            data.actor ? [data.actor] : [],
            data.deadline,
          )
        : kind === "document"
          ? files.save(state, {
              ...context,
              type: "Document",
              title: text,
              urlOrReference: data.reference,
              date,
            })
          : new UpdateManagementService().addUpdate(state, {
              ...context,
              text,
              date,
              type: kind === "decision" ? "Beslissing" : "Update",
              ...(actor ? { authorActorId: actor } : {}),
              ...(data.current ? { makeCurrent: true } : {}),
            })
  let created = result.state
  if (data.journalKindId) {
    const records = structuredClone(created.records)
    const collection =
      kind === "action"
        ? records.actions
        : kind === "decision_request"
          ? records.evidence
          : records.updates
    collection.find((r) => r.id === result.record!.id)!.journalKindId =
      data.journalKindId
    created = normalizeDomainState(records)
  }
  const linked = data.agendaItemId
    ? new ProjectJournalService().linkMeetingContribution(
        created,
        data.agendaItemId,
        result.record!.id,
        "Bijdrage toegevoegd",
      ).state
    : created
  if (!data.photo) return linked
  if (
    !/^data:image\/jpeg;base64,[a-zA-Z0-9+/]+=*$/.test(data.photo) ||
    data.photo.length > 1600000
  )
    throw Error("Ongeldige of te grote foto.")
  return files.save(linked, {
    objectType:
      kind === "action"
        ? "Action"
        : kind === "decision_request" || kind === "document"
          ? "Evidence"
          : "Update",
    objectId: result.record!.id,
    title: "Foto · " + text.slice(0, 80),
    type: "JournalPhoto",
    description: data.photo,
    date,
  }).state
}
