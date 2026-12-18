import { earlierMeetings } from "./meeting-series"
import { formatLocalDate, todayAsLocalDate } from "../../utils"
import {
  isAgendaObjectInMeetingScope,
  type Action,
  type Actor,
  type AgendaItem,
  type AgendaObjectType,
  type Chapter,
  type Cluster,
  type Meeting,
  type MeetingParticipant,
  type MeetingScopeReferences,
  type MeetingScopeType,
  type MeetingStatus,
  type Project,
  type Report,
  type ReportItem,
  type Topic,
  type Update,
  type UUID,
} from "../../domain"
import { agendaLinksForObject } from "./project-journal-query"
import type { NormalizedDomainState } from "../services"
import {
  buildActionListItems,
  groupActionListItemsByOwner,
  isActionOverdue,
  isActionOpen,
  type ActionOwnerGroup,
} from "./action-query"

export interface MeetingFilters {
  search: string
  type: string
  scopeType: "" | MeetingScopeType
  status: "" | MeetingStatus
  dateFrom: string
  dateTo: string
}

export const defaultMeetingFilters: MeetingFilters = {
  search: "",
  type: "",
  scopeType: "",
  status: "",
  dateFrom: "",
  dateTo: "",
}

export interface MeetingListItem {
  meeting: Meeting
  scopeLabel: string
  chair?: Actor
  participantCount: number
  agendaCount: number
  reportCount: number
}

export interface AgendaSuggestion {
  objectType: Extract<AgendaObjectType, "Project" | "Topic">
  objectId: UUID
  title: string
  reason: string
  context?: string
  priority: number
  tone: "attention" | "neutral"
}

export interface AgendaMeetingLink {
  meeting: Meeting
  agendaItem: AgendaItem
}

export interface AgendaSchedulingModel {
  series: readonly Meeting[]
  availableMeetings: readonly Meeting[]
  scheduledMeetings: readonly AgendaMeetingLink[]
  extendable: ReadonlySet<UUID>
}

export interface MeetingParticipantView {
  participant: MeetingParticipant
  actor?: Actor
}

export interface MeetingDetailModel {
  meeting: Meeting
  scopeLabel: string
  chair?: Actor
  reporter?: Actor
  participants: readonly MeetingParticipantView[]
  agenda: readonly AgendaItem[]
  updates: readonly Update[]
  decisions: readonly Update[]
  actions: readonly Action[]
  actionAgenda: ReadonlyMap<UUID, AgendaItem>
  followUpGroups: readonly ActionOwnerGroup[]
  actionOwnerGroups: readonly ActionOwnerGroup[]
  reports: readonly Report[]
  selectedReport?: Report
  selectedReportItems: readonly ReportItem[]
  suggestions: readonly AgendaSuggestion[]
  agendaGroups: readonly MeetingAgendaGroup[]
}

export interface MeetingAgendaGroup {
  id: string
  chapter?: Chapter
  cluster?: Cluster
  project?: Project
  label: string
  items: readonly AgendaItem[]
  legacy: boolean
}

export interface AgendaItemContextModel {
  item: AgendaItem
  chapter?: Chapter
  cluster?: Cluster
  project?: Project
  topic?: Topic
  currentUpdate?: Update
  updates: readonly Update[]
  decisions: readonly Update[]
  actions: readonly Action[]
  meetings: readonly Meeting[]
}

function references(state: NormalizedDomainState): MeetingScopeReferences {
  return {
    chapterIds: new Set(state.records.chapters.map((item) => item.id)),
    clustersById: state.indices.clusterById,
    projectsById: state.indices.projectById,
    topicsById: state.indices.topicById,
    actionsById: state.indices.actionById,
  }
}

export function meetingScopeLabel(
  state: NormalizedDomainState,
  meeting: Pick<Meeting, "scopeType" | "scopeId">,
): string {
  if (meeting.scopeType === "Portfolio") return "Volledig portfolio"
  if (!meeting.scopeId) return "Onbekende scope"
  if (meeting.scopeType === "Hoofdstuk") {
    const chapter = state.indices.chapterById.get(meeting.scopeId)
    return chapter ? `${chapter.code} · ${chapter.title}` : "Onbekend hoofdstuk"
  }
  if (meeting.scopeType === "Cluster") {
    const cluster = state.indices.clusterById.get(meeting.scopeId)
    return cluster ? `${cluster.code} · ${cluster.title}` : "Onbekende cluster"
  }
  const project = state.indices.projectById.get(meeting.scopeId)
  return project ? `${project.code} · ${project.title}` : "Onbekend project"
}

