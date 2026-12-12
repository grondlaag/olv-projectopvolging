import { z } from "zod"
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
import { ProjectJournalService } from "./project-journal-service"
import { todayAsLocalDate } from "../../utils"

const layoutSchema = z.object({
  order: z.array(z.string().uuid()),
  pins: z.array(z.string().uuid()),
})
export function layout(state: State, project: UUID, ids: UUID[]) {
  const saved = state.records.evidence.find(
    (e) =>
      e.audit.active &&
      e.type === "JournalLayout" &&
      e.objectType === "Project" &&
      e.objectId === project,
  )
  let data
  try {
    data = layoutSchema.parse(JSON.parse(saved?.description ?? "{}"))
  } catch {
    data = { order: [], pins: [] }
  }
  const pins = new Set(data.pins as UUID[])
  const order = [
    ...new Set([
      ...(data.order as UUID[]).filter((id) => ids.includes(id)),
      ...ids,
    ]),
  ].sort((a, b) => Number(pins.has(b)) - Number(pins.has(a)))
  return { order, pins, saved }
}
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
  ids: UUID[],
  id: UUID,
  before: UUID | undefined,
  pin?: boolean,
) {
  const { order, pins, saved } = layout(state, project, ids)
  if (!order.includes(id) || id === before) return state
  const rest = order.filter((x) => x !== id)
  if (pin !== undefined) {
    if (pin) pins.add(id)
    else pins.delete(id)
  } else if (before && pins.has(before)) pins.add(id)
  else pins.delete(id)
  const pos =
    pin !== undefined ? 0 : before ? rest.indexOf(before) : rest.length
  rest.splice(pos < 0 ? rest.length : pos, 0, id)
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
  project: UUID,
  target: UUID,
  kind: ContributionKind,
  text: string,
  data: {
    actor?: UUID | undefined
    deadline?: LocalDate | undefined
    priority: Priority
    reference: string
    photo: string
    current: boolean
  },
) {
  const context = {
    objectType: target === project ? ("Project" as const) : ("Topic" as const),
    objectId: target,
  }
  const date = todayAsLocalDate() as LocalDate
  const topic = state.indices.topicById.get(target)
  if (
    target !== project &&
    (!topic?.audit.active ||
      topic.status !== "Open" ||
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
  if (!data.photo) return result.state
  if (
    !/^data:image\/jpeg;base64,[a-zA-Z0-9+/]+=*$/.test(data.photo) ||
    data.photo.length > 1600000
  )
    throw Error("Ongeldige of te grote foto.")
  return files.save(result.state, {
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
