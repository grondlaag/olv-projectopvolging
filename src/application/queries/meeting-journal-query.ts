import type { AgendaItem, UUID } from "../../domain"
import type { NormalizedDomainState } from "../services/domain-state"
import { layout } from "./journal-layout"
import { buildAgendaItemContext, meetingFollowUp } from "./meeting-query"
import {
  buildProjectJournalWorkspace,
  topicWorkspace,
  decisionRequestsForProject,
  type JournalEntryView,
  type ProjectJournalTopic,
} from "./project-journal-query"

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
    entry.meetingLinks.some(
      (link) => link.meeting?.id === meetingId && link.status === "discussed",
    )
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
  const { groups, subjects, actionAgenda } = meetingFollowUp(
    state,
    meeting,
    agenda,
  )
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
  const blocks = subjects.map((item: AgendaItem) => {
    const context = buildAgendaItemContext(state, item)
    if (item.objectType === "Action")
      return {
        item,
        context,
        workspace: undefined,
        topics: [],
        projectEntries: [],
        automatic: undefined,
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
    // Only contributions from this meeting count as evidence. Never infer a decision.
    const all = [...projectEntries, ...topics.flatMap((t) => t.entries)]
    const current = all.filter((e) => isNewMeetingEntry(e, meetingId))
    const automatic =
      meeting.status !== "Concept" ||
      item.discussionStatus !== "Te bespreken" ||
      all.some((e) => e.requestStatus === "pending")
        ? undefined
        : item.purpose === "Beslissing" || item.purpose === "Beslissen"
          ? current.some((e) => e.type === "decision")
            ? "Besproken"
            : undefined
          : current.length
            ? "Besproken"
            : item.purpose === "Info"
              ? "Ter info"
              : undefined
    return { item, context, workspace, topics, projectEntries, automatic }
  })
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
    actionAgenda,
    actionOwnerGroups: groups,
  }
}

// A meeting link takes precedence over the time a backdated entry was typed.
export function compactMeetingEntries(
  entries: readonly JournalEntryView[],
  meetingId: UUID,
  previous?: { id: UUID; date: string },
) {
  const recent = entries.filter((entry) => {
    if (
      isNewMeetingEntry(entry, meetingId) ||
      entry.meetingLinks.some(
        (l) => l.meeting?.id === meetingId && l.status === "scheduled",
      )
    )
      return true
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