export function buildMeetingListItems(
  state: NormalizedDomainState,
  archived = false,
): readonly MeetingListItem[] {
  return state.records.meetings
    .filter((meeting) => meeting.audit.active !== archived)
    .map((meeting) => {
      const chair = meeting.chairActorId
        ? state.indices.actorById.get(meeting.chairActorId)
        : undefined
      return {
        meeting,
        scopeLabel: meetingScopeLabel(state, meeting),
        ...(chair ? { chair } : {}),
        participantCount:
          state.indices.meetingParticipantsByMeeting.get(meeting.id)?.length ??
          0,
        agendaCount:
          state.indices.agendaItemsByMeeting.get(meeting.id)?.length ?? 0,
        reportCount:
          state.indices.reportsByMeeting.get(meeting.id)?.length ?? 0,
      }
    })
    .sort(
      (left, right) =>
        right.meeting.date.localeCompare(left.meeting.date) ||
        left.meeting.title.localeCompare(right.meeting.title, "nl"),
    )
}

export function filterMeetingListItems(
  items: readonly MeetingListItem[],
  filters: MeetingFilters,
): readonly MeetingListItem[] {
  const search = filters.search.trim().toLocaleLowerCase("nl")
  return items.filter((item) => {
    if (filters.type && item.meeting.type !== filters.type) return false
    if (filters.scopeType && item.meeting.scopeType !== filters.scopeType)
      return false
    if (filters.status && item.meeting.status !== filters.status) return false
    if (filters.dateFrom && item.meeting.date < filters.dateFrom) return false
    if (filters.dateTo && item.meeting.date > filters.dateTo) return false
    if (!search) return true
    return [
      item.meeting.number,
      item.meeting.title,
      item.meeting.type,
      item.scopeLabel,
      item.chair?.displayName,
    ]
      .filter(Boolean)
      .join(" ")
      .toLocaleLowerCase("nl")
      .includes(search)
  })
}

function topicSuggestion(topic: Topic): AgendaSuggestion {
  return {
    objectType: "Topic",
    objectId: topic.id,
    title: `${topic.code} · ${topic.title}`,
    reason:
      topic.priority === "Kritiek"
        ? "Kritiek open topic"
        : "Open topic voor opvolging",
    priority: topic.priority === "Kritiek" ? 3 : 0,
    tone: topic.priority === "Kritiek" ? "attention" : "neutral",
  }
}

export function buildAgendaSuggestions(
  state: NormalizedDomainState,
  meeting: Meeting,
  today: string,
): readonly AgendaSuggestion[] {
  const scopeReferences = references(state)
  const excluded = new Set([
    ...(meeting.ignoreActions ?? []),
    ...(meeting.followActions ?? []),
  ])
  const existing = new Set(
    (state.indices.agendaItemsByMeeting.get(meeting.id) ?? []).flatMap(
      (item) =>
        item.audit.active && item.objectType && item.objectId
          ? [`${item.objectType}:${item.objectId}`]
          : [],
    ),
  )
  const topicSuggestions = state.records.topics
    .filter(
      (topic) =>
        topic.audit.active &&
        topic.status === "Open" &&
        isAgendaObjectInMeetingScope(
          meeting,
          "Topic",
          topic.id,
          scopeReferences,
        ) &&
        !existing.has(`Topic:${topic.id}`),
    )
    .map(topicSuggestion)
  const actionSuggestions: AgendaSuggestion[] = []
  for (const action of state.records.actions) {
    const { objectType, objectId } = action
    const overdue = isActionOverdue(action, today)
    if (
      !isActionOpen(action) ||
      (objectType !== "Project" && objectType !== "Topic") ||
      (!overdue && action.status !== "Wacht op beslissing") ||
      excluded.has(action.id) ||
      action.sourceMeetingId === meeting.id ||
      existing.has("Action:" + action.id) ||
      existing.has(objectType + ":" + objectId) ||
      !isAgendaObjectInMeetingScope(
        meeting,
        objectType,
        objectId,
        scopeReferences,
      )
    )
      continue
    const target =
      objectType === "Project"
        ? state.indices.projectById.get(objectId)
        : state.indices.topicById.get(objectId)
    if (!target?.audit.active) continue
    actionSuggestions.push({
      objectType,
      objectId,
      title: target.code + " · " + target.title,
      reason: overdue ? "Achterstallige actie" : "Wacht op beslissing",
      priority: overdue ? 2 : 1,
      tone: "attention",
    })
  }
  const uniqueSuggestions = new Map<string, AgendaSuggestion>()
  for (const suggestion of [...topicSuggestions, ...actionSuggestions]) {
    const key = `${suggestion.objectType}:${suggestion.objectId}`
    const current = uniqueSuggestions.get(key)
    if (current && current.priority >= suggestion.priority) continue
    if (suggestion.objectType === "Topic") {
      const topic = state.indices.topicById.get(suggestion.objectId)
      const parent = topic?.projectId
        ? state.indices.projectById.get(topic.projectId)
        : topic?.clusterId
          ? state.indices.clusterById.get(topic.clusterId)
          : undefined
      if (parent) suggestion.context = parent.code + " · " + parent.title
    }
    uniqueSuggestions.set(key, suggestion)
  }
  return [...uniqueSuggestions.values()].sort(
    (left, right) =>
      right.priority - left.priority ||
      left.title.localeCompare(right.title, "nl"),
  )
}

