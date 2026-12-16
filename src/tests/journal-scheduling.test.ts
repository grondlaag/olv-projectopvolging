import { expect, it } from "vitest"
import {
  buildAgendaSchedulingModel,
  buildProjectJournalWorkspace,
  isJournalClosed,
} from "../application/queries"
import {
  buildMeetingJournal,
  compactMeetingEntries,
  isNewMeetingEntry,
} from "../application/queries/meeting-journal-query"
import {
  MeetingManagementService,
  ProjectJournalService,
  validateDomainIntegrity,
} from "../application/services"
import { removePoint } from "../application/services/meeting-points"
import { createPortfolioTestSession, testIds } from "./test-data"
import type { LocalDate, UUID } from "../domain"
const meetings = new MeetingManagementService()
const journal = new ProjectJournalService()
const project = testIds.projectOne,
  topic = testIds.topicCritical
const date = "2026-02-10" as LocalDate
const now = new Date("2026-02-10T10:00:00Z")
function setup() {
  let n = 0
  const options = {
    now,
    createUuid: () =>
      ("d0000000-0000-4000-8000-" + String(++n).padStart(12, "0")) as UUID,
  }
  const result = meetings.createMeeting(
    createPortfolioTestSession().state,
    {
      title: "Werfoverleg",
      date,
      scopeType: "Project",
      scopeId: project,
      type: "Projectoverleg",
      status: "Concept",
      participants: [],
    },
    options,
  )
  return { state: result.state, id: result.record.id, options }
}
it("voegt bijdragen toe aan één bestaand punt met behoud van voorbereiding en herstelt na verwijderen", () => {
  const { state, id, options } = setup()
  const first = meetings.saveAgendaItem(
    state,
    id,
    {
      title: "Toegang",
      section: "Werf",
      purpose: "Info",
      minutes: 8,
      recurring: true,
      notes: "Bestaande notities",
      reason: "Eerst plannen",
      discussionStatus: "Doorgeschoven",
      objectType: "Topic",
      objectId: topic,
    },
    undefined,
    options,
  )
  const added = journal.addEntry(
    first.state,
    topic,
    "update",
    "Plan A",
    options,
  )
  const entryId = (added.record as { id: UUID }).id
  const model = (s: typeof state) =>
    buildAgendaSchedulingModel(s, "Topic", topic, date, entryId)
  const link = (s: typeof state) =>
    journal.linkToMeeting(s, project, topic, "Update", entryId, id, options)
      .state
  expect(model(added.state).extendable.has(id)).toBe(true)
  const planned = link(added.state)
  expect(link(planned)).toBe(planned)
  expect(model(planned).availableMeetings.map((m) => m.id)).not.toContain(id)
  expect(planned.indices.agendaItemsByMeeting.get(id)).toEqual([
    expect.objectContaining({
      ...first.record,
      reason: "Eerst plannen\n\nPlan A",
    }),
  ])
  const removed = removePoint(planned, first.record.id)
  expect(model(removed).availableMeetings.map((m) => m.id)).toContain(id)
  const rescheduled = link(removed)
  expect(rescheduled.indices.agendaItemsByMeeting.get(id)).toHaveLength(1)
  expect(model(rescheduled).scheduledMeetings).toHaveLength(1)
  expect(validateDomainIntegrity(rescheduled.records)).toEqual([])
})
it("een ingeplande vraag wordt geen nieuwe uitspraak in het verslag en een actie staat één keer onderaan", () => {
  const { state, id, options } = setup()
  const request = journal.addDecisionRequest(
    state,
    project,
    "Topic",
    topic,
    "Keuze A of B?",
    [testIds.actorTwo],
    date,
    options,
  )
  const entryId = request.record!.id
  const planned = journal.linkToMeeting(
    request.state,
    project,
    topic,
    "Evidence",
    entryId,
    id,
    options,
  )
  const action = buildProjectJournalWorkspace(planned.state, project, date)!
    .activeTopics[0]!.openActions[0]!
  const next = journal.linkToMeeting(
    planned.state,
    project,
    topic,
    "Action",
    action.id,
    id,
    options,
  ).state
  const model = buildMeetingJournal(next, id)
  expect(model.blocks).toHaveLength(1)
  expect(
    model.actionOwnerGroups
      .flatMap((g) => g.actions)
      .filter((a) => a.action.id === action.id),
  ).toHaveLength(1)
  const ask = model.blocks[0]!.topics[0]!.entries.find((e) => e.id === entryId)!
  expect(isNewMeetingEntry(ask, id)).toBe(false)
  expect(compactMeetingEntries([ask], id)).toContain(ask)
  const draft = meetings.saveDraftReport(next, id, options)
  const items = draft.state.indices.reportItemsByReport.get(draft.record.id)!
  expect(items.filter((i) => i.entryId === entryId)).toHaveLength(0)
  expect(JSON.stringify(items).split("Keuze A of B?")).toHaveLength(2)
  expect(items.filter((i) => i.entryId === action.id)).toHaveLength(1)
  expect(items.find((i) => i.entryId === action.id)?.section).toBe("Acties")
  const frozen = meetings.finalizeReport(draft.state, id, options).state
  expect(() =>
    journal.linkToMeeting(
      frozen,
      project,
      topic,
      "Evidence",
      entryId,
      id,
      options,
    ),
  ).toThrow()
  const after = journal.editEntry(
    frozen,
    entryId,
    { content: "Andere formulering", decisionRequestStatus: "cancelled" },
    options,
  ).state
  expect(after.indices.reportItemsByReport.get(draft.record.id)).toEqual(items)
  expect(validateDomainIntegrity(after.records)).toEqual([])
})
it("afsluiten en heropenen bewaart beslissingen en de eigenaar van een vraag", () => {
  const { state, options } = setup()
  const added = journal.addDecisionRequest(
    state,
    project,
    "Topic",
    topic,
    "Nog te kiezen",
    [testIds.actorTwo],
    date,
    options,
  )
  const entryId = added.record!.id
  const close = (s: typeof state, closed: boolean) =>
    journal.editEntry(
      s,
      entryId,
      {
        content: "Nog te kiezen",
        decisionRequestStatus: closed ? "cancelled" : "pending",
      },
      options,
    ).state
  const workspace = (s: typeof state) =>
    buildProjectJournalWorkspace(s, project, date)!
  const closed = close(added.state, true)
  expect(workspace(closed).pendingDecisionRequests).toHaveLength(0)
  expect(workspace(closed).recentDecisions).toEqual(
    workspace(state).recentDecisions,
  )
  const open = close(closed, false)
  expect(workspace(open).pendingDecisionRequests[0]?.requestedFrom[0]?.id).toBe(
    testIds.actorTwo,
  )
  const decided = journal.resolveDecisionRequest(
    open,
    entryId,
    topic,
    "Keuze A",
    options,
  ).state
  expect(() => close(decided, false)).toThrow()
  const choice = (s: typeof state) =>
    workspace(s).recentDecisions.find((e) => e.content === "Keuze A")!
  const decision = choice(decided)
  const archived = journal.setUpdateCompleted(
    decided,
    decision.id,
    true,
    options,
  ).state
  expect(isJournalClosed(choice(archived))).toBe(true)
  expect(
    journal.setUpdateCompleted(archived, decision.id, true, options).state,
  ).toBe(archived)
  const reopened = journal.setUpdateCompleted(
    archived,
    decision.id,
    false,
    options,
  ).state
  expect(choice(reopened)).toMatchObject({
    id: decision.id,
    content: "Keuze A",
    completed: false,
  })
  expect(validateDomainIntegrity(reopened.records)).toEqual([])
})
