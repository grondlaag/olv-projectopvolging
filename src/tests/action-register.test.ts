import { expect, it } from "vitest"
import { changeAction } from "../application/services"
import { buildProjectPlanningModel } from "../application/queries/planning-query"
import { createPortfolioTestSession, testIds } from "./test-data"
import type { LocalDate, UUID } from "../domain"

it("projecteert een bewerkte deadline één keer en bewaart de overige actiegegevens", () => {
  const { state } = createPortfolioTestSession()
  const original = state.records.actions[1]!
  const deadline = "2027-01-15" as LocalDate
  const assigned = changeAction(state, original.id, {
    ownerActorId: testIds.actorTwo,
  })
  const changed = changeAction(assigned, original.id, { deadline })
  expect(changed.indices.actionById.get(original.id)).toMatchObject({
    ownerActorId: testIds.actorTwo,
    deadline,
    objectId: original.objectId,
  })
  expect(changeAction(changed, original.id, { deadline })).toBe(changed)
  const projected = (s: typeof state) =>
    buildProjectPlanningModel(s, testIds.projectOne, "2026-12-01")?.rows.filter(
      (row) => row.actionId === original.id,
    )
  expect(projected(changed)).toEqual([
    expect.objectContaining({ endDate: deadline }),
  ])
  const cleared = changeAction(changed, original.id, { deadline: "" })
  expect(projected(cleared)).toEqual([])
  expect(cleared.records.planning).toEqual(state.records.planning)
  expect(() =>
    changeAction(cleared, original.id, { ownerActorId: "missing" as UUID }),
  ).toThrow()
  expect(cleared.indices.actionById.get(original.id)?.ownerActorId).toBe(
    testIds.actorTwo,
  )
})
