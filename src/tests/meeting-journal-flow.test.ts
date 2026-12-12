// @vitest-environment node
import { describe, expect, it } from "vitest"
import {
  MeetingManagementService,
  ProjectJournalService,
  normalizeDomainState,
} from "../application/services"
import { buildMeetingDetailModel } from "../application/queries"
import { buildMeetingAgendaHierarchy } from "../application/queries/meeting-query"
import {
  buildMeetingJournal,
  compactMeetingEntries,
} from "../application/queries/meeting-journal-query"
import { JsonDataFileGateway } from "../infrastructure/json"
import {
  buildMeetingDocument,
  createMeetingPdfBytes,
} from "../infrastructure/files/meeting-document-service"
import { createPortfolioTestSession, testIds } from "./test-data"
import type { LocalDate, UUID } from "../domain"

function setup() {
  const service = new MeetingManagementService()
  const records = structuredClone(createPortfolioTestSession().state.records)
  const chapterId = crypto.randomUUID() as UUID
  records.chapters.push({
    ...records.chapters[0]!,
    id: chapterId,
    code: "H9",
    title: "Ander hoofdstuk",
    order: 9,
  })
  const projectId = crypto.randomUUID() as UUID
  const project = {
    ...records.projects[0]!,
    id: projectId,
    code: "P-ANDER",
    chapterId,
  }
  delete project.clusterId
  delete project.currentUpdateId
  records.projects.push(project)
  const topicId = crypto.randomUUID() as UUID
  const topic = {
    ...records.topics.find((item) => item.id === testIds.topicCritical)!,
    id: topicId,
    code: "T-099",
    title: "Ander agendapunt",
    projectId,
  }
  delete topic.currentUpdateId
  records.topics.push(topic)
  const meeting = service.createMeeting(normalizeDomainState(records), {
    type: "Portfolio",
    scopeType: "Portfolio",
    title: "Overleg doorlopend journaal",
    date: "2026-09-08" as LocalDate,
    status: "Concept",
    participants: [],
    chairActorId: testIds.actorOne,
  })
  let state = meeting.state
  const agenda = [
    testIds.topicCritical,
    topicId,
    records.topics.find(
      (item) =>
        item.projectId === testIds.projectOne &&
        item.id !== testIds.topicCritical,
    )!.id,
  ].map((id, index) => {
    const result = service.saveAgendaItem(state, meeting.record.id, {
      title: `Punt ${index + 1}`,
      discussionStatus: "Te bespreken",
      objectType: "Topic",
      objectId: id,
    })
    state = result.state
    return result.record
  })
  return { service, state, meeting: meeting.record, agenda }
}

