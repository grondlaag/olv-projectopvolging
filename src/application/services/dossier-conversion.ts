import type { UUID, DateTime, Project, Topic } from "../../domain"
import { isProjectClosed } from "../queries/portfolio-query"
import {
  normalizeDomainState,
  type NormalizedDomainState as State,
} from "./domain-state"
import { validateDomainIntegrity } from "./domain-integrity"
import { cloneDomainCollections } from "./semantic-comparison"
import { ProjectManagementService } from "./project-management-service"
import { projectFields } from "./project-fields"
import { ProjectJournalService } from "./project-journal-service"

type Conversion =
  | { kind: "promote"; topicId: UUID; code: string; chapterId: UUID }
  | { kind: "merge"; projectId: UUID; destination: UUID; combine?: boolean }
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
  const combine = merge && input.combine === true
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
    if (combine) {
      candidate = state
    } else {
      const result = new ProjectJournalService().createTopic(
        state,
        destination.id,
        topics.some((t) => t.title === source.title)
          ? "Algemeen · " + source.title
          : source.title,
      )
      general = result.record!
      candidate = result.state
    }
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
  let agendaLinks = 0
  if (merge) {
    if (general) {
      const topic = records.topics.find((t) => t.id === general.id)!
      topic.context = source.description || source.title
      topic.ownerActorId = source.coordinatorActorId ?? actor
      if (source.currentUpdateId) topic.currentUpdateId = source.currentUpdateId
    } else {
      const kept = records.projects.find((p) => p.id === destination.id)!
      if (!kept.currentUpdateId && source.currentUpdateId)
        kept.currentUpdateId = source.currentUpdateId
      kept.audit = { ...kept.audit, ...audit }
    }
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
        agendaLinks++
        a.objectType = general ? "Topic" : "Project"
        a.objectId = general?.id ?? destination.id
        a.audit = { ...a.audit, ...audit }
      }
    for (const meeting of records.meetings)
      for (const a of meeting.nextAgenda ?? [])
        if (a.objectType === "Project" && a.objectId === source.id) {
          agendaLinks++
          a.objectType = general ? "Topic" : "Project"
          a.objectId = general?.id ?? destination.id
        }
  }
  let contributions = 0
  for (const x of [...records.updates, ...records.actions]) {
    if (merge && x.objectType === "Project" && x.objectId === source.id) {
      x.objectType = general ? "Topic" : "Project"
      x.objectId = general?.id ?? destination.id
      x.audit = { ...x.audit, ...audit }
    } else if (x.objectType !== "Topic" || !ids.has(x.objectId)) continue
    moved.add(x.id)
    contributions++
  }
  if (combine) {
    for (const e of records.evidence) {
      if (e.objectType !== "Project" || e.objectId !== source.id) continue
      if (
        e.type === "ProjectToTopic" ||
        e.type === "TopicToProject" ||
        e.type === "ProjectMerge"
      )
        continue
      e.objectId = destination.id
      e.audit = { ...e.audit, ...audit }
      moved.add(e.id)
    }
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
    } else if (!moved.has(e.objectId) && !moved.has(e.id)) continue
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
  const target = general ?? promoted ?? destination
  records.evidence.push({
    id: crypto.randomUUID() as UUID,
    objectType: "Project",
    objectId: source.id,
    type: combine
      ? "ProjectMerge"
      : merge
        ? "ProjectToTopic"
        : "TopicToProject",
    title: source.code + " → " + destination.code + " · " + target.title,
    description: JSON.stringify({
      ...(!combine ? { topicId: target.id } : {}),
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
  const differences: string[] = []
  if (combine) {
    if (source.status !== destination.status) differences.push("Status")
    if (
      (source.clusterId ?? source.chapterId) !==
      (destination.clusterId ?? destination.chapterId)
    )
      differences.push("Groep")
    if (source.currentUpdateId !== destination.currentUpdateId)
      differences.push("Actuele stand")
    for (const field of projectFields(original)) {
      const read = (project: Project) =>
        field.native ? project[field.native] : project.customFields?.[field.key]
      if (JSON.stringify(read(source)) !== JSON.stringify(read(destination)))
        differences.push(field.name)
    }
  }
  return {
    state: normalizeDomainState(records),
    differences,
    agendaLinks,
    destination,
    topicId: target.id,
    combine,
    source,
    contributions,
    changedCodes,
    planning,
    budgets,
    topics: topics.length,
  }
}

// Resolve markers written by both the first and the current merge flow.
export function mergedInto(state: State, id: UUID) {
  const markers = state.records.evidence.filter(
    (e) =>
      e.type === "ProjectMerge" &&
      e.audit.active &&
      e.objectType === "Project" &&
      e.objectId === id,
  )
  const marker = markers[0]
  if (!marker || markers.length !== 1) return
  try {
    const payload = JSON.parse(marker.description ?? "")
    const destination = state.indices.projectById.get(payload.destination)
    if (
      destination?.audit.active &&
      destination.id !== id &&
      !payload.archivedSource
    )
      return { marker, destination, payload }
  } catch {
    return
  }
}

export function deleteEmptyProject(state: State, id: UUID) {
  const p = state.indices.projectById.get(id)
  if (!p || p.systemInbox) throw Error("Dit dossier is beschermd.")
  const records = cloneDomainCollections(state.records)
  const merge = isProjectClosed(p.status) ? mergedInto(state, id) : undefined
  records.projects = records.projects.filter((x) => x.id !== id)
  // Group history belongs to the old identity. Never reopen it on the target.
  const history = records.projectClusterHistory.filter(
    (h) => h.projectId === id,
  )
  if (merge) {
    records.projectClusterHistory = records.projectClusterHistory.filter(
      (h) => h.projectId !== id,
    )
    records.evidence = records.evidence.filter((e) => e.id !== merge.marker.id)
  }
  const labels: Record<string, string> = {
    projects: "projecten",
    topics: "topics",
    actions: "acties",
    planning: "planningsregels",
    projectClusterHistory: "groepshistoriek",
    updates: "bijdragen",
    evidence: "documenten of verwijzingen",
    meetings: "overleggen",
    agendaItems: "agendapunten",
    reports: "verslagen",
    reportItems: "verslagregels",
    projectPhases: "fasen",
    resourceAssignments: "toewijzingen",
    milestones: "mijlpalen",
    budgets: "historische bedragen",
    log: "logboek",
    actionHistory: "actiehistoriek",
    config: "instellingen",
  }
  const blockers = Object.entries(records).flatMap(([key, rows]) => {
    const count = rows.filter((row: unknown) =>
      JSON.stringify(row).includes(id),
    ).length
    return count ? [count + " × " + (labels[key] ?? key)] : []
  })
  if (blockers.length)
    throw Error(
      "Verwijderen geblokkeerd door " +
        blockers.join(", ") +
        ". De gekoppelde gegevens blijven behouden.",
    )
  if (merge)
    records.evidence.push({
      ...merge.marker,
      objectId: merge.destination.id,
      description: JSON.stringify({
        ...merge.payload,
        archivedSource: { project: p, history },
      }),
    })
  const issue = validateDomainIntegrity(records)[0]
  if (issue) throw Error(issue.message)
  return normalizeDomainState(records)
}
