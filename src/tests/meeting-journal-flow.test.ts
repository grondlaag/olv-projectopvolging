// @vitest-environment node
import { planMeeting } from "../application/services/meeting-calendar"
import {
  previousMinutes,
  minutesActions,
} from "../application/queries/meeting-query"
import { describe, expect, it } from "vitest"
import {
  MeetingManagementService,
  ProjectJournalService,
  normalizeDomainState,
} from "../application/services"
import {
  buildMeetingDetailModel,
  buildDashboardModel,
  buildActionListItems,
  defaultActionFilters,
  filterActionListItems,
} from "../application/queries"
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

import {
  archiveAgenda,
  completeDuringMeeting,
  reviewMinutes,
  sourceFingerprint,
  closeMeeting,
  editMinutes,
  insertSubject,
  progressNote,
  requestOutcome,
  reviseMeeting,
} from "../application/services/meeting-workflow"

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
  it("gebruikt dezelfde open acties in de agenda, Mijn werk en de overlegfilter", () => {
    const { state, meeting } = setup()
    const r = structuredClone(state.records)
    const [project, topic, other, closed] = r.actions
    const first = r.meetings.find((m) => m.id === meeting.id)!
    first.followActions = [project!.id, topic!.id, closed!.id, other!.id]
    first.ignoreActions = [other!.id]
    const later = {
      ...first,
      id: crypto.randomUUID() as UUID,
      date: "2026-09-10" as LocalDate,
      followActions: [topic!.id],
    }
    r.meetings.push({
      ...later,
      id: crypto.randomUUID() as UUID,
      date: meeting.date,
      endedAt: "2026-09-08T11:00:00Z",
      followActions: [other!.id],
      ignoreActions: [],
    })
    r.meetings.unshift(
      later,
      {
        ...later,
        id: crypto.randomUUID() as UUID,
        date: "2026-09-07" as LocalDate,
        followActions: [other!.id],
        ignoreActions: [],
      },
      {
        ...later,
        id: crypto.randomUUID() as UUID,
        status: "Definitief",
        followActions: [other!.id],
        ignoreActions: [],
      },
    )
    const next = normalizeDomainState(r)
    const model = buildDashboardModel(next, meeting.date, testIds.actorOne)
    expect(model.agenda.nextByAction.get(topic!.id)?.id).toBe(first.id)
    expect(model.agenda.nextByAction.has(other!.id)).toBe(false)
    expect(model.personal.discussion.map((i) => i.action.id)).toEqual([
      project!.id,
      topic!.id,
    ])
    const list = buildActionListItems(next)
    const byMeeting = filterActionListItems(
      list,
      { ...defaultActionFilters, meetingId: later.id },
      meeting.date,
      model.agenda,
    )
    expect(byMeeting.map((i) => i.action.id)).toEqual([topic!.id])
    const mine = filterActionListItems(
      list,
      {
        ...defaultActionFilters,
        dateScope: "discussion",
        ownerActorId: testIds.actorOne,
      },
      meeting.date,
      model.agenda,
    )
    expect(mine).toEqual(model.personal.discussion)
    const agenda = buildMeetingDetailModel(next, first.id, meeting.date)!
    expect(agenda.followUpGroups.flatMap((g) => g.actions)).toEqual(mine)
  })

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
            item.section === "Acties" &&
            item.titleSnapshot.includes("Clusterbijdrage") &&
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

  it("bundelt opvolging en voortgang per verantwoordelijke na alle punten", () => {
    const { state, meeting, service, agenda } = setup()
    const records = structuredClone(state.records)
    const base = records.actions[0]!
    records.actions = [
      testIds.actorTwo,
      testIds.actorOne,
      testIds.actorTwo,
      testIds.actorOne,
    ].map((ownerActorId, index) => ({
      ...base,
      ownerActorId,
      id: crypto.randomUUID() as UUID,
      code: "A" + index,
      title: "Taak " + index,
      objectType: "Topic" as const,
      objectId: agenda[0]!.objectId!,
      sourceMeetingId: meeting.id,
      status: "Open" as const,
    }))
    records.meetings.find((m) => m.id === meeting.id)!.ignoreActions = [
      records.actions[3]!.id,
    ]
    const noted = progressNote(
      normalizeDomainState(records),
      meeting.id,
      records.actions[2]!.id,
      "Offerte ontvangen",
    )
    const draft = service.saveDraftReport(noted, meeting.id)
    const model = buildMeetingDetailModel(
      draft.state,
      meeting.id,
      meeting.date,
    )!
    expect(model.followUpGroups).toHaveLength(2)
    for (const kind of ["agenda", "report"] as const) {
      const doc = buildMeetingDocument(model, kind)
      const heading =
        kind === "report"
          ? "4. Actieoverzicht"
          : "Openstaande acties per verantwoordelijke"
      expect(doc.plainText.indexOf(heading)).toBeGreaterThan(
        doc.plainText.indexOf("Punt 3"),
      )
      expect(doc.html.indexOf(heading)).toBeGreaterThan(
        doc.html.indexOf("Punt 3"),
      )
      const tail = doc.lines.slice(
        doc.lines.findIndex((l) => l.text === heading) + 1,
      )
      expect(
        tail
          .filter((l) => l.text.includes("Taak "))
          .map((l) => l.text.match(/Taak ./)?.[0]),
      ).toEqual(["Taak 1", "Taak 0", "Taak 2"])
      expect(doc.plainText.split(heading)[0]).not.toContain("Taak ")
      if (kind === "report")
        expect(doc.plainText.indexOf("Offerte ontvangen")).toBeGreaterThan(
          doc.plainText.indexOf("Taak 2"),
        )
    }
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
    expect(
      document.lines.filter((line) => line.text === "Deelnemers"),
    ).toHaveLength(1)
    expect(document.plainText.match(/Nieuwe overlegactie/g)).toHaveLength(1)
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

describe("overleg van voorbereiding tot opvolging", () => {
  it("neemt vaste punten en open vragen elk één keer mee zonder privénotities", () => {
    const { service, state, meeting, agenda } = setup()
    const first = agenda[0]!
    const recurring = service.saveAgendaItem(
      state,
      meeting.id,
      {
        objectType: "Topic",
        objectId: first.objectId!,
        title: first.title,
        discussionStatus: "Besproken",
        recurring: true,
        minutes: 15,
        notes: "Privé",
      },
      first.id,
    )
    const pending = service.saveAgendaItem(
      recurring.state,
      meeting.id,
      {
        objectType: "Topic",
        objectId: agenda[1]!.objectId!,
        title: agenda[1]!.title,
        discussionStatus: "Te bespreken",
        notes: "Interne voorbereiding",
      },
      agenda[1]!.id,
    )
    const journal = new ProjectJournalService()
    const one = journal.executeMeetingComposer(
      pending.state,
      first.id,
      "/beslissing-nodig Eerste vraag?",
    )
    const two = journal.executeMeetingComposer(
      one.state,
      agenda[1]!.id,
      "/beslissing-nodig Tweede vraag?",
    )
    const closed = closeMeeting(two.state, meeting.id, "2026-09-22", true)
    const following = closed.records.meetings.find(
      (x) => x.sourceMeetingId === meeting.id,
    )!
    const points = closed.indices.agendaItemsByMeeting.get(following.id)!
    expect(points).toHaveLength(2)
    expect(points[0]).toMatchObject({
      recurring: true,
      minutes: 15,
      discussionStatus: "Te bespreken",
    })
    expect(points.every((point) => point.notes === undefined)).toBe(true)
    expect(() => closeMeeting(closed, meeting.id, "2026-09-23", true)).toThrow()
  })
  it("voegt varia tussen twee punten in en bewaart de eerste agenda bij heropenen", async () => {
    const { state, meeting, agenda } = setup()
    const saved = archiveAgenda(state, meeting.id, "Oorspronkelijke agenda")
    const inserted = insertSubject(
      saved,
      meeting.id,
      "Losse vraag",
      "new:",
      agenda[0]!.id,
    )
    const again = insertSubject(
      inserted.state,
      meeting.id,
      "Volgende vraag",
      "new:",
    )
    expect(
      again.state.records.projects.filter((x) => x.systemInbox),
    ).toHaveLength(1)
    expect(
      buildMeetingJournal(again.state, meeting.id).blocks[1]!.item.id,
    ).toBe(inserted.id)
    const gateway = new JsonDataFileGateway()
    const file = await gateway.export(again.state)
    expect(file.text).toContain("Oorspronkelijke agenda")
    expect(file.text).toContain("systemInbox")
    const read = await gateway.importText(file.text, "agenda.json")
    expect(read.hasBlockingIssues, JSON.stringify(read.issues)).toBe(false)
  })
  it.each(["answer", "decision"] as const)(
    "verwerkt %s met actie, correctie, notitie en vervolg",
    async (kind) => {
      const { service, state, meeting, agenda } = setup()
      const created = new ProjectJournalService().executeMeetingComposer(
        state,
        agenda[0]!.id,
        "/beslissing-nodig Voorstel?",
      )
      const request = created.state.records.evidence.find(
        (x) => x.title === "Voorstel?",
      )!
      const done = requestOutcome(
        created.state,
        agenda[0]!.id,
        request.id,
        kind,
        "Bevestigd",
        "Bestel",
        testIds.actorOne,
        "2026-09-10",
      )
      const link = done.indices.meetingById.get(meeting.id)!.outcomes![0]!
      expect(done.indices.updateById.get(link.responseId)?.type).toBe(
        kind === "answer" ? "Update" : "Beslissing",
      )
      const noted = progressNote(
        done,
        meeting.id,
        link.actionId!,
        "In voorbereiding",
      )
      const draft = service.saveDraftReport(noted, meeting.id)
      const item = draft.state.indices.reportItemsByReport
        .get(draft.record.id)!
        .find((x) => x.entryId === link.responseId)!
      const changed = editMinutes(
        draft.state,
        meeting.id,
        item,
        "Aanpassing\n".repeat(90),
      )
      expect(
        changed.indices.updateById.get(link.responseId)?.text,
      ).toHaveLength(989)
      expect(() =>
        editMinutes(changed, meeting.id, item, "Verouderd"),
      ).toThrow()
      const hidden = reviseMeeting(
        changed,
        meeting.id,
        { omittedEntries: [link.actionId!] },
        true,
      )
      expect(
        hidden.records.reportItems.some((x) => x.entryId === link.actionId),
      ).toBe(false)
      const next = closeMeeting(hidden, meeting.id, "2026-09-22", true)
      const following = next.records.meetings.find(
        (x) => x.sourceMeetingId === meeting.id,
      )!
      expect(
        buildMeetingJournal(next, following.id)
          .actionOwnerGroups.flatMap((g) => g.actions)
          .some((x) => x.action.id === link.actionId),
      ).toBe(true)
      const final = service.finalizeReport(next, meeting.id)
      expect(() =>
        reviseMeeting(final.state, meeting.id, { reportStyle: "table" }),
      ).toThrow()
      const gateway = new JsonDataFileGateway()
      const file = await gateway.export(final.state)
      const read = await gateway.importText(file.text, "verslag.json")
      expect(read.hasBlockingIssues, JSON.stringify(read.issues)).toBe(false)
    },
  )
})

it("bewaart de eerdere tekst, corrigeert de bron en vermeldt afgewerkte acties eenmaal", async () => {
  const { service, state, meeting, agenda } = setup()
  const journal = new ProjectJournalService()
  const a = journal.executeMeetingComposer(
    state,
    agenda[0]!.id,
    "Deur naar links",
  ).state
  const b = journal.executeMeetingComposer(
    a,
    agenda[0]!.id,
    "/actie Deur controleren",
  ).state
  const task = b.records.actions.find((x) => x.title === "Deur controleren")!
  const final = service.finalizeReport(
    service.saveDraftReport(b, meeting.id).state,
    meeting.id,
  )
  const c = planMeeting(final.state, meeting.id, "2026-09-22")
  const next = c.records.meetings.find((x) => x.sourceMeetingId === meeting.id)!
  const previous = previousMinutes(c, next)[0]!
  const item = previous.items.find((i) => i.textSnapshot === "Deur naar links")!
  const correction = {
    itemId: item.id,
    text: "Deur naar rechts",
    expected: sourceFingerprint(c, item.entryId!),
  }
  const d = reviewMinutes(
    c,
    next.id,
    previous.report.id,
    "Goedgekeurd",
    undefined,
    correction,
  )
  expect(d.indices.updateById.get(item.entryId!)?.text).toBe("Deur naar rechts")
  expect(() =>
    reviewMinutes(
      d,
      next.id,
      previous.report.id,
      "Goedgekeurd",
      undefined,
      correction,
    ),
  ).toThrow(/Bron gewijzigd/)
  const closed = completeDuringMeeting(d, next.id, task.id).state
  expect(closed.indices.actionById.get(task.id)?.completedAt).toBe(next.date)
  const snapshot = service.saveDraftReport(closed, next.id)
  const model = buildMeetingDetailModel(snapshot.state, next.id, next.date)!
  const doc = buildMeetingDocument(model, "report")
  for (const label of [
    "1. Aanwezigheden",
    "2. Vorige verslagen",
    "Goedgekeurd met opmerkingen",
    "Deur naar rechts",
    "3. Agendajournaal",
    "4. Actieoverzicht",
    "Afgevinkt tijdens dit overleg",
    "Status: Afgerond",
  ]) {
    expect(doc.plainText).toContain(label)
    expect(doc.html).toContain(label)
  }
  expect((await createMeetingPdfBytes(doc)).length).toBeGreaterThan(500)
  const result = service.finalizeReport(snapshot.state, next.id)
  const last = planMeeting(result.state, next.id, "2026-10-06")
  const third = last.records.meetings.find(
    (x) => x.sourceMeetingId === next.id,
  )!
  expect(previousMinutes(last, third).map((x) => x.report.id)).toEqual([
    result.record.id,
  ])
  expect(
    minutesActions(last, third).flatMap((g) =>
      g.actions.map((x) => x.action.id),
    ),
  ).not.toContain(task.id)
  const gateway = new JsonDataFileGateway()
  const file = await gateway.export(last)
  const read = await gateway.importText(file.text, "reeks.json")
  expect(read.hasBlockingIssues, JSON.stringify(read.issues)).toBe(false)
  expect(read.state.indices.reportItemsByReport.get(final.record.id)).toEqual(
    previous.items,
  )
  expect(
    read.state.indices.meetingById.get(next.id)?.reviews?.[0]?.decision,
  ).toBe("Goedgekeurd met opmerkingen")
})