describe("vrije overlegagenda en doorlopend journaal", () => {
  it("deelt een hoofdstukkop over verschillende clusters en toont alleen open acties op de agenda", () => {
    const { state, meeting } = setup()
    const groups = buildMeetingDetailModel(
      state,
      meeting.id,
      meeting.date,
    )!.agendaGroups
    const sameChapter = groups.map((group) => ({
      ...group,
      chapter: groups[0]!.chapter!,
    }))
    const hierarchy = buildMeetingAgendaHierarchy(sameChapter)
    expect(hierarchy).toHaveLength(1)
    expect(hierarchy[0]!.clusters).toHaveLength(3)
    expect(
      hierarchy.flatMap((chapter) =>
        chapter.clusters.flatMap((cluster) =>
          cluster.groups.flatMap((group) => group.items.map((item) => item.id)),
        ),
      ),
    ).toEqual(groups.flatMap((group) => group.items.map((item) => item.id)))
    const journal = buildMeetingJournal(state, meeting.id)
    expect(
      journal.actionOwnerGroups
        .flatMap((group) => group.actions.map((item) => item.action.id))
        .sort(),
    ).toEqual(
      state.records.actions
        .filter(
          (action) =>
            journal.blocks.some(
              (block) => block.item.objectId === action.objectId,
            ) &&
            action.audit.active &&
            !["Afgerond", "Geannuleerd"].includes(action.status),
        )
        .map((action) => action.id)
        .sort(),
    )
  })

  it("markeert nieuwe beslissingsvragen uit het gedeelde eigenschappenpaneel", () => {
    const { state, meeting, service } = setup()
    const journalService = new ProjectJournalService()
    const created = journalService.addDecisionRequest(
      state,
      testIds.projectOne,
      "Topic",
      testIds.topicCritical,
      "Vraag vanuit eigenschappen",
      [],
    )
    const captured = journalService.captureMeetingChanges(
      state,
      created.state,
      meeting.id,
    )
    const report = service.saveDraftReport(captured, meeting.id)
    expect(
      report.state.indices.reportItemsByReport
        .get(report.record.id)!
        .some(
          (item) =>
            item.textSnapshot === "Vraag vanuit eigenschappen" &&
            item.isNewInMeeting,
        ),
    ).toBe(true)
  })
  it("verwerkt clustertopics met gedeelde bijdragen en behoudt overlegkoppeling bij typewijziging", async () => {
    const { service, state, meeting, agenda } = setup()
    const records = structuredClone(state.records)
    const topic = records.topics.find(
      (item) => item.id === testIds.topicCritical,
    )!
    delete topic.projectId
    topic.parentType = "Cluster"
    topic.clusterId = testIds.cluster
    delete topic.currentUpdateId
    const journalService = new ProjectJournalService()
    const created = journalService.executeMeetingComposer(
      normalizeDomainState(records),
      agenda[0]!.id,
      "/beslissing-nodig Clusterbeslissing nodig",
    )
    const journal = buildMeetingJournal(created.state, meeting.id)
    expect(
      journal.blocks[0]!.topics[0]!.entries.some(
        (entry) => entry.content === "Clusterbeslissing nodig",
      ),
    ).toBe(true)
    expect(
      buildMeetingDetailModel(created.state, meeting.id, meeting.date)!
        .agendaGroups[0]!.legacy,
    ).toBe(false)
    const update = journalService.executeMeetingComposer(
      created.state,
      agenda[0]!.id,
      "Clusterbijdrage",
    )
    const converted = journalService.convertEntry(
      update.state,
      (update.record as { id: UUID }).id,
      "action",
    )
    const report = service.saveDraftReport(converted.state, meeting.id)
    expect(
      report.state.indices.reportItemsByReport
        .get(report.record.id)!
        .some(
          (item) =>
            item.textSnapshot.startsWith("Clusterbijdrage") &&
            item.isNewInMeeting,
        ),
    ).toBe(true)
    const gateway = new JsonDataFileGateway()
    const reopened = await gateway.importText(
      (await gateway.export(report.state)).text,
      "cluster-overleg.json",
    )
    expect(reopened.hasBlockingIssues).toBe(false)
  })
  it("groepeert alleen opeenvolgende bronnen en bewaart verslepen over hoofdstukken", async () => {
    const { service, state, meeting, agenda } = setup()
    const before = buildMeetingDetailModel(state, meeting.id, meeting.date)!
    expect(
      before.agendaGroups.flatMap((group) =>
        group.items.map((item) => item.id),
      ),
    ).toEqual(agenda.map((item) => item.id))
    expect(before.agendaGroups).toHaveLength(3)
    const moved = service.reorderAgendaItem(state, agenda[2]!.id, agenda[1]!.id)
    const model = buildMeetingDetailModel(
      moved.state,
      meeting.id,
      meeting.date,
    )!
    expect(model.agenda.map((item) => item.id)).toEqual([
      agenda[0]!.id,
      agenda[2]!.id,
      agenda[1]!.id,
    ])
    expect(model.agendaGroups).toHaveLength(2)
    const gateway = new JsonDataFileGateway()
    const exported = await gateway.export(moved.state)
    const reopened = await gateway.importText(exported.text, "overleg.json")
    expect(reopened.hasBlockingIssues).toBe(false)
    expect(
      buildMeetingDetailModel(
        reopened.state,
        meeting.id,
        meeting.date,
      )!.agenda.map((item) => item.id),
    ).toEqual(model.agenda.map((item) => item.id))
  })

  it("onderscheidt bestaande historiek van nieuwe bijdragen in een onveranderlijk verslag", async () => {
    const { service, state, meeting, agenda } = setup()
    const added = new ProjectJournalService().executeMeetingComposer(
      state,
      agenda[0]!.id,
      "Nieuwe overlegupdate",
    )
    const action = new ProjectJournalService().executeMeetingComposer(
      added.state,
      agenda[0]!.id,
      "/actie Nieuwe overlegactie",
    )
    const journal = buildMeetingJournal(action.state, meeting.id)
    expect(journal.blocks).toHaveLength(3)
    expect(
      journal.actionOwnerGroups
        .flatMap((group) => group.actions)
        .some((item) => item.action.title === "Nieuwe overlegactie"),
    ).toBe(true)
    const report = service.saveDraftReport(action.state, meeting.id)
    const final = service.finalizeReport(report.state, meeting.id)
    const items = final.state.indices.reportItemsByReport.get(final.record.id)!
    const gateway = new JsonDataFileGateway()
    const exported = await gateway.export(final.state)
    const reopened = await gateway.importText(exported.text, "verslag.json")
    expect(reopened.hasBlockingIssues).toBe(false)
    expect(
      reopened.state.indices.reportItemsByReport.get(final.record.id),
    ).toEqual(items)
    expect(
      items.find((item) => item.textSnapshot === "Nieuwe overlegupdate")
        ?.isNewInMeeting,
    ).toBe(true)
    expect(
      items.some(
        (item) => item.contentType === "Topic" && !item.isNewInMeeting,
      ),
    ).toBe(true)
    expect(
      items.some(
        (item) =>
          item.section === "Acties" &&
          item.titleSnapshot.includes("Nieuwe overlegactie") &&
          item.isNewInMeeting,
      ),
    ).toBe(true)
    const changed = structuredClone(final.state.records)
    changed.topics.find((item) => item.id === testIds.topicCritical)!.title =
      "Latere wijziging"
    const model = buildMeetingDetailModel(
      normalizeDomainState(changed),
      meeting.id,
      meeting.date,
    )!
    const document = buildMeetingDocument(model, "report")
    expect(document.html).toContain("<strong>Nieuwe overlegupdate</strong>")
    expect(document.plainText).not.toContain("Latere wijziging")
    expect(
      new TextDecoder().decode(
        (await createMeetingPdfBytes(document)).slice(0, 5),
      ),
    ).toBe("%PDF-")
    expect(() =>
      service.reorderAgendaItem(final.state, agenda[1]!.id, agenda[0]!.id),
    ).toThrow("definitief")
    expect(() =>
      new ProjectJournalService().executeMeetingComposer(
        final.state,
        agenda[0]!.id,
        "Te laat",
      ),
    ).toThrow("definitief")
  })
})