function agendaItemRelations(
  state: NormalizedDomainState,
  item: AgendaItem,
): {
  chapter?: Chapter
  cluster?: Cluster
  project?: Project
  topic?: Topic
} {
  const action =
    item.objectType === "Action" && item.objectId
      ? state.indices.actionById.get(item.objectId)
      : undefined
  const topic =
    item.objectType === "Topic" && item.objectId
      ? state.indices.topicById.get(item.objectId)
      : action?.objectType === "Topic"
        ? state.indices.topicById.get(action.objectId)
        : undefined
  const project =
    item.objectType === "Project" && item.objectId
      ? state.indices.projectById.get(item.objectId)
      : action?.objectType === "Project"
        ? state.indices.projectById.get(action.objectId)
        : topic?.projectId
          ? state.indices.projectById.get(topic.projectId)
          : undefined
  const cluster =
    action?.objectType === "Cluster"
      ? state.indices.clusterById.get(action.objectId)
      : project?.clusterId
        ? state.indices.clusterById.get(project.clusterId)
        : topic?.clusterId
          ? state.indices.clusterById.get(topic.clusterId)
          : undefined
  const chapterId = project?.chapterId ?? cluster?.chapterId
  const chapter = chapterId
    ? state.indices.chapterById.get(chapterId)
    : undefined
  return {
    ...(chapter ? { chapter } : {}),
    ...(cluster ? { cluster } : {}),
    ...(project ? { project } : {}),
    ...(topic ? { topic } : {}),
  }
}

export function buildMeetingAgendaGroups(
  state: NormalizedDomainState,
  agenda: readonly AgendaItem[],
): readonly MeetingAgendaGroup[] {
  const groups: (Omit<MeetingAgendaGroup, "items"> & {
    items: AgendaItem[]
  })[] = []
  let previousKey = ""
  for (const item of [...agenda].sort((a, b) => a.order - b.order)) {
    const relations = agendaItemRelations(state, item)
    const legacy =
      (!relations.project &&
        !relations.topic?.clusterId &&
        item.objectType !== "Action") ||
      (item.objectType !== "Project" &&
        item.objectType !== "Topic" &&
        item.objectType !== "Action")
    const id = legacy
      ? "legacy"
      : `${relations.chapter?.id ?? "no-chapter"}:${relations.cluster?.id ?? "no-cluster"}:${relations.project?.id ?? "cluster-topics"}`
    const current = groups.at(-1)
    if (current && previousKey === id) {
      current.items.push(item)
      continue
    }
    previousKey = id
    groups.push({
      id: `${id}:${item.id}`,
      ...relations,
      label: legacy
        ? "Historische agendapunten zonder geldige bron"
        : (relations.project?.title ??
          (item.objectType === "Action" ? "Acties" : "Clustertopics")),
      items: [item],
      legacy,
    })
  }
  return groups
}

