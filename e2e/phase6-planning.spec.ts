import { chooseJson } from "./choose-json"
import { resolve } from "node:path"
import { expect, test } from "@playwright/test"

test.setTimeout(120_000)

test("fase-6-hoofdflow beheert planning, Gantt en JSON-roundtrip lokaal", async ({
  page,
}) => {
  await page.goto("/#/dashboard")
  const chooser1 = await chooseJson(page)
  let importDialog = page.getByRole("dialog", { name: "JSON-gegevensbestand" })
  await chooser1.setFiles(
    resolve(process.cwd(), "src/tests/fixtures/json/small-valid.json"),
  )
  await expect(importDialog.getByText("Geen blokkerende fouten")).toBeVisible()
  await importDialog
    .getByLabel("Werken als")
    .selectOption({ label: "Testcoördinator" })
  await importDialog.getByRole("button", { name: "Bestand openen" }).click()

  await page
    .getByRole("navigation", { name: "Hoofdnavigatie" })
    .getByRole("link", { name: "Portfolio" })
    .click()
  await page
    .getByRole("button", {
      name: "PRJ-001 Synthetisch renovatieproject eigenschappen openen",
    })
    .click()
  await page.getByRole("link", { name: "Open volledig dossier" }).click()
  await page.getByLabel("Meer projectweergaven").selectOption("planning")
  await page
    .locator(".planning-gantt__labels")
    .getByRole("button", { name: /Tijdelijke toegang realiseren/ })
    .click()
  const panel = page.getByRole("dialog", { name: "Timing bewerken" })
  await panel.getByLabel("Startdatum").fill("2026-08-10")
  await panel.getByLabel("Geplande einddatum").fill("2026-09-30")
  await panel.getByLabel("Voortgang").fill("20")
  await panel.getByLabel("Status").selectOption("Op schema")
  await panel.getByRole("button", { name: "Timing opslaan" }).click()
  await expect(page.getByRole("status")).toContainText("Timing opgeslagen")
  await expect(
    page.getByRole("heading", { name: "Synthetisch renovatieproject" }),
  ).toBeVisible()
  await expect(
    page
      .getByRole("navigation", { name: "Projectdossierweergave" })
      .getByLabel("Meer projectweergaven"),
  ).toHaveValue("planning")
  await expect(
    page.getByRole("heading", { name: "Project-Gantt" }),
  ).toBeVisible()
  const projectHash = new URL(page.url()).hash
  await page.getByRole("button", { name: "+ Timingitem" }).click()
  let propertiesPanel = page.getByRole("dialog", {
    name: "Timingitem toevoegen",
  })
  await propertiesPanel.getByLabel("Titel").fill("E2E planningsmoment")
  await page.getByLabel("Eigenschappen inklappen").click()
  await page.getByRole("button", { name: "+ Timingitem" }).click()
  await expect(propertiesPanel.getByLabel("Titel")).toHaveValue(
    "E2E planningsmoment",
  )
  const warning = page.waitForEvent("dialog").then(async (dialog) => {
    await dialog.dismiss()
    return dialog.message()
  })
  await page.getByRole("button", { name: "+ Fase" }).click()
  expect(await warning).toContain("verwerpen")
  await expect(propertiesPanel.getByLabel("Titel")).toHaveValue(
    "E2E planningsmoment",
  )
  await propertiesPanel.getByLabel("Startdatum").fill("2026-10-01")
  await propertiesPanel.getByLabel("Einddatum").fill("2026-10-20")
  await propertiesPanel.getByRole("button", { name: "Opslaan" }).click()
  await expect(page.getByRole("status")).toContainText(
    "Timingitem als topic toegevoegd",
  )
  expect(new URL(page.url()).hash).toBe(projectHash)

  await page.getByRole("button", { name: "+ Fase" }).click()
  propertiesPanel = page.getByRole("dialog", { name: "Fase toevoegen" })
  await propertiesPanel.getByLabel("Naam").fill("E2E uitvoering")
  await propertiesPanel.getByLabel("Startdatum").fill("2026-09-01")
  await propertiesPanel.getByLabel("Einddatum").fill("2026-12-15")
  await propertiesPanel.getByRole("button", { name: "Opslaan" }).click()
  await expect(
    page.locator(".planning-gantt__labels").getByText("E2E uitvoering"),
  ).toBeVisible()

  await page.getByRole("button", { name: "+ Asset" }).click()
  propertiesPanel = page.getByRole("dialog", { name: "Asset toevoegen" })
  await propertiesPanel.getByLabel("Naam").fill("E2E projectleider")
  await propertiesPanel.getByRole("button", { name: "Opslaan" }).click()
  await page.getByRole("button", { name: "+ Toewijzing" }).click()
  propertiesPanel = page.getByRole("dialog", { name: "Asset toewijzen" })
  await propertiesPanel.getByLabel("Asset").selectOption({
    label: "E2E projectleider · human",
  })
  await propertiesPanel.getByLabel("Fase").selectOption({
    label: "E2E uitvoering",
  })
  await propertiesPanel.getByLabel("Startdatum").fill("2026-09-01")
  await propertiesPanel.getByLabel("Einddatum").fill("2026-12-15")
  await propertiesPanel.getByRole("button", { name: "Opslaan" }).click()
  await expect(
    page.locator(".planning-gantt__labels").getByText("E2E projectleider"),
  ).toBeVisible()
  await expect(
    page
      .locator(".planning-gantt__labels")
      .getByText("Tijdelijke toegang", { exact: true }),
  ).toBeVisible()
  await expect(
    page.getByRole("button", { name: "+ Planningitem" }),
  ).toHaveCount(0)
  await page.getByLabel("Kwartaal").click()
  await expect(page.locator(".planning-gantt")).toHaveAttribute(
    "data-zoom",
    "quarter",
  )
  await page.screenshot({
    path: "test-results/phase6-project-gantt.png",
    fullPage: true,
  })

  /* Legacy vrije mijlpalen worden niet meer aangemaakt; dependencyregels blijven
     in unit tests gedekt omdat deze flow nu slechts één brongebonden topic heeft.
  await page.getByRole("button", { name: "+ Afhankelijkheid" }).click()
  panel = page.getByRole("dialog", { name: "Afhankelijkheid toevoegen" })
  await panel
    .getByLabel("Voorganger")
    .selectOption({ label: "Fasering medische verhuis" })
  await panel.getByLabel("Opvolger").selectOption({ label: "E2E verhuisstart" })
  await panel.getByRole("button", { name: "Afhankelijkheid opslaan" }).click()
  await expect(
    page.getByText(
      "Afhankelijkheid opgeslagen in de lokale sessie · back-up nodig",
    ),
  ).toBeVisible()

  await page.getByRole("button", { name: "+ Afhankelijkheid" }).click()
  panel = page.getByRole("dialog", { name: "Afhankelijkheid toevoegen" })
  await panel
    .getByLabel("Voorganger")
    .selectOption({ label: "E2E verhuisstart" })
  await panel
    .getByLabel("Opvolger")
    .selectOption({ label: "Fasering medische verhuis" })
  await panel.getByRole("button", { name: "Afhankelijkheid opslaan" }).click()
  await expect(panel.getByRole("alert")).toContainText("cyclus in de planning")
  await panel.getByRole("button", { name: "Sluiten" }).click()
  */

  await page
    .getByRole("navigation", { name: "Hoofdnavigatie" })
    .getByRole("link", { name: "Planning" })
    .click()
  await expect(
    page.getByRole("heading", { name: "Portfolio-Gantt" }),
  ).toBeVisible()
  const planningSummary = page.getByRole("region", {
    name: "Samenvatting portfolioplanning",
  })
  await expect(planningSummary).toContainText("Dekking")
  await expect(planningSummary).toContainText("Planning")
  await expect(planningSummary).toContainText("Aandacht")
  await expect(planningSummary).toContainText("Capaciteit")
  await expect(page.getByText("Zonder cluster", { exact: true })).toBeVisible()
  await page.getByRole("button", { name: "Capaciteit" }).click()
  await expect(
    page.getByRole("heading", { name: "Portfoliocapaciteit" }),
  ).toBeVisible()
  await expect(
    page.getByRole("table", { name: "Capaciteit per week" }),
  ).toContainText("E2E projectleider")
  await page
    .getByRole("region", { name: "Assetregister" })
    .getByRole("button", { name: /E2E projectleider/ })
    .click()
  propertiesPanel = page.getByRole("dialog", { name: "Asset bewerken" })
  await propertiesPanel.getByLabel("Van").fill("2026-09-07")
  await propertiesPanel.getByLabel("Tot en met").fill("2026-09-13")
  await propertiesPanel.getByLabel("Beschikbaar (%)").fill("0")
  await propertiesPanel.getByLabel("Reden").fill("E2E verlof")
  await propertiesPanel
    .getByRole("button", { name: "Periode toevoegen" })
    .click()
  await expect(propertiesPanel.getByText("E2E verlof")).toBeVisible()
  await propertiesPanel.getByRole("button", { name: "Sluiten" }).click()
  await expect(page.locator(".capacity-board__cell.is-conflict")).toHaveCount(1)
  await page.screenshot({
    path: "test-results/phase6-portfolio-gantt.png",
    fullPage: true,
  })

  const board = page.getByRole("table", { name: "Capaciteit per week" })
  const asset = board.getByRole("rowheader").first()
  const originalLeft = (await asset.boundingBox())!.x
  await board.evaluate((el) => {
    el.scrollLeft = el.scrollWidth
  })
  expect(await board.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0)
  expect((await asset.boundingBox())!.x).toBeCloseTo(originalLeft, 0)
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(page.viewportSize()!.width)

  const downloadPromise = page.waitForEvent("download")
  await page.getByRole("button", { name: "JSON opslaan" }).click()
  const download = await downloadPromise
  const exportedPath = resolve(
    process.cwd(),
    "test-results/phase6-planning-roundtrip.json",
  )
  await download.saveAs(exportedPath)

  if (await page.getByLabel("Bestandsmenu").isVisible())
    await page.getByLabel("Bestandsmenu").click()
  const chooser2 = await chooseJson(page)
  importDialog = page.getByRole("dialog", { name: "JSON-gegevensbestand" })
  await chooser2.setFiles(exportedPath)
  await expect(importDialog.getByText("Geen blokkerende fouten")).toBeVisible({
    timeout: 20_000,
  })
  await importDialog.getByRole("button", { name: "Bestand openen" }).click()
  await page
    .getByRole("navigation", { name: "Hoofdnavigatie" })
    .getByRole("link", { name: "Portfolio" })
    .click()
  await page
    .getByRole("button", {
      name: "PRJ-001 Synthetisch renovatieproject eigenschappen openen",
    })
    .click()
  await page.getByRole("link", { name: "Open volledig dossier" }).click()
  await page.getByLabel("Meer projectweergaven").selectOption("planning")
  /* Geen nieuw vrij mijlpaalrecord na roundtrip.
  await expect(
    page
      .locator(".planning-gantt__labels")
      .getByText("Fasering medische verhuis"),
  ).toBeVisible()
  await expect(
    page.locator(".planning-gantt__labels").getByText("E2E verhuisstart"),
  ).toBeVisible()
  await expect(
    page
      .locator(".planning-dependency-list li")
      .filter({ hasText: "Fasering medische verhuis" }),
  ).toContainText("E2E verhuisstart")
  */
})
