import { describe, expect, it } from "vitest"
import { PlanningManagementService } from "../application/services"
import { buildPlanningJournal } from "../application/queries/planning-journal-query"
import { buildGlobalSearchResults } from "../application/queries/global-search-query"
import { JsonDataFileGateway } from "../infrastructure/json"
import type { LocalDate } from "../domain"
import { createPortfolioTestSession, testIds } from "./test-data"

describe("planningprojectie en zoeken", () => {
  it("projecteert mijlpalen en betekenisvolle wijzigingen zonder journalrecords te dupliceren", async () => {
    const service = new PlanningManagementService()
    const created = service.createMilestone(
      createPortfolioTestSession().state,
      {
        projectId: testIds.projectOne,
        name: "Voorlopige oplevering",
        date: "2026-10-01" as LocalDate,
        status: "Gepland",
      },
    )
    const originalCounts = [
      created.state.records.updates.length,
      created.state.records.evidence.length,
    ]
    expect(
      buildPlanningJournal(created.state, testIds.projectOne).some(
        (item) => item.sourceId === created.record.id,
      ),
    ).toBe(true)
    const renamed = service.updateMilestone(created.state, created.record.id, {
      ...created.record,
      name: "Oplevering gebouw",
    })
    expect(
      buildPlanningJournal(renamed.state, testIds.projectOne).filter(
        (item) => item.sourceId === created.record.id,
      ),
    ).toHaveLength(1)
    const moved = service.updateMilestone(renamed.state, created.record.id, {
      ...renamed.record,
      date: "2026-11-01" as LocalDate,
      status: "Behaald",
    })
    const items = buildPlanningJournal(moved.state, testIds.projectOne).filter(
      (item) => item.sourceId === created.record.id,
    )
    expect(items).toHaveLength(2)
    expect(
      items.some((item) => item.detail.includes("2026-10-01 → 2026-11-01")),
    ).toBe(true)
    expect(
      items.every((item) =>
        item.route.includes(`inspect=${created.record.id}`),
      ),
    ).toBe(true)
    expect([
      moved.state.records.updates.length,
      moved.state.records.evidence.length,
    ]).toEqual(originalCounts)
    const gateway = new JsonDataFileGateway()
    const reopened = await gateway.importText(
      gateway.export(moved.state).text,
      "planning.json",
    )
    expect(reopened.hasBlockingIssues).toBe(false)
    expect(buildPlanningJournal(reopened.state, testIds.projectOne)).toEqual(
      buildPlanningJournal(moved.state, testIds.projectOne),
    )
  })

  it("vindt actoren zonder diakritische tekens en oude T-referenties", () => {
    const state = createPortfolioTestSession().state
    expect(
      buildGlobalSearchResults(state, "coordinator").some(
        (item) => item.type === "Actor",
      ),
    ).toBe(true)
    expect(
      buildGlobalSearchResults(state, "T-001").some(
        (item) => item.type === "Topic",
      ),
    ).toBe(true)
  })
})