/** Group consecutive runs at each level without changing the agenda order. */
export function buildMeetingAgendaHierarchy(
  groups: readonly MeetingAgendaGroup[],
) {
  const chapters: {
    id: string
    chapter?: Chapter
    clusters: { id: string; cluster?: Cluster; groups: MeetingAgendaGroup[] }[]
  }[] = []
  for (const group of groups) {
    let chapter = chapters.at(-1)
    if (!chapter || chapter.chapter?.id !== group.chapter?.id) {
      chapter = {
        id: group.id,
        ...(group.chapter ? { chapter: group.chapter } : {}),
        clusters: [],
      }
      chapters.push(chapter)
    }
    let cluster = chapter.clusters.at(-1)
    if (!cluster || cluster.cluster?.id !== group.cluster?.id) {
      cluster = {
        id: group.id,
        ...(group.cluster ? { cluster: group.cluster } : {}),
        groups: [],
      }
      chapter.clusters.push(cluster)
    }
    cluster.groups.push(group)
  }
  return chapters
}

export function buildAgendaItemContext(
  state: NormalizedDomainState,
  item: AgendaItem,
): AgendaItemContextModel {
  const relations = agendaItemRelations(state, item)
  const key =
    item.objectType && item.objectId
      ? `${item.objectType}:${item.objectId}`
      : `Meeting:${item.meetingId}`
  const contributions = [
    ...(state.indices.updatesByObject.get(key) ?? []),
  ].filter((entry) => entry.audit.active)
  const actions = [...(state.indices.actionsByObject.get(key) ?? [])].filter(
    (entry) => entry.audit.active,
  )
  const seenMeetings = new Set<UUID>()
  const meetings = (
    item.objectType && item.objectId
      ? (state.indices.agendaItemsByObject.get(key) ?? [])
      : []
  )
    .flatMap((agendaItem) => {
      const meeting = state.indices.meetingById.get(agendaItem.meetingId)
      if (!meeting?.audit.active || seenMeetings.has(meeting.id)) return []
      seenMeetings.add(meeting.id)
      return [meeting]
    })
    .sort((left, right) => right.date.localeCompare(left.date))
  const source = relations.topic ?? relations.project
  const currentUpdate = source?.currentUpdateId
    ? state.indices.updateById.get(source.currentUpdateId)
    : undefined
  return {
    item,
    ...relations,
    ...(currentUpdate?.audit.active ? { currentUpdate } : {}),
    updates: contributions.filter((entry) => entry.type !== "Beslissing"),
    decisions: contributions.filter((entry) => entry.type === "Beslissing"),
    actions,
    meetings,
  }
}

// Only finalized reviews clear a version from later meetings in the same chain.
export function previousMinutes(
  state: NormalizedDomainState,
  meeting: Meeting,
) {
  const reviewed = new Set<UUID>()
  const result: { meeting: Meeting; report: Report; items: ReportItem[] }[] = []
  for (const earlier of earlierMeetings(state, meeting)) {
    const reports = state.indices.reportsByMeeting.get(earlier.id) ?? []
    const latest = reports
      .filter((r) => r.audit.active && r.status !== "Concept")
      .sort((a, b) => b.version - a.version)[0]
    if (latest) {
      for (const check of earlier.reviews ?? [])
        if (check.decision.startsWith("Goedgekeurd"))
          reviewed.add(check.reportId)
      for (const report of reports) {
        if (report.status === "Concept" || !report.audit.active) continue
        const recorded = meeting.reviews?.some((x) => x.reportId === report.id)
        if (!recorded && (report !== latest || reviewed.has(report.id)))
          continue
        const items = [
          ...(state.indices.reportItemsByReport.get(report.id) ?? []),
        ].sort((a, b) => a.order - b.order)
        result.push({ meeting: earlier, report, items })
      }
    }
  }
  return result.reverse()
}

function actionsForAgenda(
  state: NormalizedDomainState,
  meeting: Meeting,
  agenda: readonly AgendaItem[],
  includeClosed = false,
) {
  const ignored = new Set(meeting.ignoreActions)
  const open = new Map<UUID, Action>()
  function add(action?: Action) {
    if (
      action?.audit.active &&
      !ignored.has(action.id) &&
      (includeClosed || isActionOpen(action))
    )
      open.set(action.id, action)
  }
  function includeSource(key: string) {
    for (const action of state.indices.actionsByObject.get(key) ?? [])
      add(action)
  }
  for (const id of meeting.followActions ?? [])
    add(state.indices.actionById.get(id))
  includeSource("Meeting:" + meeting.id)
  for (const item of agenda) {
    if (!item.audit.active || !item.objectId) continue
    if (item.objectType === "Action")
      add(state.indices.actionById.get(item.objectId))
    else includeSource(item.objectType + ":" + item.objectId)
    if (item.objectType === "Project") {
      for (const topic of state.indices.topicsByProject.get(item.objectId) ??
        [])
        if (topic.audit.active) includeSource("Topic:" + topic.id)
    }
  }
  const visited = new Set<UUID>()
  let source: UUID | undefined = meeting.id
  while (source && !visited.has(source)) {
    visited.add(source)
    for (const action of state.indices.actionsByMeeting.get(source) ?? [])
      add(action)
    source = state.indices.meetingById.get(source)?.sourceMeetingId
  }
  return [...open.values()]
}

