import { expect, test } from "@playwright/test"
import { chooseJson } from "./choose-json"

test("projectvelden sturen fiche, paneel, keuzelijst en Portfolio na heropenen", async ({
  page,
}, info) => {
  await page.goto("/#/dashboard")
  const chooser = await chooseJson(page)
  await chooser.setFiles("src/tests/fixtures/json/small-valid.json")
  await page.getByRole("button", { name: "Bestand openen" }).click()
  const link = (name: string) =>
    page.getByRole("link", { name, exact: true }).first()
  await link("Instellingen").click()
  await page.getByRole("tab", { name: "Velden" }).click()
  const table = page.getByRole("group", { name: "Projectvelden" })
  await table.getByLabel("Keuzes voor Site").click()
  await table.getByLabel("Keuzes Site").fill("Noord\nWest")
  await table.getByLabel("Alleen waarden uit de lijst").check()
  await table.getByRole("button", { name: "Keuzes opslaan" }).click()
  await table.getByLabel("Keuzes voor Site").click()
  await table.getByLabel("Keuzes Site").fill("Noord")
  await table.getByRole("button", { name: "Keuzes opslaan" }).click()
  await table.getByLabel("Keuzes voor Site").click()
  await table.getByText(/Gearchiveerde keuzes/).click()
  await table.getByRole("button", { name: "Herstel West" }).click()
  await table.getByRole("button", { name: "Keuzes opslaan" }).click()
  await table.getByLabel("Verplicht · Site").check()
  await table.getByLabel("Fiche · Locatie").uncheck()
  await table.getByLabel("Portfolio · Afdeling").uncheck()
  await table.getByLabel("Portfolio · Geplande einddatum").uncheck()
  await table.getByLabel("Site omhoog").click()
  await table
    .getByRole("group", { name: "Site", exact: true })
    .locator(".pf-name")
    .dragTo(table.getByRole("group", { name: "Beschrijving", exact: true }))
  await expect(table.getByRole("group").first()).toHaveAccessibleName("Site")
  await page.setViewportSize({ width: 320, height: 680 })
  await expect(table.getByLabel("Site omlaag")).toBeVisible()
  expect(
    await table.evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(1)
  await page.setViewportSize({ width: 1280, height: 840 })
  await link("Portfolio").click()
  await expect(page.locator("th[data-col=plannedEndDate]")).toHaveCount(0)
  await page.getByRole("button", { name: "Filters", exact: true }).click()
  await expect(page.getByLabel("Afdeling", { exact: true })).toHaveCount(0)
  await page.keyboard.press("Escape")
  await page.getByLabel("Kolommen", { exact: true }).click()
  await expect(
    page.getByLabel("Kolom Geplande einddatum", { exact: true }),
  ).toHaveCount(0)
  await page.keyboard.press("Escape")
  await page.locator(".code-link").first().click()
  const panel = page.locator(".project-inspector")
  const site = panel.locator("[name=site]")
  await expect(site).toHaveValue("Testsite")
  await expect(panel.locator("[name=location]")).toHaveCount(0)
  await expect(panel.locator("[name=plannedEndDate]")).toBeVisible()
  await expect(
    panel
      .locator(
        '[aria-labelledby="project-details"] .project-form__grid > label',
      )
      .first(),
  ).toContainText("Site")
  await site.selectOption("")
  await panel
    .locator("summary")
    .filter({ hasText: "Aanvullende velden" })
    .press("Enter")
  await expect(site).toBeHidden()
  await panel.getByRole("button", { name: "Wijzigingen opslaan" }).click()
  await expect(panel.getByText("Site is verplicht.")).toBeVisible()
  await site.selectOption("Noord")
  await panel.getByRole("button", { name: "Wijzigingen opslaan" }).click()
  await expect(panel.getByText("Wijziging ongedaan maken")).toBeVisible()
  await panel.getByRole("button", { name: "Paneel sluiten" }).click()
  const cell = page
    .locator(".portfolio-row--project")
    .first()
    .locator('[data-col="site"]')
  await expect(cell).toHaveText("Noord")
  await cell.click()
  await page.keyboard.press("F2")
  await cell.locator("select").selectOption("West")
  await page.keyboard.press("Enter")
  await expect(cell).toHaveText("West")
  const pending = page.waitForEvent("download")
  await page.getByRole("button", { name: "JSON opslaan" }).click()
  const path = info.outputPath("velden.json")
  await (await pending).saveAs(path)
  if (await page.getByLabel("Bestandsmenu").isVisible())
    await page.getByLabel("Bestandsmenu").click()
  const reopen = await chooseJson(page)
  await reopen.setFiles(path)
  await page.getByRole("button", { name: "Bestand openen" }).click()
  await link("Portfolio").click()
  await expect(cell).toHaveText("West")
  await page.locator(".code-link").first().click()
  await expect(site).toHaveValue("West")
  await expect(site.locator("option")).toHaveCount(3)
  await expect(panel.locator("[name=location]")).toHaveCount(0)
})

test("standaardvelden archiveren, herstellen en definitief verwijderen", async ({
  page,
}) => {
  await page.goto("/#/dashboard")
  const chooser = await chooseJson(page)
  await chooser.setFiles("src/tests/fixtures/json/small-valid.json")
  await page.getByRole("button", { name: "Bestand openen" }).click()
  await page
    .getByRole("link", { name: "Instellingen", exact: true })
    .first()
    .click()
  await page.getByRole("tab", { name: "Velden" }).click()
  const table = page.getByRole("group", { name: "Projectvelden" })
  const edit = table.getByLabel("Details · Site", { exact: true })
  const modal = page.getByRole("dialog", { name: /Site/ })
  await edit.click()
  await modal.getByText("Archiveren", { exact: true }).click()
  await expect(edit).toHaveCount(0)
  await page.getByText(/Inactieve standaardvelden/).click()
  await page
    .locator(".native-inactive")
    .getByRole("button", { name: "Herstellen" })
    .click()
  await edit.click()
  await modal.getByText("Verwijderen", { exact: true }).click()
  await modal.getByRole("button", { name: "Annuleren" }).click()
  await edit.click()
  await modal.getByText("Verwijderen", { exact: true }).click()
  await modal.getByRole("button", { name: "Definitief verwijderen" }).click()
  await expect(edit).toHaveCount(0)
  await page.getByText(/Inactieve standaardvelden/).click()
  await page.getByRole("button", { name: "Leeg terugzetten" }).click()
  await expect(edit).toBeVisible()
  await page.getByRole("button", { name: "Topics", exact: true }).click()
  await page.getByLabel("Details · Context").click()
  await page
    .getByRole("dialog", { name: "Context" })
    .getByText("Archiveren", { exact: true })
    .click()
  await expect(
    page.locator(".catalog-extra").getByLabel("Details · Context"),
  ).toHaveCount(0)
  await page.getByText(/Inactieve standaardvelden/).click()
  await page
    .locator(".native-inactive")
    .getByRole("button", { name: "Herstellen" })
    .click()
  await expect(
    page.locator(".catalog-extra").getByLabel("Details · Context"),
  ).toBeVisible()
})
