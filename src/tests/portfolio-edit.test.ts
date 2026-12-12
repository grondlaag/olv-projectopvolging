import { expect, it } from "vitest"
import { editPortfolio } from "../application/services/portfolio-edit"
import { createPortfolioTestSession, testIds } from "./test-data"
const id = testIds.projectOne
it("wijzigt meerdere cellen samen en behoudt de oorspronkelijke gegevens", () => {
  const { state } = createPortfolioTestSession()
  const original = state.indices.projectById.get(id)!
  const next = editPortfolio(state, [
    { id, column: "progressPercent", value: "46,5%" },
    { id, column: "plannedEndDate", value: "12/04/2028" },
    { id: testIds.projectTwo, column: "site", value: "West" },
  ])
  expect(next.indices.projectById.get(id)).toMatchObject({
    code: original.code,
    progressPercent: 46.5,
    plannedEndDate: "2028-04-12",
  })
  expect(next.indices.projectById.get(testIds.projectTwo)?.site).toBe("West")
  expect(original.progressPercent).not.toBe(46.5)
})
it.each([
  ["title", ""],
  ["status", "Onbekend"],
  ["code", "P-999"],
  ["plannedEndDate", "31/02/2027"],
  ["progressPercent", "101"],
  ["coordinator", "Onbekend"],
])(
  "weigert de hele reeks bij een ongeldige waarde voor %s",
  (column, value) => {
    const { state } = createPortfolioTestSession()
    const before = JSON.stringify(state.records)
    expect(() =>
      editPortfolio(state, [
        { id, column: "site", value: "West" },
        { id: testIds.projectTwo, column, value },
      ]),
    ).toThrow()
    expect(JSON.stringify(state.records)).toBe(before)
  },
)
