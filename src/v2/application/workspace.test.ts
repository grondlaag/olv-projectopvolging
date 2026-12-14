// @vitest-environment node
import { describe, expect, it } from "vitest"
import {
  addChapter,
  addPerson,
  addProject,
  addTopic,
  current,
  lookup,
  startWorkspace,
  write,
} from "../domain/journal"
import { capture, closeAction, minutes, relocate } from "./workspace"

function setup() {
  let seq = 0
  const { workspace, authorId } = startWorkspace(() => String(++seq), "Bram")
  const change = { authorId, at: "2026-12-14T09:00:00Z" }
  const project = {
    id: "p",
    chapterId: "h",
    code: "P01",
    title: "Renovatie",
    generalTopicId: "alg",
  }
  const w = addProject(addChapter(workspace, "h", "Gebouwen"), project)
  return { workspace, project, change, w: addPerson(w, "a", "Anna") }
}
describe("Lege werkruimte v2", () => {
  it("begint zonder operationele gegevens en maakt per project één algemeen topic", () => {
    const { workspace, w, project } = setup()
    expect(workspace.entries.size).toBe(0)
    expect(workspace.projects.size).toBe(1)
    expect(lookup(workspace.projects, workspace.inboxId).code).toBe("000")
    expect([...w.topics.values()].map((t) => t.code)).toEqual(["000", "000"])
    expect(() =>
      addTopic(w, {
        id: "extra",
        code: "000",
        projectId: "p",
        title: "Dubbel",
      }),
    ).toThrow()
    expect(() =>
      addProject(w, {
        ...project,
        id: "q",
        generalTopicId: "b",
        code: " p01 ",
      }),
    ).toThrow()
    expect(() => addProject(w, { ...project, chapterId: "onbekend" })).toThrow()
  })
  it("verplaatst een losse actie en behoudt de oorspronkelijke versie en het verslag", () => {
    const { w, change } = setup()
    const first = capture(w, {
      ...change,
      id: "x",
      content: { kind: "action", ownerId: "a", text: "Controleer deur" },
    })
    expect(current(lookup(first.entries, "x")).topicId).toBe(
      lookup(w.projects, w.inboxId).generalTopicId,
    )
    const report = minutes(first, ["x"])
    const moved = relocate(first, "x", 1, "alg", change)
    expect(lookup(moved.entries, "x").history).toHaveLength(2)
    expect(minutes(moved, ["x"]).followUp[0]?.actions[0]?.project).toBe(
      "Renovatie",
    )
    expect(() => relocate(moved, "x", 1, "alg", change)).toThrow(/intussen/)
    const closed = closeAction(moved, "x", 2, change)
    expect(minutes(closed, ["x"]).followUp).toEqual([])
    expect(report.followUp[0]?.actions[0]?.project).toBe("Algemeen")
    expect(() => closeAction(closed, "x", 3, change)).toThrow()
  })
  it("deelt één bron tussen verslag en journaal en groepeert enkel de gekozen acties", () => {
    const { w, change } = setup()
    let state = capture(w, {
      ...change,
      id: "n",
      projectId: "p",
      content: { kind: "update", text: "Opmeting" },
    })
    for (const ownerId of ["a", change.authorId, "andere"]) {
      state = capture(state, {
        ...change,
        id: ownerId,
        content: {
          kind: "action",
          ownerId: ownerId === "andere" ? "a" : ownerId,
          text: "Taak " + ownerId,
        },
      })
    }
    state = write(
      state,
      "n",
      {
        ...change,
        topicId: "alg",
        kind: "update",
        text: "Aangepast in overleg",
      },
      1,
    )
    const doc = minutes(state, [change.authorId, "n", "a", "a"])
    expect(doc.points).toEqual([
      { id: "n", kind: "update", text: "Aangepast in overleg" },
    ])
    expect(doc.followUp.map((g) => g.name)).toEqual(["Anna", "Bram"])
    expect(doc.followUp.flatMap((g) => g.actions.map((a) => a.id))).toEqual([
      "a",
      change.authorId,
    ])
    expect(lookup(state.entries, "n").history[0]?.text).toBe("Opmeting")
  })
  it("weigert ongeldige koppelingen en dubbele invoer zonder gegevensverlies", () => {
    const { w, change } = setup()
    const input = {
      ...change,
      id: "q",
      topicId: "alg",
      content: { kind: "question", text: "Wanneer?" },
    } as const
    const next = capture(w, input)
    expect(() => capture(next, input)).toThrow()
    expect(() => capture(w, { ...input, projectId: w.inboxId })).toThrow()
    expect(() =>
      capture(w, {
        ...input,
        content: { kind: "action", text: "Doen", ownerId: "?" },
      }),
    ).toThrow()
    expect(() =>
      capture(w, { ...input, content: { kind: "decision", text: " " } }),
    ).toThrow()
    expect(w.entries.size).toBe(0)
  })
})
