// @vitest-environment node
import { describe, expect, it } from "vitest"
import { createPortfolioTestSession, testIds } from "./test-data"
import {
  MeetingManagementService,
  ProjectJournalService,
} from "../application/services"
import {
  connectPoint,
  freePoint,
  removePoint,
  setPoint,
} from "../application/services/meeting-points"
import {
  archiveMeeting,
  deleteMeeting,
  planMeeting,
  series,
  shiftMeeting,
} from "../application/services/meeting-calendar"
import { closeMeeting } from "../application/services/meeting-workflow"
import { buildMeetingJournal } from "../application/queries/meeting-journal-query"
import { buildMeetingDetailModel } from "../application/queries/meeting-query"
import { reconstructMinutes } from "../application/queries/meeting-history"
import { JsonDataFileGateway } from "../infrastructure/json"
import type { LocalDate } from "../domain"
const service = new MeetingManagementService()
function setup() {
  return service.createMeeting(createPortfolioTestSession().state, {
    type: "Team",
    scopeType: "Project",
    scopeId: testIds.projectOne,
    title: "Team 01/09/2026",
    date: "2026-09-01" as LocalDate,
    status: "Concept",
    number: "T-01",
    cadence: "fortnight",
    chairActorId: testIds.actorOne,
    participants: [{ actorId: testIds.actorTwo, attended: true }],
  })
}
describe("Overleg met vrije punten en reeksen", () => {
  it("verplaatst een vrij topic met zijn bijdrage en een vrije actie zonder dubbele bron", async () => {
    const { state, record: m } = setup()
    const topicState = freePoint(state, m.id, "Ingang")
    const p = topicState.indices.agendaItemsByMeeting.get(m.id)![0]!
    const written = new ProjectJournalService().executeMeetingComposer(
      topicState,
      p.id,
      "De deur blijft open.",
    ).state
    expect(buildMeetingJournal(written, m.id).blocks[0]?.automatic).toBe(
      "Besproken",
    )
    expect(
      buildMeetingJournal(
        setPoint(written, p.id, { purpose: "Beslissing" }),
        m.id,
      ).blocks[0]?.automatic,
    ).toBeUndefined()
    const moved = connectPoint(written, p.id, testIds.projectOne)
    expect(moved.indices.topicById.get(p.objectId!)?.projectId).toBe(
      testIds.projectOne,
    )
    expect(moved.indices.updatesByMeeting.get(m.id)?.[0]?.objectId).toBe(
      p.objectId,
    )
    const created = freePoint(moved, m.id, "Bellen", testIds.actorOne)
    const a = created.indices.agendaItemsByMeeting
      .get(m.id)!
      .find((x) => x.objectType === "Action")!
    const linked = connectPoint(created, a.id, testIds.projectOne, p.objectId!)
    expect(linked.indices.actionById.get(a.objectId!)).toMatchObject({
      objectType: "Topic",
      objectId: p.objectId,
      sourceMeetingId: m.id,
    })
    expect(buildMeetingJournal(linked, m.id).blocks).toHaveLength(1)
    const model = buildMeetingDetailModel(linked, m.id, m.date)!
    const reconstruction = reconstructMinutes(linked, model)
    expect(
      reconstruction.some((l) => l.text.includes("De deur blijft open.")),
    ).toBe(true)
    expect(
      reconstruction.filter((l) => l.text.includes("Bellen")),
    ).toHaveLength(1)
    expect(removePoint(linked, p.id).indices.topicById.has(p.objectId!)).toBe(
      true,
    )
    const final = service.finalizeReport(
      service.saveDraftReport(linked, m.id).state,
      m.id,
    ).state
    expect(final.indices.agendaItemById.get(p.id)?.discussionStatus).toBe(
      "Besproken",
    )
    expect(() => deleteMeeting(final, m.id)).toThrow()
    const archived = archiveMeeting(final, m.id, true)
    const restored = archiveMeeting(archived, m.id, false)
    expect(restored.records.reportItems).toEqual(final.records.reportItems)
    const gateway = new JsonDataFileGateway()
    const imported = await gateway.importText(
      (await gateway.export(restored)).text,
      "punten.json",
    )
    expect(imported.hasBlockingIssues, JSON.stringify(imported.issues)).toBe(
      false,
    )
  })
  it("wijzigt een uitzondering, voegt een moment in en verwijdert het zonder het vervolg te verliezen", () => {
    const { state, record: m } = setup()
    const created = planMeeting(state, m.id, "2026-09-15", 3)
    const dates = (s: typeof state) => series(s, m.id).list.map((x) => x.date)
    const second = series(created, m.id).list[1]!
    expect(dates(created)).toEqual([
      "2026-09-01",
      "2026-09-15",
      "2026-09-29",
      "2026-10-13",
    ])
    expect(
      created.indices.meetingParticipantsByMeeting.get(second.id)?.[0]
        ?.attended,
    ).toBe(false)
    const changed = shiftMeeting(created, second.id, "2026-09-17", false)
    expect(dates(changed)[2]).toBe("2026-09-29")
    expect(() =>
      shiftMeeting(created, second.id, "2026-09-30", false),
    ).toThrow()
    const shifted = shiftMeeting(changed, second.id, "2026-09-18", true)
    expect(dates(shifted)[2]).toBe("2026-09-30")
    const extra = planMeeting(shifted, m.id, "2026-09-10")
    const inserted = series(extra, m.id).list[1]!
    expect(dates(extra)[2]).toBe("2026-09-18")
    expect(dates(deleteMeeting(extra, inserted.id))).toEqual(dates(shifted))
  })
  it("neemt ook bij een vooraf aangemaakte reeks doorgeschoven punten één keer mee", () => {
    const { state, record: m } = setup()
    const planned = planMeeting(state, m.id, "2026-09-15", 2)
    const next = series(planned, m.id).list[1]!
    const added = freePoint(planned, m.id, "Later")
    const point = added.indices.agendaItemsByMeeting.get(m.id)![0]!
    const finished = closeMeeting(
      setPoint(added, point.id, { discussionStatus: "Doorgeschoven" }),
      m.id,
      "",
      true,
    )
    expect(
      finished.indices.agendaItemsByMeeting.get(next.id)?.map((p) => p.title),
    ).toEqual(["Later"])
  })
})
it("koppelt na afsluiten zonder het verslag of de agenda te herschrijven", () => {
  const { record: m, state } = setup()
  const added = freePoint(state, m.id, "Nog te plaatsen")
  const item = added.indices.agendaItemsByMeeting.get(m.id)![0]!
  const written = new ProjectJournalService().executeMeetingComposer(
    added,
    item.id,
    "Tijdens dit overleg vastgelegd.",
  ).state
  const final = service.finalizeReport(
    service.saveDraftReport(written, m.id).state,
    m.id,
  ).state
  const linked = connectPoint(final, item.id, testIds.projectOne)
  expect(linked.records.reportItems).toEqual(final.records.reportItems)
  expect(linked.records.agendaItems).toEqual(final.records.agendaItems)
  expect(linked.indices.topicById.get(item.objectId!)?.projectId).toBe(
    testIds.projectOne,
  )
})
it("herstelt de dag van een maandreeks na februari", () => {
  const { record: m, state } = service.createMeeting(
    createPortfolioTestSession().state,
    {
      title: "Planning",
      type: "Team",
      scopeType: "Portfolio",
      status: "Concept",
      date: "2027-01-31" as LocalDate,
      cadence: "month",
      participants: [],
    },
  )
  const planned = planMeeting(state, m.id, "2027-02-28", 2)
  expect(series(planned, m.id).list.map((x) => x.date)).toEqual([
    "2027-01-31",
    "2027-02-28",
    "2027-03-31",
  ])
})

