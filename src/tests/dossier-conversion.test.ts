// @vitest-environment node
import { describe, it, expect } from "vitest"
import { createPortfolioTestSession, testIds as ids } from "./test-data"
import {
  prepareConversion,
  conversionTarget,
} from "../application/services/dossier-conversion"
import {
  normalizeDomainState,
  MeetingManagementService,
  ProjectJournalService,
} from "../application/services"
import { JsonDataFileGateway } from "../infrastructure/json"
import type { LocalDate, UUID } from "../domain"
import { insertSubject } from "../application/services/meeting-workflow"

const promote = {
  kind: "promote",
  topicId: ids.topicCritical,
  chapterId: ids.chapter,
  code: "P-420",
} as const
const merge = {
  kind: "merge",
  projectId: ids.projectThree,
  destination: ids.projectOne,
} as const
const service = new MeetingManagementService()
const journal = new ProjectJournalService()
const date = "2026-10-10" as LocalDate
const base = () => createPortfolioTestSession().state
const uuid = () => crypto.randomUUID() as UUID
describe("dossiers omzetten", () => {
  it("verplaatst topic, vraag, actie, planning en budget met behoud van ID en heropent JSON", async () => {
    const initial = base()
    const { state, record } = journal.addDecisionRequest(
      initial,
      ids.projectOne,
      "Topic",
      ids.topicCritical,
      "Kleur?",
      [],
    )
    const r = structuredClone(state.records)
    r.planning[0]!.topicId = ids.topicCritical
    r.budgets.push({
      id: uuid(),
      date,
      projectId: ids.projectOne,
      topicId: ids.topicCritical,
      type: "Raming",
      category: "Algemeen",
      status: "Concept",
      amountCents: 10000,
      description: "Raming",
      audit: r.projects[0]!.audit,
    })
    const before = normalizeDomainState(r)
    const plan = prepareConversion(before, promote)
    expect(before.indices.topicById.get(ids.topicCritical)?.projectId).toBe(
      ids.projectOne,
    )
    expect(plan).toMatchObject({ planning: 1, budgets: 1, topics: 1 })
    const gateway = new JsonDataFileGateway()
    const imported = await gateway.importText(
      (await gateway.export(plan.state)).text,
      "voorbeeld.json",
    )
    expect(imported.hasBlockingIssues).toBe(false)
    const after = imported.state.records
    expect(
      after.topics.find((t) => t.id === ids.topicCritical)?.projectId,
    ).toBe(plan.destination.id)
    expect(after.planning[0]?.projectId).toBe(plan.destination.id)
    expect(after.budgets[0]?.projectId).toBe(plan.destination.id)
    expect(after.actions).toEqual(initial.records.actions)
    expect(
      JSON.parse(after.evidence.find((x) => x.id === record!.id)!.description!)
        .projectId,
    ).toBe(plan.destination.id)
  })
  it("behoudt het brondossier, verplaatst algemene bijdragen en hernummerde topics en laat het doel ongemoeid", async () => {
    const r = structuredClone(base().records)
    const project = r.projects.find((p) => p.id === merge.projectId)!
    const update = { ...r.updates[0]!, id: uuid(), objectId: project.id }
    r.updates.push(update)
    project.currentUpdateId = update.id
    r.topics.find((t) => t.id === ids.topicNormal)!.code = r.topics[0]!.code
    const result = prepareConversion(normalizeDomainState(r), merge)
    expect(result.changedCodes).toHaveLength(1)
    const after = result.state
    expect(after.indices.projectById.get(project.id)?.status).toBe("Afgesloten")
    expect(after.indices.updateById.get(update.id)).toMatchObject({
      objectType: "Topic",
      objectId: result.topicId,
    })
    expect(after.indices.topicById.get(ids.topicNormal)?.projectId).toBe(
      ids.projectOne,
    )
    expect(after.indices.topicById.get(ids.topicCritical)?.code).toBe(
      r.topics[0]!.code,
    )
    expect(
      after.records.actions.find((a) => a.code === "ACT-003")?.objectId,
    ).toBe(result.topicId)
    const gateway = new JsonDataFileGateway()
    const reopened = await gateway.importText(
      (await gateway.export(after)).text,
      "voorbeeld.json",
    )
    expect(reopened.hasBlockingIssues).toBe(false)
    expect(conversionTarget(reopened.state, project.id)?.currentUpdateId).toBe(
      update.id,
    )
    expect(() => prepareConversion(after, merge)).toThrow()
  })
  it("blokkeert een gesplitste afhankelijkheid, dubbele code en projectbrede planning", () => {
    const r = structuredClone(base().records)
    const first = r.planning[0]!
    const second = { ...first, id: uuid(), topicId: ids.topicCritical }
    r.planning.push(second)
    r.planningDependencies.push({
      id: uuid(),
      predecessorPlanningId: first.id,
      successorPlanningId: second.id,
      type: "FinishToStart",
      audit: first.audit,
    })
    expect(() => prepareConversion(normalizeDomainState(r), promote)).toThrow(
      /zelfde project/,
    )
    expect(() =>
      prepareConversion(base(), { ...promote, code: "prj-001" }),
    ).toThrow()
    expect(() =>
      prepareConversion(base(), {
        ...merge,
        projectId: ids.projectOne,
        destination: ids.projectThree,
      }),
    ).toThrow(/planning/)
  })
  it("blokkeert een verhuizing buiten een conceptagenda en bewaart het definitieve verslag", () => {
    const meeting = service.createMeeting(base(), {
      scopeType: "Project",
      scopeId: ids.projectOne,
      type: "Werf",
      title: "Werf",
      status: "Concept",
      date,
      chairActorId: ids.actorOne,
      participants: [],
    })
    const point = service.saveAgendaItem(meeting.state, meeting.record.id, {
      objectType: "Topic",
      objectId: ids.topicCritical,
      title: "Inkom",
      discussionStatus: "Besproken",
    })
    expect(() => prepareConversion(point.state, promote)).toThrow()
    const entry = journal.executeMeetingComposer(
      point.state,
      point.record.id,
      "Inkom open",
    )
    const draft = service.saveDraftReport(entry.state, meeting.record.id)
    const final = service.finalizeReport(draft.state, meeting.record.id)
    const result = prepareConversion(final.state, promote)
    expect(result.state.records.reportItems).toEqual(
      final.state.records.reportItems,
    )
    expect(
      result.state.records.updates.find((x) => x.text === "Inkom open")
        ?.meetingId,
    ).toBe(meeting.record.id)
  })
  it("promoveert varia maar beschermt P-000", () => {
    const meeting = service.createMeeting(base(), {
      scopeType: "Portfolio",
      type: "Team",
      title: "Team",
      status: "Concept",
      date,
      participants: [],
    })
    const added = insertSubject(
      meeting.state,
      meeting.record.id,
      "Los punt",
      "new:",
    )
    const topicId = added.state.indices.agendaItemById.get(added.id)!.objectId!
    const result = prepareConversion(added.state, { ...promote, topicId })
    expect(result.destination.title).toBe("Los punt")
    expect(() =>
      prepareConversion(added.state, { ...merge, projectId: result.source.id }),
    ).toThrow(/P-000/)
  })
})

