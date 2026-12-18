import { actorTypeLabel } from "../services/actor-types"
import type { Action, Meeting, Topic, Update, UUID } from "../../domain"
import type { NormalizedDomainState } from "../services"

export type GlobalSearchResultType =
  | "Project"
  | "Cluster"
  | "Topic"
  | "Actuele stand"
  | "Update"
  | "Beslissing"
  | "Actie"
  | "Overleg"
  | "Actor"
  | "Planning"
  | "Mijlpaal"
  | "Bewijs"

export interface GlobalSearchResult {
  id: string
  type: GlobalSearchResultType
  title: string
  context: string
  route: string
  searchableText: string
}

function normalized(value: string): string {
  const lower = value.toLowerCase()
  // De vaste scheiding tussen code en titel (·) blijft gelijk bij NFKD.
  return /[^\p{ASCII}·]/u.test(lower)
    ? lower.normalize("NFKD").replace(/\p{M}/gu, "")
    : lower
}

function topicRoute(topic: Topic): string {
  return topic.projectId
    ? `/projects/${topic.projectId}/topics/${topic.id}`
    : `/clusters/${topic.clusterId}/topics/${topic.id}`
}

function topicContext(state: NormalizedDomainState, topic: Topic): string {
  if (topic.projectId) {
    const project = state.indices.projectById.get(topic.projectId)
    return project ? `${project.code} · ${project.title}` : "Onbekend project"
  }
  const cluster = topic.clusterId
    ? state.indices.clusterById.get(topic.clusterId)
    : undefined
  return cluster ? `${cluster.code} · ${cluster.title}` : "Onbekende cluster"
}

function updateContext(
  state: NormalizedDomainState,
  update: Update,
): Pick<GlobalSearchResult, "route" | "context"> | undefined {
  if (update.objectType === "Topic") {
    const topic = state.indices.topicById.get(update.objectId)
    if (!topic) return undefined
    return {
      route: `${topicRoute(topic)}?entryId=${update.id}`,
      context: topicContext(state, topic),
    }
  }
  if (update.objectType === "Project") {
    const project = state.indices.projectById.get(update.objectId)
    if (!project) return undefined
    return {
      route: `/projects/${project.id}/journal?entryId=${update.id}`,
      context: `${project.code} · ${project.title}`,
    }
  }
  if (update.objectType === "Cluster") {
    const cluster = state.indices.clusterById.get(update.objectId)
    if (!cluster) return undefined
    return {
      route: `/clusters/${cluster.id}`,
      context: `${cluster.code} · ${cluster.title}`,
    }
  }
  if (update.meetingId && state.indices.meetingById.has(update.meetingId)) {
    const meeting = state.indices.meetingById.get(update.meetingId)!
    return { route: `/meetings/${meeting.id}`, context: meeting.title }
  }
  return undefined
}

function actionContext(
  state: NormalizedDomainState,
  action: Action,
): Pick<GlobalSearchResult, "route" | "context"> {
  const route = `/actions?actie=${action.id}`
  if (action.objectType === "Topic") {
    const topic = state.indices.topicById.get(action.objectId)
    if (topic) return { route, context: topicContext(state, topic) }
  }
  if (action.objectType === "Project") {
    const project = state.indices.projectById.get(action.objectId)
    if (project) return { route, context: `${project.code} · ${project.title}` }
  }
  if (action.objectType === "Cluster") {
    const cluster = state.indices.clusterById.get(action.objectId)
    if (cluster) return { route, context: `${cluster.code} · ${cluster.title}` }
  }
  if (action.objectType === "Meeting") {
    const meeting = state.indices.meetingById.get(action.objectId)
    if (meeting) return { route, context: meeting.title }
  }
  return { route, context: "Globale actielijst" }
}

function meetingContext(
  state: NormalizedDomainState,
  meeting: Meeting,
): string {
  if (!meeting.scopeId) return "Portfolio"
  if (meeting.scopeType === "Project") {
    const project = state.indices.projectById.get(meeting.scopeId)
    return project ? `${project.code} · ${project.title}` : "Project"
  }
  if (meeting.scopeType === "Cluster")
    return state.indices.clusterById.get(meeting.scopeId)?.title ?? "Cluster"
  return state.indices.chapterById.get(meeting.scopeId)?.title ?? "Hoofdstuk"
}

function currentUpdateIds(state: NormalizedDomainState): ReadonlySet<UUID> {
  return new Set(
    [
      ...state.records.projects,
      ...state.records.clusters,
      ...state.records.topics,
    ].flatMap((record) =>
      record.currentUpdateId ? [record.currentUpdateId] : [],
    ),
  )
}

