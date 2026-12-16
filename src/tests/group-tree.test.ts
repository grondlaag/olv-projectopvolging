import { projectGroups } from "../application/queries/project-groups"
import {
  nextProjectCode,
  projectInGroup,
} from "../application/services/project-start"
import { expect, it } from "vitest"
import {
  addProjectGroup,
  editGroup,
  moveNode,
  retireGroup,
} from "../application/services/group-tree"
import { JsonDataFileGateway } from "../infrastructure/json"
import { createPortfolioTestSession } from "./test-data"
import type { UUID } from "../domain"

it("bewaart zes niveaus en weigert een kring of te diepe tak", async () => {
  const gateway = new JsonDataFileGateway()
  let state = gateway.createNewSession().state
  let parent: UUID | null = null
  for (let i = 1; i <= 6; i++) {
    state = editGroup(state, "Groep " + i, parent)
    parent = state.records.chapters.at(-1)!.id
  }
  const root = state.records.chapters[0]!.id
  expect(() => editGroup(state, "Te diep", parent)).toThrow(/zes/)
  expect(() => moveNode(state, root, parent)).toThrow()
  const extra = editGroup(state, "Extra", null)
  expect(() =>
    moveNode(extra, root, extra.records.chapters.at(-1)!.id),
  ).toThrow(/zes/)
  const file = gateway.export(state)
  const result = await gateway.importText(file.text, file.fileName)
  expect(result.hasBlockingIssues).toBe(false)
  expect(result.state.records.chapters).toEqual(state.records.chapters)
})
it("verplaatst project en bewaart de toewijzingshistoriek bij archiveren", () => {
  const initial = createPortfolioTestSession().state
  const state = editGroup(initial, "Werken", null)
  const id = state.records.chapters.at(-1)!.id
  const project = state.records.projects[0]!
  const moved = moveNode(state, project.id, id)
  expect(moved.indices.projectById.get(project.id)?.chapterId).toBe(id)
  expect(moved.indices.projectById.get(project.id)?.clusterId).toBeUndefined()
  const archived = retireGroup(moved, id, project.chapterId)
  expect(archived.indices.chapterById.get(id)?.audit.active).toBe(false)
  expect(archived.indices.projectById.get(project.id)?.chapterId).toBe(
    project.chapterId,
  )
  expect(archived.records.topics).toEqual(initial.records.topics)
})

it("bewaart de zes gekozen niveaus en de koppeling na downloaden en openen", async () => {
  const gateway = new JsonDataFileGateway()
  let state = gateway.createNewSession().state
  let parent: UUID | null = null
  for (let i = 1; i <= 6; i++) {
    const group: ReturnType<typeof addProjectGroup> = addProjectGroup(
      state,
      parent,
      "Laag " + i,
      "",
      "",
    )
    state = group.state
    parent = group.record.id
  }
  expect(() => addProjectGroup(state, parent, "Extra", "", "")).toThrow(/zes/)
  expect(() => addProjectGroup(state, null, "Extra", "g-2", "")).toThrow(
    /vrije groepscode/,
  )
  const project = projectInGroup(state, parent, "  Gevel  ")
  const file = gateway.export(project.state)
  const result = await gateway.importText(file.text, file.fileName)
  expect(result.hasBlockingIssues).toBe(false)
  const records = result.state.records
  expect(
    projectGroups(records)
      .at(-1)
      ?.path.map((g) => g.title),
  ).toEqual(["Laag 1", "Laag 2", "Laag 3", "Laag 4", "Laag 5", "Laag 6"])
  expect(records.projects[0]).toMatchObject({
    chapterId: records.chapters[0]!.id,
    clusterId: parent,
    title: "Gevel",
    code: "P-001",
  })
  expect(records.projectClusterHistory).toEqual(
    project.state.records.projectClusterHistory,
  )
  expect(records.projectClusterHistory).toHaveLength(1)
})

it("kiest een vrije code en maakt geen zichtbare groep aan voor losse projecten", () => {
  const state = new JsonDataFileGateway().createNewSession().state
  expect(() => projectInGroup(state, null, "  ")).toThrow(/projectnaam/)
  expect(state.records.chapters).toHaveLength(0)
  const first = projectInGroup(state, null, "Dak")
  const second = projectInGroup(first.state, null, "Deuren")
  const records = second.state.records
  expect(records.chapters).toHaveLength(1)
  expect(projectGroups(records)).toEqual([])
  records.projects[0]!.code = " p-001 "
  records.projects[0]!.audit.active = false
  records.projects[1]!.code = "P-003"
  expect(nextProjectCode(records)).toBe("P-002")
})

it("herstelt ook een eerder verplaatste tak bij archiveren en behoudt de groepshistoriek", async () => {
  const gateway = new JsonDataFileGateway()
  const source = createPortfolioTestSession().state
  const root = source.records.chapters[0]!.id
  const sub = source.records.clusters[0]!.id
  const target = editGroup(source, "Nieuwe tak", null)
  const id = target.records.chapters.at(-1)!.id
  const nested = addProjectGroup(target, sub, "Details", "DT", "")
  const base = projectInGroup(
    nested.state,
    nested.record.id,
    "Onderdelen",
  ).state
  for (const destination of [id, null]) {
    const moved = moveNode(base, sub, destination)
    const expected =
      destination ?? moved.records.chapters.find((c) => c.code === "H-000")!.id
    expect(moved.records.clusters.every((c) => c.chapterId === expected)).toBe(
      true,
    )
    expect(
      moved.records.projects
        .filter((p) => p.clusterId)
        .every((p) => p.chapterId === expected),
    ).toBe(true)
  }
  // Simulate a file saved before storage chapters followed visible moves.
  base.records.clusters[0]!.parentGroupId = id
  const result = retireGroup(base, root, id)
  expect(result.indices.chapterById.get(root)?.audit.active).toBe(false)
  expect(result.records.projects.every((p) => p.chapterId === id)).toBe(true)
  expect(result.records.projectClusterHistory).toEqual(
    base.records.projectClusterHistory,
  )
  expect(result.records.topics).toEqual(base.records.topics)
  const file = gateway.export(result)
  expect(
    (await gateway.importText(file.text, file.fileName)).hasBlockingIssues,
  ).toBe(false)
})
it("laat alleen een project zonder verwijzingen definitief verwijderen", async () => {
  const { deleteEmptyProject } =
    await import("../application/services/dossier-conversion")
  const base = createPortfolioTestSession().state
  expect(() => deleteEmptyProject(base, base.records.projects[0]!.id)).toThrow()
  const newItem = projectInGroup(base, null, "Leeg")
  const id = newItem.state.records.projects.at(-1)!.id
  expect(
    deleteEmptyProject(newItem.state, id).indices.projectById.has(id),
  ).toBe(false)
})