it("voegt twee dossiers samen zonder een extra topic te maken en behoudt de oorspronkelijke stand", async () => {
  const state = base()
  const source = state.indices.projectById.get(ids.projectThree)!
  const update = {
    ...state.records.updates[0]!,
    id: uuid(),
    objectType: "Project" as const,
    objectId: source.id,
  }
  state.records.updates.push(update)
  source.currentUpdateId = update.id
  source.site = "Testcampus"
  const result = prepareConversion(state, { ...merge, combine: true })
  expect(result.differences).toContain("Site")
  const r = result.state.records
  expect(r.topics).toHaveLength(state.records.topics.length)
  expect(r.topics.some((t) => t.projectId === source.id)).toBe(false)
  expect(result.state.indices.updateById.get(update.id)?.objectId).toBe(
    ids.projectOne,
  )
  expect(source.status).not.toBe("Afgesloten")
  expect(result.state.indices.projectById.get(source.id)?.status).toBe(
    "Afgesloten",
  )
  const gateway = new JsonDataFileGateway()
  const file = gateway.export(result.state)
  expect(
    (await gateway.importText(file.text, file.fileName)).hasBlockingIssues,
  ).toBe(false)
})

it("bewaart de oude fiche en groepshistoriek bij het doel en weigert andere verwijzingen", async () => {
  const { deleteEmptyProject } =
    await import("../application/services/dossier-conversion")
  const state = base()
  const source = state.indices.projectById.get(ids.projectThree)!
  const history = {
    id: uuid(),
    projectId: source.id,
    clusterId: ids.cluster,
    validFrom: date,
    validTo: date,
    audit: source.audit,
  }
  state.records.projectClusterHistory.push(history)
  const merged = prepareConversion(state, { ...merge, combine: true }).state
  const gateway = new JsonDataFileGateway()
  const file = gateway.export(merged)
  const opened = await gateway.importText(file.text, file.fileName)
  expect(opened.hasBlockingIssues).toBe(false)
  const next = deleteEmptyProject(opened.state, source.id)
  const exportFile = gateway.export(next)
  const result = await gateway.importText(exportFile.text, exportFile.fileName)
  expect(result.hasBlockingIssues).toBe(false)
  expect(result.state.indices.projectById.has(source.id)).toBe(false)
  const marker = result.state.records.evidence.find(
    (e) => e.type === "ProjectMerge" && e.objectId === ids.projectOne,
  )!
  expect(JSON.parse(marker.description!).archivedSource).toMatchObject({
    project: { code: source.code },
    history: [history],
  })
  expect(() => deleteEmptyProject(merged, ids.projectOne)).toThrow(/topics/)
  expect(merged.indices.projectById.has(source.id)).toBe(true)
})