export function buildGlobalSearchResults(
  state: NormalizedDomainState,
  rawQuery: string,
  limit = 18,
  preferMeetings = false,
): readonly GlobalSearchResult[] {
  const query = normalized(rawQuery.trim())
  if (query.length < 2) return []
  if (limit <= 0) return []
  const results: GlobalSearchResult[] = []
  const add = (result: GlobalSearchResult) => {
    if (normalized(result.searchableText).includes(query)) results.push(result)
  }
  function addMeetings() {
    for (const meeting of state.records.meetings) {
      if (results.length >= limit) return
      if (!meeting.audit.active) continue
      const context = meetingContext(state, meeting)
      add({
        id: `meeting:${meeting.id}`,
        type: "Overleg",
        title: meeting.title,
        context: `${context} · ${meeting.date}`,
        route: `/meetings/${meeting.id}`,
        searchableText: `${meeting.number ?? ""} ${meeting.title} ${meeting.type} ${meeting.date} ${context}`,
      })
    }
  }
  if (preferMeetings) addMeetings()
  // Veel bijdragen delen dezelfde projectnaam. Houd de cache lokaal bij deze zoekopdracht.
  const contexts = new Map<string, string>()
  function matchesWithContext(text: string, context: string) {
    let suffix = contexts.get(context)
    if (suffix === undefined) {
      suffix = normalized(context)
      contexts.set(context, suffix)
    }
    return (normalized(text) + " " + suffix).includes(query)
  }

  for (const project of state.records.projects) {
    if (results.length >= limit) return results
    if (!project.audit.active) continue
    const chapter = state.indices.chapterById.get(project.chapterId)
    const cluster = project.clusterId
      ? state.indices.clusterById.get(project.clusterId)
      : undefined
    add({
      id: `project:${project.id}`,
      type: "Project",
      title: `${project.code} · ${project.title}`,
      context: `${chapter?.title ?? "Onbekend hoofdstuk"} · ${cluster?.title ?? "Zonder cluster"}`,
      route: `/projects/${project.id}`,
      searchableText: [
        project.code,
        project.title,
        project.description,
        project.site,
        project.location,
        project.department,
        chapter?.title,
        cluster?.title,
      ]
        .filter(Boolean)
        .join(" "),
    })
  }
  for (const cluster of state.records.clusters) {
    if (results.length >= limit) return results
    if (!cluster.audit.active) continue
    add({
      id: `cluster:${cluster.id}`,
      type: "Cluster",
      title: `${cluster.code} · ${cluster.title}`,
      context:
        state.indices.chapterById.get(cluster.chapterId)?.title ??
        "Onbekend hoofdstuk",
      route: `/clusters/${cluster.id}`,
      searchableText: `${cluster.code} ${cluster.title} ${cluster.description}`,
    })
  }
  for (const topic of state.records.topics) {
    if (results.length >= limit) return results
    if (!topic.audit.active) continue
    add({
      id: `topic:${topic.id}`,
      type: "Topic",
      title: `${topic.code} · ${topic.title}`,
      context: topicContext(state, topic),
      route: topicRoute(topic),
      searchableText: `${topic.code} ${topic.code.replace(/^TOP-/i, "T-")} ${topic.title} ${topic.context} ${topic.priority} ${topic.status}`,
    })
  }

  if (results.length >= limit) return results
  const currents = currentUpdateIds(state)
  for (const update of state.records.updates) {
    if (results.length >= limit) return results
    if (!update.audit.active) continue
    const context = updateContext(state, update)
    if (!context) continue
    const type =
      update.type === "Beslissing"
        ? "Beslissing"
        : currents.has(update.id)
          ? "Actuele stand"
          : "Update"
    const text = `${update.type} ${update.text}`
    if (!matchesWithContext(text, context.context)) continue
    results.push({
      id: `update:${update.id}`,
      type,
      title: update.text,
      ...context,
      searchableText: `${text} ${context.context}`,
    })
  }
  for (const action of state.records.actions) {
    if (results.length >= limit) return results
    if (!action.audit.active) continue
    const context = actionContext(state, action)
    const text = `${action.code} ${action.title} ${action.description ?? ""} ${action.status}`
    if (!matchesWithContext(text, context.context)) continue
    results.push({
      id: `action:${action.id}`,
      type: "Actie",
      title: `${action.code} · ${action.title}`,
      ...context,
      searchableText: `${text} ${context.context}`,
    })
  }
  if (!preferMeetings) addMeetings()
  for (const actor of state.records.actors) {
    if (results.length >= limit) return results
    const typeLabel = actorTypeLabel(state.records, actor.type)
    add({
      id: `actor:${actor.id}`,
      type: "Actor",
      title: actor.displayName,
      context: `${actor.organization ?? typeLabel} · ${actor.active ? "Actief" : "Inactief"}`,
      route: `/dashboard?record=actor:${actor.id}`,
      searchableText: `${actor.displayName} ${actor.organization ?? ""} ${actor.role ?? ""} ${actor.email ?? ""} ${typeLabel}`,
    })
  }
  if (results.length >= limit) return results
  for (const item of [
    ...state.records.planning,
    ...state.records.projectPhases,
    ...state.records.milestones,
  ]) {
    if (results.length >= limit) return results
    if (!item.audit.active) continue
    const project = state.indices.projectById.get(item.projectId)
    const title = "title" in item ? item.title : item.name
    const context = project
      ? `${project.code} · ${project.title}`
      : "Projectplanning"
    const text = `${title} ${item.status}`
    if (!matchesWithContext(text, context)) continue
    results.push({
      id: `planning:${item.id}`,
      type:
        "date" in item || ("isMilestone" in item && item.isMilestone)
          ? "Mijlpaal"
          : "Planning",
      title,
      context,
      route: `/planning?project=${item.projectId}&inspect=${item.id}`,
      searchableText: `${text} ${context}`,
    })
  }
  for (const evidence of state.records.evidence) {
    if (results.length >= limit) return results
    if (!evidence.audit.active || !evidence.urlOrReference) continue
    add({
      id: `evidence:${evidence.id}`,
      type: "Bewijs",
      title: evidence.title,
      context: evidence.type,
      route: `/dashboard?record=evidence:${evidence.id}`,
      searchableText: `${evidence.title} ${evidence.description ?? ""} ${evidence.urlOrReference}`,
    })
  }
  return results
}