// One membership rule for the agenda, personal work and the action register.
// Keep the first date for a personal row, but index every matching meeting.
export function upcomingActionMeetings(
  state: NormalizedDomainState,
  today: string,
) {
  const drafts = state.records.meetings
    .filter((m) => m.audit.active && m.status === "Concept")
    .sort((a, b) => a.date.localeCompare(b.date))
  const meetings = drafts.filter((m) => !m.endedAt && m.date >= today)
  const past = drafts.filter((m) => m.endedAt || m.date < today).reverse()
  const selectableMeetings = [...meetings, ...past]
  const nextByAction = new Map<UUID, Meeting>()
  const actionIdsByMeeting = new Map<UUID, Set<UUID>>()
  for (const meeting of selectableMeetings) {
    const agenda = state.indices.agendaItemsByMeeting.get(meeting.id) ?? []
    const ids = new Set<UUID>()
    for (const action of actionsForAgenda(state, meeting, agenda)) {
      ids.add(action.id)
      if (
        !meeting.endedAt &&
        meeting.date >= today &&
        !nextByAction.has(action.id)
      )
        nextByAction.set(action.id, meeting)
    }
    actionIdsByMeeting.set(meeting.id, ids)
  }
  return { meetings, selectableMeetings, nextByAction, actionIdsByMeeting }
}

export function meetingFollowUp(
  state: NormalizedDomainState,
  meeting: Meeting,
  agenda: readonly AgendaItem[],
) {
  const actions = actionsForAgenda(state, meeting, agenda)
  const ignored = new Set(meeting.ignoreActions)
  const actionAgenda = new Map<UUID, AgendaItem>()
  for (const item of agenda)
    if (item.objectType === "Action" && item.objectId)
      actionAgenda.set(item.objectId, item)
  const selected = new Set(actions.map((a) => a.id))
  const subjects = agenda.filter(
    (item) =>
      item.objectType !== "Action" ||
      !item.objectId ||
      (!selected.has(item.objectId) && !ignored.has(item.objectId)),
  )
  return {
    actionAgenda,
    groups: groupActionListItemsByOwner(buildActionListItems(state, actions)),
    subjects: subjects.map((item, index) =>
      item.order === index + 1 ? item : { ...item, order: index + 1 },
    ),
  }
}

// Older reports can contain the same action as a journal entry and as a follow-up.
// Only use stored snapshots, even if the owner has since changed.
function reportDisplayItems(items: ReportItem[]) {
  const grouped = new Set(
    items.flatMap((item) =>
      item.section === "Acties" && item.entryId ? [item.entryId] : [],
    ),
  )
  return items.filter(
    (item) =>
      !(
        item.section === "Journaal" &&
        item.contentType === "Actie" &&
        item.entryId &&
        grouped.has(item.entryId)
      ),
  )
}

