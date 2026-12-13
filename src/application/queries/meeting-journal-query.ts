import type { AgendaItem, UUID } from "../../domain"
import type { NormalizedDomainState } from "../services/domain-state"
import { layout } from "./journal-layout"
import { buildAgendaItemContext } from "./meeting-query"
import {
  buildProjectJournalWorkspace,
  topicWorkspace,
  decisionRequestsForProject,
  type JournalEntryView,
  type ProjectJournalTopic,
} from "./project-journal-query"
import {
  buildActionListItems,
  groupActionListItemsByOwner,
  isActionOpen,
} from "./action-query"

export function isNewMeetingEntry(
  entry: JournalEntryView,
  meetingId: UUID,
): boolean {
  if ("meetingId" in entry.source && entry.source.meetingId === meetingId)
    return true
  if (
    "sourceMeetingId" in entry.source &&
    entry.source.sourceMeetingId === meetingId
  )
    return true
  return (
    entry.type === "decision_request" &&
    entry.meetingLinks.some((link) => link.meeting?.id === meetingId)
  )
}

export function buildMeetingJournal(
  state: NormalizedDomainState,
  meetingId: UUID,
) {
  const meeting = state.indices.meetingById.get(meetingId)!
  const agenda = [...(state.indices.agendaItemsByMeeting.get(meetingId) ?? [])]
    .filter((item) => item.audit.active)
    .sort((a, b) => a.order - b.order)
  const workspaces = new Map<
    UUID,
    ReturnType<typeof buildProjectJournalWorkspace>
  >()
  const explicitTopics = new Set(
    agenda
      .filter((item) => item.objectType === "Topic")
      .map((item) => item.objectId),
  )
  const seenTopics = new Set<UUID>()
  const seenEntries = new Set<UUID>()
  const blocks = agenda.map((item: AgendaItem) => {
    const context = buildAgendaItemContext(state, item)
    if (item.objectType === "Action")
      return {
        item,
        context,
        workspace: undefined,
        topics: [],
        projectEntries: [],
      }
    const projectId = context.project?.id
    if (projectId && !workspaces.has(projectId))
      workspaces.set(
        projectId,
        buildProjectJournalWorkspace(state, projectId, meeting.date),
      )
    const clusterTopic =
      !projectId && context.topic?.clusterId
        ? topicWorkspace(
            state,
            context.topic,
            decisionRequestsForProject(
              state,
              undefined,
              context.topic.clusterId,
            ),
          )
        : undefined
    const workspace = projectId
      ? workspaces.get(projectId)
      : clusterTopic
        ? { activeTopics: [clusterTopic], closedTopics: [], projectEntries: [] }
        : undefined
    const topics: ProjectJournalTopic[] = []
    for (const topic of [
      ...(workspace?.activeTopics ?? []),
      ...(workspace?.closedTopics ?? []),
    ]) {
      if (
        (context.topic
          ? topic.topic.id !== context.topic.id
          : item.objectType !== "Project" ||
            explicitTopics.has(topic.topic.id)) ||
        seenTopics.has(topic.topic.id)
      )
        continue
      seenTopics.add(topic.topic.id)
      topics.push(topic)
      topic.entries.forEach((entry) => seenEntries.add(entry.id))
    }
    if (projectId && item.objectType === "Project") {
      const { order } = layout(
        state,
        projectId,
        topics.filter((t) => t.topic.status === "Open").map((t) => t.topic.id),
      )
      const rank = new Map(order.map((id, i) => [id, i]))
      topics.sort(
        (a, b) =>
          (rank.get(a.topic.id) ?? order.length) -
          (rank.get(b.topic.id) ?? order.length),
      )
    }
    const projectEntries =
      item.objectType === "Project"
        ? (workspace?.projectEntries ?? []).filter(
            (entry) => !seenEntries.has(entry.id),
          )
        : []
    projectEntries.forEach((entry) => seenEntries.add(entry.id))
    return { item, context, workspace, topics, projectEntries }
  })
  const targets = new Set(
    agenda.map((item) => item.objectType + ":" + item.objectId),
  )
  for (const id of seenTopics) targets.add("Topic:" + id)
  const ancestors = new Set<UUID>()
  let parent = meeting.sourceMeetingId
  while (parent && !ancestors.has(parent)) {
    ancestors.add(parent)
    parent = state.indices.meetingById.get(parent)?.sourceMeetingId
  }
  const ignored = new Set(meeting.ignoreActions)
  const follow = new Set(meeting.followActions)
  const actions = state.records.actions.filter(
    (action) =>
      isActionOpen(action) &&
      !ignored.has(action.id) &&
      (targets.has("Action:" + action.id) ||
        follow.has(action.id) ||
        !!(action.sourceMeetingId && ancestors.has(action.sourceMeetingId)) ||
        action.sourceMeetingId === meetingId ||
        targets.has(action.objectType + ":" + action.objectId) ||
        (action.objectType === "Meeting" && action.objectId === meetingId)),
  )
  const newTopicIds = new Set(
    state.records.evidence
      .filter(
        (item) =>
          item.audit.active &&
          item.type === "MeetingTopicCreation" &&
          item.description === meetingId,
      )
      .map((item) => item.objectId),
  )
  return {
    blocks,
    newTopicIds,
    actionOwnerGroups: groupActionListItemsByOwner(
      buildActionListItems(state, actions),
    ),
  }
}

// A meeting link takes precedence over the time a backdated entry was typed.
export function compactMeetingEntries(
  entries: readonly JournalEntryView[],
  meetingId: UUID,
  previous?: { id: UUID; date: string },
) {
  const recent = entries.filter((entry) => {
    if (isNewMeetingEntry(entry, meetingId)) return true
    if (
      entry.requestStatus === "pending" ||
      (entry.type === "action" &&
        entry.status !== "Afgerond" &&
        entry.status !== "Geannuleerd")
    )
      return true
    return (
      previous &&
      !isNewMeetingEntry(entry, previous.id) &&
      entry.date >= previous.date
    )
  })
  const visible = new Set(recent)
  const last = entries.find(
    (entry) =>
      !visible.has(entry) &&
      (entry.type === "decision" || entry.type === "update"),
  )
  return last ? [...recent, last] : recent
}
