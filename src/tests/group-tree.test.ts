import { expect, it } from "vitest"
import {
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
