import type { UUID, DateTime, Project, Topic } from "../../domain"
import { isProjectClosed } from "../queries/portfolio-query"
import {
  normalizeDomainState,
  type NormalizedDomainState as State,
} from "./domain-state"
import { validateDomainIntegrity } from "./domain-integrity"
import { cloneDomainCollections } from "./semantic-comparison"
import { ProjectManagementService } from "./project-management-service"
import { ProjectJournalService } from "./project-journal-service"

type Conversion =
  | { kind: "promote"; topicId: UUID; code: string; chapterId: UUID }
  | { kind: "merge"; projectId: UUID; destination: UUID }
export function conversionTarget(state: State, id: UUID) {
  const marker = state.records.evidence.find(
    (e) =>
      e.type === "ProjectToTopic" &&
      e.audit.active &&
      e.objectType === "Project" &&
      e.objectId === id,
  )
  if (!marker?.description) return undefined
  try {
    const data = JSON.parse(marker.description)
    return state.indices.topicById.get(data.topicId)
  } catch {
    return undefined
  }
}
function active(state: State, id: UUID | undefined): Project {
  const p = id && state.indices.projectById.get(id)
  if (
    !p?.audit.active ||
    isProjectClosed(p.status) ||
    conversionTarget(state, p.id)
  )
    throw Error("Kies een actief project.")
  return p
}

