import { readFile } from "node:fs/promises"
import { expect, test } from "@playwright/test"

test("fasetabel en balken delen de voorvertoning en bewaren de brontoewijzing", async ({
  page,
}, info) => {
  await page.clock.setFixedTime(new Date("2026-09-10T12:00:00Z"))
  const data = JSON.parse(
    await readFile("src/tests/fixtures/json/small-valid.json", "utf8"),
  )
  const r = data.records
  const { audit, id: projectId } = r.projects[0]
  const id = (n: number) => "84000000-0000-4000-8000-00000000000" + n
  const base = {
    audit,
    projectId,
    status: "Op schema",
    intensity: "Normaal",
    progressPercent: 0,
  }
  r.projectPhases = [
    {
      ...base,
      id: id(1),
      order: 1,
      name: "Ontwerp",
      startDate: "2026-09-07",
      endDate: "2026-09-11",
    },
    {
      ...base,
      id: id(2),
      order: 2,
      name: "Uitvoering",
      startDate: "2026-09-21",
      endDate: "2026-09-25",
      dependsOnPhaseId: id(1),
    },
  ]
  r.resources = [
    {
      audit,
      id: id(3),
      type: "human",
      name: "Team A",
      capacityFte: 1,
      projectAvailabilityFte: 0.5,
      weeklyCapacityHours: 38,
      availabilityExceptions: [],
    },
  ]
  r.resourceAssignments = [
    {
      audit,
      id: id(4),
      projectId,
      phaseId: id(1),
      resourceId: id(3),
      resourceType: "human",
      startDate: "2026-09-07",
      endDate: "2026-09-11",
      allocationMode: "hours",
      allocation: 12,
      extra: "behouden",
    },
  ]
  await page.goto("/#/dashboard")
  async function load(buffer: Buffer) {
    await page.getByRole("button", { name: "JSON openen", exact: true }).click()
    const dialog = page.getByRole("dialog", { name: "JSON-gegevensbestand" })
    await dialog
      .locator("input[type=file]")
      .setInputFiles({ name: "wbs.json", mimeType: "application/json", buffer })
    await expect(dialog.getByText("Blocking: 0")).toBeVisible()
    await dialog.getByRole("button", { name: "Bestand openen" }).click()
    await expect(dialog).toBeHidden()
    await expect(page).toHaveURL(/#\/dashboard$/)
    await page.goto(
      new URL("#/projects/" + projectId + "/planning", page.url()).href,
    )
  }
  await load(Buffer.from(JSON.stringify(data)))
  const start = page.getByLabel("Start Ontwerp", { exact: true })
  const allocation = page.getByLabel("Inzet Team A", { exact: true })
  const apply = page.getByRole("button", { name: "Toepassen", exact: true })
  const preview = page.getByRole("region", { name: "Wijziging controleren" })
  await expect(start).toHaveValue("2026-09-07")
  await page.getByLabel("Einde Ontwerp").fill("2026-09-21")
  await expect(preview).toContainText("Overlap met opvolger")
  await expect(apply).toBeDisabled()
  await preview.getByText("Annuleren").click()
  await allocation.fill("22")
  await expect(preview).toContainText("overbelast")
  await apply.click()
  await page.getByLabel("Toewijzing toevoegen aan Ontwerp").click()
  const assign = page.getByRole("dialog", { name: "Asset toewijzen" })
  await expect(assign.getByLabel("Fase")).toHaveValue(id(1))
  await expect(assign.getByLabel("Startdatum")).toHaveValue("2026-09-07")
  await expect(assign.getByText("Archiveren")).toHaveCount(0)
  await assign.getByText("Annuleren").click()
  const bar = page.locator(".wbs-move.planning-gantt__bar--phase").first()
  await bar.scrollIntoViewIfNeeded()
  const box = (await bar.boundingBox())!
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + box.width, y, { steps: 5 })
  await page.mouse.up()
  await expect(preview).toContainText("1 toewijzing volgt")
  await expect(start).toHaveValue("2026-09-12")
  await preview.getByText("Annuleren").click()
  await expect(start).toHaveValue("2026-09-07")
  await bar.press("Shift+ArrowRight")
  await expect(start).toHaveValue("2026-09-14")
  await bar.press("Enter")
  await expect(page.getByLabel("Start Team A")).toHaveValue("2026-09-14")
  for (const width of [1440, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 840 })
    await page.locator(".planning-gantt").scrollIntoViewIfNeeded()
    await page.screenshot({ path: info.outputPath("wbs-" + width + ".png") })
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width)
  }
  await page.setViewportSize({ width: 1440, height: 840 })
  const download = page.waitForEvent("download")
  await page.getByRole("button", { name: "JSON opslaan" }).click()
  const saved = await readFile(await (await download).path())
  const records = JSON.parse(saved.toString()).records
  expect(records.budgets).toEqual(r.budgets)
  expect(records.budgetMutations).toEqual(r.budgetMutations)
  expect(records.resourceAssignments).toMatchObject([
    { id: id(4), extra: "behouden", startDate: "2026-09-14", allocation: 22 },
  ])
  if (await page.getByLabel("Bestandsmenu").isVisible())
    await page.getByLabel("Bestandsmenu").click()
  await load(saved)
  await expect(start).toHaveValue("2026-09-14")
  await expect(allocation).toHaveValue("22")
})