it("houdt een extra overleg apart en vult een voorbereide reguliere agenda aan zonder dubbels", async () => {
  const { state, record: m } = setup()
  const planned = planMeeting(state, m.id, "2026-09-15", 2)
  const next = series(planned, m.id).list[1]!
  const ready = freePoint(planned, next.id, "Al voorbereid")
  const original = freePoint(ready, m.id, "Regulier onderwerp")
  const added = planMeeting(original, m.id, "2026-09-08")
  const extra = series(added, m.id).list[1]!
  expect(extra.extraSession).toBe(true)
  expect(series(added, m.id).list.map((x) => x.number)).toEqual([
    "T-01",
    "T-01A",
    "T-02",
    "T-03",
  ])
  expect(added.indices.agendaItemsByMeeting.get(extra.id) ?? []).toHaveLength(0)
  const done = closeMeeting(added, m.id, "", true)
  expect(done.indices.agendaItemsByMeeting.get(extra.id) ?? []).toHaveLength(0)
  const first = done.indices.agendaItemsByMeeting.get(m.id)![0]!
  const overlapping = service.saveAgendaItem(done, extra.id, {
    objectType: "Topic",
    objectId: first.objectId!,
    title: first.title,
    discussionStatus: "Besproken",
  }).state
  const result = closeMeeting(
    freePoint(overlapping, extra.id, "Extra onderwerp"),
    extra.id,
    "",
    true,
  )
  expect(
    result.indices.agendaItemsByMeeting.get(next.id)?.map((x) => x.title),
  ).toEqual(["Al voorbereid", "Regulier onderwerp", "Extra onderwerp"])
  const gateway = new JsonDataFileGateway()
  const file = await gateway.export(result)
  expect(
    JSON.parse(file.text).records.meetings.find(
      (x: { id: string }) => x.id === extra.id,
    ).extraSession,
  ).toBe(true)
  const imported = await gateway.importText(file.text, "reeks.json")
  expect(imported.hasBlockingIssues, JSON.stringify(imported.issues)).toBe(
    false,
  )
})