// Prepare an isolated candidate. Only the reviewed state is committed by the caller.
export function prepareConversion(state: State, input: Conversion) {
  const actor = state.records.config[0]?.currentActorId
  if (!actor || !state.indices.actorById.get(actor)?.active)
    throw Error("Kies eerst een actieve gebruiker.")
  const now = new Date().toISOString() as DateTime
  const audit = { updatedAt: now, updatedByActorId: actor }
  const merge = input.kind === "merge"
  const promoted = !merge
    ? state.indices.topicById.get(input.topicId)
    : undefined
  const source = active(state, merge ? input.projectId : promoted?.projectId)
  if (merge && source.systemInbox)
    throw Error("P-000 blijft beschikbaar voor varia.")
  const original = state.records
  const topics = original.topics
    .filter(
      (t) => t.projectId === source.id && (merge || t.id === promoted?.id),
    )
    .sort((a, b) => a.order - b.order)
  const ids = new Set(topics.map((t) => t.id))
  let destination: Project
  let general: Topic | undefined
  let candidate: State
  if (merge) {
    destination = active(state, input.destination)
    if (destination.id === source.id || destination.systemInbox)
      throw Error("Kies een ander regulier project.")
    if (
      [
        original.projectPhases,
        original.resourceAssignments,
        original.milestones,
      ].some((xs) => xs.some((x) => x.projectId === source.id)) ||
      original.planning.some((x) => x.projectId === source.id && !x.topicId)
    )
      throw Error(
        "Dit project heeft eigen planning of capaciteit. Verplaats die eerst afzonderlijk.",
      )
    if (original.budgets.some((x) => x.projectId === source.id && !x.topicId))
      throw Error(
        "Dit project bevat historische financiële gegevens zonder topic. Bewaar het als afzonderlijk project.",
      )
    if (
      original.meetings.some(
        (m) =>
          m.audit.active &&
          m.status === "Concept" &&
          m.scopeType === "Project" &&
          m.scopeId === source.id,
      )
    )
      throw Error("Rond eerst de projectgebonden conceptoverleggen af.")
    const result = new ProjectJournalService().createTopic(
      state,
      destination.id,
      topics.some((t) => t.title === source.title)
        ? "Algemeen · " + source.title
        : source.title,
    )
    general = result.record!
    candidate = result.state
  } else {
    if (
      !promoted?.audit.active ||
      promoted.status !== "Open" ||
      promoted.parentType !== "Project"
    )
      throw Error("Kies een open projecttopic.")
    if (
      !original.chapters.some(
        (c) => c.id === input.chapterId && c.audit.active && c.code !== "H-000",
      )
    )
      throw Error("Kies een actief hoofdstuk voor het nieuwe project.")
    if (
      !input.code.trim() ||
      input.code.trim().toUpperCase() === "P-000" ||
      original.projects.some(
        (p) => p.code.toUpperCase() === input.code.trim().toUpperCase(),
      )
    )
      throw Error("Kies een vrije projectcode.")
    const result = new ProjectManagementService().createProject(state, {
      chapterId: input.chapterId,
      ...(source.clusterId && source.chapterId === input.chapterId
        ? { clusterId: source.clusterId }
        : {}),
      code: input.code.trim(),
      title: promoted.title,
      description: promoted.context || promoted.title,
      status: "Voorbereiding",
      phase: "Voorbereiding",
      coordinatorActorId:
        promoted.ownerActorId ?? source.coordinatorActorId ?? actor,
    })
    destination = result.record
    candidate = result.state
  }
  const records = cloneDomainCollections(candidate.records)
  const codes = new Set(
    records.topics
      .filter((t) => t.projectId === destination.id)
      .map((t) => t.code.toLowerCase()),
  )
  let order = Math.max(
    0,
    ...records.topics
      .filter((t) => t.projectId === destination.id)
      .map((t) => t.order),
  )
  const changedCodes: string[] = []
  const byId = new Map(records.topics.map((t) => [t.id, t]))
  let nextFree = 1
  const moved = new Set(ids)
  for (const old of topics) {
    const t = byId.get(old.id)!
    t.projectId = destination.id
    t.order = ++order
    t.audit = { ...t.audit, ...audit }
    if (codes.has(t.code.toLowerCase())) {
      while (codes.has("t-" + String(nextFree).padStart(3, "0"))) nextFree++
      t.code = "T-" + String(nextFree).padStart(3, "0")
      changedCodes.push(old.code + " → " + t.code)
    }
    codes.add(t.code.toLowerCase())
  }
  if (general) {
    const topic = records.topics.find((t) => t.id === general.id)!
    topic.context = source.description || source.title
    topic.ownerActorId = source.coordinatorActorId ?? actor
    if (source.currentUpdateId) topic.currentUpdateId = source.currentUpdateId
    const old = records.projects.find((p) => p.id === source.id)!
    old.status = "Afgesloten"
    old.audit = { ...old.audit, ...audit }
    delete old.currentUpdateId
    for (const a of records.agendaItems)
      if (
        a.objectType === "Project" &&
        a.objectId === source.id &&
        state.indices.meetingById.get(a.meetingId)?.status === "Concept"
      ) {
        a.objectType = "Topic"
        a.objectId = general.id
        a.audit = { ...a.audit, ...audit }
      }
    for (const meeting of records.meetings)
      for (const a of meeting.nextAgenda ?? [])
        if (a.objectType === "Project" && a.objectId === source.id) {
          a.objectType = "Topic"
          a.objectId = general.id
        }
  }
  let contributions = 0
  for (const x of [...records.updates, ...records.actions]) {
    if (general && x.objectType === "Project" && x.objectId === source.id) {
      x.objectType = "Topic"
      x.objectId = general.id
      x.audit = { ...x.audit, ...audit }
    } else if (x.objectType !== "Topic" || !ids.has(x.objectId)) continue
    moved.add(x.id)
    contributions++
  }
  const links = records.evidence.filter(
    (e) => e.type === "DecisionRequest" || e.type === "MeetingLink",
  )
  for (const e of links)
    if (
      e.type === "DecisionRequest" &&
      (moved.has(e.objectId) ||
        (general && e.objectType === "Project" && e.objectId === source.id))
    )
      moved.add(e.id)
  for (const e of links) {
    if (general && e.objectType === "Project" && e.objectId === source.id) {
      e.objectType = "Topic"
      e.objectId = general.id
    } else if (!moved.has(e.objectId)) continue
    if (e.description) {
      let payload
      try {
        payload = JSON.parse(e.description)
      } catch {
        throw Error("Controleer de koppeling bij " + e.title)
      }
      if (payload.projectId === source.id)
        e.description = JSON.stringify({
          ...payload,
          projectId: destination.id,
        })
    }
    e.audit = { ...e.audit, ...audit }
  }
  let planning = 0,
    budgets = 0
  for (const x of [...records.planning, ...records.budgets])
    if (x.topicId && ids.has(x.topicId)) {
      x.projectId = destination.id
      x.audit = { ...x.audit, ...audit }
      if ("kind" in x) planning++
      else budgets++
    }
  const target = general ?? promoted!
  records.evidence.push({
    id: crypto.randomUUID() as UUID,
    objectType: "Project",
    objectId: source.id,
    type: merge ? "ProjectToTopic" : "TopicToProject",
    title: source.code + " → " + destination.code + " · " + target.title,
    description: JSON.stringify({
      topicId: target.id,
      destination: destination.id,
      topics: topics.map((t) => ({ id: t.id, code: t.code })),
      changedCodes,
    }),
    authorActorId: actor,
    audit: { ...audit, active: true, createdByActorId: actor, createdAt: now },
  })
  const issue = validateDomainIntegrity(records)[0]
  if (issue?.code === "data.planning.dependency") {
    const dep = records.planningDependencies.find(
      (x) => x.id === issue.recordId,
    )!
    const label = (id: UUID) =>
      records.planning.find((x) => x.id === id)?.title ?? "onbekend"
    throw Error(
      "De taken ‘" +
        label(dep.predecessorPlanningId) +
        "’ en ‘" +
        label(dep.successorPlanningId) +
        "’ moeten in hetzelfde project blijven. Controleer eerst hun koppeling in Planning.",
    )
  }
  if (issue) throw Error("Omzetting geblokkeerd. " + issue.message)
  return {
    state: normalizeDomainState(records),
    destination,
    topicId: target.id,
    source,
    contributions,
    changedCodes,
    planning,
    budgets,
    topics: topics.length,
  }
}
