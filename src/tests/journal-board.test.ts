import { describe, it, expect } from "vitest"
import { createPortfolioTestSession, testIds } from "./test-data"
import {
  contribute,
  relocate,
  organize,
  layout,
} from "../application/services/journal-board"
import { ProjectJournalService } from "../application/services/project-journal-service"
import { buildProjectJournalWorkspace } from "../application/queries/project-journal-query"
import type { LocalDate } from "../domain"
const { projectOne: p, topicCritical: t, actorOne } = testIds
const options = {
  priority: "Hoog" as const,
  actor: actorOne,
  current: false,
  photo: "",
  reference: "",
}
const day = "2026-12-12" as LocalDate
describe("Journaal en systeemtopic", () => {
  it("verplaatst een vraag en haar beslissing samen in beide richtingen", () => {
    const a = contribute(
      createPortfolioTestSession().state,
      p,
      p,
      "decision_request",
      "Is de kleur goed?",
      options,
    )
    const req = a.records.evidence.at(-1)!
    const b = new ProjectJournalService().resolveDecisionRequest(
      a,
      req.id,
      undefined,
      "Blauw",
    ).state
    const decision = b.records.updates.at(-1)!
    const c = relocate(b, p, decision.id, t)
    const w = buildProjectJournalWorkspace(c, p, day)!
    expect(
      w.activeTopics.find((m) => m.topic.id === t)?.entries.map((e) => e.id),
    ).toEqual(expect.arrayContaining([decision.id, req.id]))
    expect(
      w.pendingDecisionRequests.some((r) => r.evidence.id === req.id),
    ).toBe(false)
    const d = relocate(c, p, req.id, p)
    expect(
      buildProjectJournalWorkspace(d, p, day)!.projectEntries.map((e) => e.id),
    ).toEqual(expect.arrayContaining([decision.id, req.id]))
    expect(d.indices.updateById.get(decision.id)?.audit.createdAt).toBe(
      decision.audit.createdAt,
    )
  })
  it("behoudt eigenaar, datum en historiek en weigert andere projecten of gesloten topics", () => {
    const s = contribute(
      createPortfolioTestSession().state,
      p,
      t,
      "action",
      "Nakijken",
      { ...options, deadline: day },
    )
    const a = s.records.actions.at(-1)!
    expect(() => relocate(s, p, a.id, testIds.topicNormal)).toThrow()
    expect(() => relocate(s, p, a.id, testIds.topicClosed)).toThrow()
    const moved = relocate(s, p, a.id, p)
    expect(moved.indices.actionById.get(a.id)).toMatchObject({
      objectId: p,
      objectType: "Project",
      deadline: day,
      ownerActorId: actorOne,
    })
    expect(moved.records.actionHistory).toEqual(s.records.actionHistory)
    expect(s.indices.actionById.get(a.id)?.objectId).toBe(t)
  })
  it("houdt de actuele stand gekoppeld en wijzigt geen topiccodes", () => {
    const a = contribute(
      createPortfolioTestSession().state,
      p,
      p,
      "update",
      "Stand",
      { ...options, current: true },
    )
    expect(() => relocate(a, p, a.records.updates.at(-1)!.id, t)).toThrow(
      /actuele stand/,
    )
    const b = organize(a, p, [t], t, undefined, true)
    expect(layout(b, p, [t]).pins.has(t)).toBe(true)
    expect(a.records.topics).toEqual(b.records.topics)
  })
})

it("houdt verborgen posities, codes en de punaise onafhankelijk van slepen", () => {
  const service = new ProjectJournalService()
  const first = service.createTopic(
    createPortfolioTestSession().state,
    p,
    "Inkom",
  )
  const second = service.createTopic(first.state, p, "Tussenruimte")
  const third = service.createTopic(second.state, p, "Liften")
  const ids = [third.record!.id, second.record!.id, first.record!.id, t]
  const initial = layout(third.state, p, ids).order
  const [a, b, c, d] = initial as [typeof t, typeof t, typeof t, typeof t]
  const ordered = organize(third.state, p, [a, c], c, a)
  expect(layout(ordered, p, ids).order).toEqual([c, b, a, d])
  const pinned = organize(ordered, p, ids, b, undefined, true)
  expect(layout(pinned, p, ids).order).toEqual([b, c, a, d])
  expect(organize(pinned, p, ids, c, b)).toBe(pinned)
  expect(organize(pinned, p, ids, b, undefined)).toBe(pinned)
  const both = organize(pinned, p, ids, d, undefined, true)
  const moved = organize(both, p, ids, d, undefined)
  expect(layout(moved, p, ids).order).toEqual([b, d, c, a])
  expect(layout(moved, p, ids).pins).toEqual(new Set([b, d]))
  expect(moved.records.topics).toEqual(third.state.records.topics)
})