export function buildMeetingDetailModel(
  state: NormalizedDomainState,
  meetingId: UUID,
  today: string,
  reportVersion?: number,
): MeetingDetailModel | undefined {
  const meeting = state.indices.meetingById.get(meetingId)
  if (!meeting) return undefined
  const reports = [
    ...(state.indices.reportsByMeeting.get(meeting.id) ?? []),
  ].sort((left, right) => right.version - left.version)
  const selectedReport = reportVersion
    ? reports.find((report) => report.version === reportVersion)
    : reports[0]
  const actions = [...(state.indices.actionsByMeeting.get(meeting.id) ?? [])]
  const actionItems = buildActionListItems(state, actions)
  const participants = [
    ...(state.indices.meetingParticipantsByMeeting.get(meeting.id) ?? []),
  ]
    .map((participant) => {
      const actor = state.indices.actorById.get(participant.actorId)
      return { participant, ...(actor ? { actor } : {}) }
    })
    .sort((left, right) =>
      (left.actor?.displayName ?? "").localeCompare(
        right.actor?.displayName ?? "",
        "nl",
      ),
    )
  const contributions = [
    ...(state.indices.updatesByMeeting.get(meeting.id) ?? []),
  ].sort(
    (left, right) =>
      right.date.localeCompare(left.date) ||
      right.audit.createdAt.localeCompare(left.audit.createdAt),
  )
  const chair = meeting.chairActorId
    ? state.indices.actorById.get(meeting.chairActorId)
    : undefined
  const reporter = meeting.reporterActorId
    ? state.indices.actorById.get(meeting.reporterActorId)
    : undefined
  const agenda = [...(state.indices.agendaItemsByMeeting.get(meeting.id) ?? [])]
    .filter((item) => item.audit.active)
    .sort((left, right) => left.order - right.order)
  const { groups, subjects, actionAgenda } = meetingFollowUp(
    state,
    meeting,
    agenda,
  )
  return {
    actionAgenda,
    followUpGroups: groups,
    meeting,
    scopeLabel: meetingScopeLabel(state, meeting),
    ...(chair ? { chair } : {}),
    ...(reporter ? { reporter } : {}),
    participants,
    agenda,
    updates: contributions.filter((update) => update.type !== "Beslissing"),
    decisions: contributions.filter((update) => update.type === "Beslissing"),
    actions,
    actionOwnerGroups: groupActionListItemsByOwner(actionItems),
    reports,
    ...(selectedReport ? { selectedReport } : {}),
    selectedReportItems: selectedReport
      ? reportDisplayItems(
          [
            ...(state.indices.reportItemsByReport.get(selectedReport.id) ?? []),
          ].sort((left, right) => left.order - right.order),
        )
      : [],
    suggestions:
      meeting.status === "Definitief"
        ? []
        : buildAgendaSuggestions(state, meeting, today),
    agendaGroups: buildMeetingAgendaGroups(state, subjects),
  }
}

export function meetingBelongsToProject(
  state: NormalizedDomainState,
  meeting: Meeting,
  projectId: UUID,
): boolean {
  if (meeting.scopeType === "Project") return meeting.scopeId === projectId
  const project = state.indices.projectById.get(projectId)
  if (!project) return false
  if (meeting.scopeType === "Cluster")
    return meeting.scopeId === project.clusterId
  if (meeting.scopeType === "Hoofdstuk")
    return meeting.scopeId === project.chapterId
  return false
}

export function meetingsForProject(
  state: NormalizedDomainState,
  projectId: UUID,
): readonly Meeting[] {
  return [...(state.indices.meetingsByProject.get(projectId) ?? [])]
    .filter((meeting) => meeting.audit.active)
    .sort((left, right) => right.date.localeCompare(left.date))
}

export function buildAgendaSchedulingModel(
  state: NormalizedDomainState,
  objectType: AgendaObjectType,
  objectId: UUID,
  fromDate: string,
  contributionId?: UUID,
): AgendaSchedulingModel {
  const parentPoints = [
    ...(state.indices.agendaItemsByObject.get(`${objectType}:${objectId}`) ??
      []),
  ]
    .filter((agendaItem) => agendaItem.audit.active)
    .flatMap((agendaItem) => {
      const meeting = state.indices.meetingById.get(agendaItem.meetingId)
      return meeting?.audit.active ? [{ meeting, agendaItem }] : []
    })
    .sort((left, right) => left.meeting.date.localeCompare(right.meeting.date))
  // One agenda point per source. Other contributions can extend its reason.
  const linked = new Set(
    contributionId
      ? agendaLinksForObject(
          state,
          state.indices.updateById.has(contributionId) ? "Update" : "Evidence",
          contributionId,
        ).map((l) => l.meeting?.id)
      : [],
  )
  const scheduledMeetings = contributionId
    ? parentPoints.filter((p) => linked.has(p.meeting.id))
    : parentPoints
  const extendable = new Set(
    parentPoints
      .filter((p) => contributionId && !linked.has(p.meeting.id))
      .map((p) => p.meeting.id),
  )
  const scheduledIds = new Set(
    scheduledMeetings.map(({ meeting }) => meeting.id),
  )
  const availableMeetings = state.records.meetings
    .filter(
      (meeting) =>
        meeting.audit.active &&
        meeting.status === "Concept" &&
        !meeting.endedAt &&
        meeting.date >= fromDate &&
        !scheduledIds.has(meeting.id) &&
        !linked.has(meeting.id) &&
        isAgendaObjectInMeetingScope(
          meeting,
          objectType,
          objectId,
          references(state),
        ),
    )
    .sort(
      (left, right) =>
        left.date.localeCompare(right.date) ||
        left.title.localeCompare(right.title, "nl"),
    )

  const parents = new Set(
    state.records.meetings
      .filter((m) => m.audit.active)
      .map((m) => m.sourceMeetingId),
  )
  const series =
    objectType === "Action"
      ? []
      : state.records.meetings.filter(
          (m) =>
            m.audit.active &&
            m.cadence &&
            !parents.has(m.id) &&
            (m.status === "Definitief" || m.date < fromDate) &&
            isAgendaObjectInMeetingScope(
              m,
              objectType,
              objectId,
              references(state),
            ),
        )
  return { availableMeetings, scheduledMeetings, series, extendable }
}

