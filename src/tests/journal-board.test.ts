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
