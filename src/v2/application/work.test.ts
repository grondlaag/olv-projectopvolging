// @vitest-environment node
import { expect, it } from "vitest"
import { startWorkspace, addPerson } from "../domain/journal"
import { capture } from "./workspace"
import { plan, rename, actions, rows, storeMeeting, meetingText } from "./work"

function setup() {
  let seq = 0
  const { workspace, authorId } = startWorkspace(() => String(++seq), "Bram")
  const change = { authorId, at: "2026-12-14T09:00:00Z" }
  const w = capture(addPerson(workspace, "a", "Anna"), {
    ...change,
    id: "act",
    content: { kind: "action", ownerId: "a", text: "Controle" },
  })
  return capture(w, {
    ...change,
    id: "note",
    content: { kind: "update", text: "Besproken" },
  })
}
it("valideert en wist een projectperiode", () => {
  const w = setup()
  for (const end of ["2026-02-29", "2026-01-01"])
    expect(() => plan(w, w.inboxId, { start: "2026-02-01", end })).toThrow()
  const next = plan(w, w.inboxId, { start: "2026-02-01", end: "" })
  expect(next.periods?.size).toBe(1)
  expect(plan(next, w.inboxId, { start: "", end: "" }).periods?.size).toBe(0)
})
it("volgt de eigenaar in concept en bewaart de definitieve tekst", () => {
  const w = setup()
  const m = {
    id: "m",
    title: "Werf",
    date: "2026-12-15",
    selection: ["act", "note", "act"],
  }
  const draft = storeMeeting(w, m)
  expect(draft.meetings?.get("m")?.selection).toEqual(["act", "note"])
  expect(() => rename(w, "a", "bram")).toThrow()
  const next = rename(draft, "a", "Lien")
  expect(actions(rows(next), "a").map((r) => r.search)).toEqual([
    expect.stringContaining("lien"),
  ])
  expect(meetingText(next, m)).toMatch(/Besproken[\s\S]*Lien[\s\S]*Controle/)
  const frozen = storeMeeting(next, m, true)
  expect(
    meetingText(rename(frozen, "a", "Eva"), frozen.meetings!.get("m")!),
  ).toContain("Lien")
  expect(() => storeMeeting(frozen, m)).toThrow()
  expect(() => storeMeeting(w, { ...m, selection: [] }, true)).toThrow()
})
