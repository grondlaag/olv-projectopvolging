import { it, expect } from "vitest"
import { startWorkspace } from "../domain/journal"
import { saveProject, suggestCode } from "./projects"

it("kent een vrije code en een eigen algemeen topic toe zonder extra invoer", () => {
  let i = 0
  const id = () => String(++i)
  const { workspace: w } = startWorkspace(id, "Test")
  const a = saveProject(w, { title: "  Noord  " }, id)
  expect(a.project).toMatchObject({
    title: "Noord",
    code: "001",
    chapterId: w.projects.get(w.inboxId)!.chapterId,
  })
  expect(a.workspace.topics.get(a.project.generalTopicId)?.code).toBe("000")
  const b = saveProject(
    a.workspace,
    { title: "Zuid", chapter: "Bouw", code: "003" },
    id,
  )
  expect(suggestCode(b.workspace)).toBe("002")
  const c = saveProject(
    b.workspace,
    { title: "Noord", chapter: "bouw", location: "Lokaal 1" },
    id,
    a.project.id,
  )
  expect(c.workspace.chapters.size).toBe(2)
  expect(c.project.generalTopicId).toBe(a.project.generalTopicId)
  expect(c.workspace.topics.size).toBe(3)
  expect(() => saveProject(w, { title: "  " }, id)).toThrow()
  expect(() => saveProject(w, { title: "Dubbel", code: "000" }, id)).toThrow()
  expect(() =>
    saveProject(w, { title: "Overschrijven" }, id, w.inboxId),
  ).toThrow()
})