it("blokkeert een verouderd verslag tot de nieuwe bijdrage gecontroleerd is", () => {
  const { service, state, meeting, agenda } = setup()
  const draft = service.saveDraftReport(state, meeting.id)
  expect(service.isDraftCurrent(draft.state, meeting.id)).toBe(true)
  const late = new ProjectJournalService().executeMeetingComposer(
    draft.state,
    agenda[0]!.id,
    "/besluit Laatste beslissing",
  )
  expect(service.isDraftCurrent(late.state, meeting.id)).toBe(false)
  expect(() => service.finalizeReport(late.state, meeting.id)).toThrow(
    "Concept verouderd",
  )
  const refreshed = service.saveDraftReport(late.state, meeting.id)
  const final = service.finalizeReport(refreshed.state, meeting.id)
  expect(
    final.state.records.reportItems.some((i) =>
      i.textSnapshot.includes("Laatste beslissing"),
    ),
  ).toBe(true)
})

it("houdt nieuwe bijdragen, laatste context en open acties zichtbaar sinds het bronoverleg", () => {
  const { state, meeting, agenda } = setup()
  const service = new ProjectJournalService()
  const current = service.executeMeetingComposer(
    state,
    agenda[0]!.id,
    "Vandaag",
  )
  const row = buildMeetingJournal(
    current.state,
    meeting.id,
  ).blocks[0]!.topics[0]!.entries.find((e) => e.content === "Vandaag")!
  const previous = { id: crypto.randomUUID() as UUID, date: "2026-09-01" }
  const historic = {
    ...row,
    source: { ...row.source, meetingId: previous.id },
    date: "2026-09-01" as LocalDate,
  }
  const older = { ...historic, date: "2026-07-12" as LocalDate, content: "oud" }
  const action = { ...older, type: "action" as const, status: "Open" as const }
  const changed = {
    ...older,
    date: "2026-09-07" as LocalDate,
    source: { ...row.source, meetingId: crypto.randomUUID() as UUID },
  }
  expect(
    compactMeetingEntries(
      [row, changed, historic, older, action],
      meeting.id,
      previous,
    ),
  ).toEqual([row, changed, action, historic])
})