export function reportDateNote(model: MeetingDetailModel) {
  const date = model.selectedReport?.draftDate
  if (!date || date <= model.meeting.date) return ""
  return (
    "Verslag opgemaakt op " +
    formatLocalDate(date) +
    " voor het overleg van " +
    formatLocalDate(model.meeting.date) +
    "." +
    (model.selectedReportItems.some((item) => item.section === "Acties")
      ? " De actielijst toont de stand bij opmaak."
      : "")
  )
}

function latestStatus(state: NormalizedDomainState, action: Action) {
  return (state.indices.actionHistoryByAction.get(action.id) ?? [])
    .filter((h) => h.field === "status" && h.newValue === action.status)
    .sort((a, b) => a.changedAt.localeCompare(b.changedAt))
    .at(-1)
}
export function checkedHere(
  state: NormalizedDomainState,
  meeting: Meeting,
  action: Action,
) {
  if (action.status !== "Afgerond" || !meeting.completionHistoryIds?.length)
    return false
  const change = latestStatus(state, action)
  return !!change && meeting.completionHistoryIds.includes(change.id)
}

// Finished tasks stay out of the open register. A prior snapshot is the boundary for each task.
export function minutesActions(state: NormalizedDomainState, meeting: Meeting) {
  const agenda = state.indices.agendaItemsByMeeting.get(meeting.id) ?? []
  const candidates = actionsForAgenda(state, meeting, agenda, true)
  const earlier = earlierMeetings(state, meeting)
  const prior = new Map<UUID, { date: string; closed: boolean; at: string }>()
  for (const row of earlier) {
    const report = (state.indices.reportsByMeeting.get(row.id) ?? []).find(
      (r) => r.status === "Definitief" && r.audit.active,
    )
    if (!report) continue
    for (const item of state.indices.reportItemsByReport.get(report.id) ?? []) {
      if (
        item.section !== "Acties" ||
        !item.entryId ||
        item.objectId !== item.entryId ||
        prior.has(item.entryId)
      )
        continue
      prior.set(item.entryId, {
        date: row.date,
        closed: /^Status: (Afgerond|Geannuleerd)$/m.test(item.textSnapshot),
        at: report.audit.updatedAt,
      })
    }
  }
  const actions = candidates.filter((a) => {
    if (isActionOpen(a)) return true
    const cancelled = a.status === "Geannuleerd"
    if (checkedHere(state, meeting, a)) return true
    const lastChange = latestStatus(state, a)
    const end = cancelled
      ? lastChange && todayAsLocalDate(new Date(lastChange.changedAt))
      : a.completedAt
    if (!end || end > meeting.date) return false
    const prev = prior.get(a.id)
    if (prev?.closed && (!lastChange || lastChange.changedAt <= prev.at))
      return false
    return (
      a.sourceMeetingId === meeting.id ||
      end >= (prev?.date ?? earlier[0]?.date ?? meeting.date)
    )
  })
  return groupActionListItemsByOwner(buildActionListItems(state, actions))
}

export function minutesDetail(item: ReportItem) {
  return item.section === "Acties" &&
    item.entryId &&
    item.entryId === item.objectId
    ? item.textSnapshot
        .split("\n")
        .filter((line) => !line.startsWith("Verantwoordelijke:"))
        .join(" · ")
    : item.textSnapshot
}
