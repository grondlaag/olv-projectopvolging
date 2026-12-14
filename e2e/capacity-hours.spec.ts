import { readFile } from "node:fs/promises"
import { expect, test } from "@playwright/test"

test("projectfilter bewaart totale belasting en detail op smalle schermen", async ({
  page,
}, info) => {
  const data = JSON.parse(
    await readFile("src/tests/fixtures/json/small-valid.json", "utf8"),
  )
  const r = data.records
  const audit = r.projects[0].audit
  const id = "81000000-0000-4000-8000-000000000001"
  r.resources = [
    {
      id,
      audit,
      type: "human",
      name: "Team A",
      capacityFte: 1,
      projectAvailabilityFte: 0.5,
      weeklyCapacityHours: 38,
      availabilityExceptions: [],
    },
  ]
  r.resourceAssignments = r.projects
    .slice(0, 2)
    .map((p: { id: string }, i: number) => ({
      id: "82000000-0000-4000-8000-00000000000" + i,
      projectId: p.id,
      resourceId: id,
      resourceType: "human",
      allocationMode: "hours",
      allocation: i ? 12 : 10,
      startDate: "2026-09-07",
      endDate: i ? "2026-09-11" : "2026-09-18",
      audit,
    }))
  await page.goto("/#/dashboard")
  await page.getByRole("button", { name: "JSON openen", exact: true }).click()
  const dialog = page.getByRole("dialog", { name: "JSON-gegevensbestand" })
  await dialog.locator("input[type=file]").setInputFiles({
    name: "team.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(data)),
  })
  await expect(dialog.getByText("Blocking: 0")).toBeVisible()
  await dialog.getByRole("button", { name: "Bestand openen" }).click()
  await page.goto(
    new URL(
      "#/planning?weergave=capaciteit&project=" + r.projects[0].id,
      page.url(),
    ).href,
  )
  const board = page.getByRole("table", { name: "Capaciteit per week" })
  const cell = board.getByRole("cell").first()
  await expect(cell).toContainText("3 u tekort")
  await expect(cell).toContainText("Selectie 10 u")
  await expect(board.getByRole("cell")).toHaveCount(2)
  await page.getByLabel("Alleen conflicten").check()
  await expect(board.getByRole("cell")).toHaveCount(1)
  for (const width of [1440, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 820 })
    await page.screenshot({ path: info.outputPath("team-" + width + ".png") })
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width)
  }
  await cell.click()
  const panel = page.getByRole("dialog", { name: "Team A" })
  await expect(panel).toContainText("22 u ingepland van 19 u")
  await expect(panel).toContainText("Buiten selectie")
  await expect(panel).toContainText(r.projects[1].title)
  await panel.getByRole("button", { name: "Sluiten" }).click()
  await page.getByText("Maand", { exact: true }).click()
  await expect(
    page.getByRole("table", { name: "Capaciteit per maand" }),
  ).toContainText("Dagpiek")
})
