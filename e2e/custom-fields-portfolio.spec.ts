import { chooseJson } from "./choose-json"
import { resolve } from "node:path"
import { readFile } from "node:fs/promises"
import { expect, test } from "@playwright/test"

test.setTimeout(90_000)

test("eigen velden en portfolioweergave reizen mee met JSON", async ({
  page,
}) => {
  await page.goto("/#/dashboard")
  await page.getByRole("button", { name: "Nieuw", exact: true }).click()
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Leeg starten in Instellingen" })
    .click()
  await page
    .getByRole("link", { name: "Structuur beheren", exact: true })
    .click()
  await page.getByText("＋ Groep", { exact: true }).click()
  await page.getByLabel("Groepsnaam").fill("Zorg en werking")
  await page.getByLabel("Groepsnaam").press("Enter")
  await page.goBack()
  await page.getByRole("tab", { name: "Algemeen", exact: true }).click()
  const actor = page.getByLabel("Nieuwe actornaam")
  await actor.fill("Testcoördinator")
  await actor.press("Enter")
  await page.getByRole("tab", { name: "Mijn werk", exact: true }).click()
  await page
    .getByRole("combobox", { name: "Huidige actor", exact: true })
    .selectOption({ label: "Testcoördinator" })
  await page.getByRole("tab", { name: "Portfolio" }).click()
  await page.getByRole("tab", { name: "Velden", exact: true }).click()
  await page.getByLabel("Veldnaam", { exact: true }).fill("Begrotingscode")
  await page.getByRole("button", { name: "Veld opslaan", exact: true }).click()
  await expect(
    page.getByText("Veldinstellingen opgeslagen in de sessie."),
  ).toBeVisible()
  await page
    .getByRole("navigation", { name: "Objecten" })
    .getByRole("button", { name: "Topics", exact: true })
    .click()
  await page.getByLabel("Veldnaam", { exact: true }).fill("Externe referentie")
  await page.getByRole("button", { name: "Veld opslaan", exact: true }).click()

  await page
    .getByRole("navigation", { name: "Hoofdnavigatie" })
    .getByRole("link", { name: "Portfolio", exact: true })
    .click()
  await page.getByRole("button", { name: "Eerste project aanmaken" }).click()
  await page.getByRole("button", { name: "Meer gegevens" }).click()
  await page.getByLabel("Projectcode", { exact: true }).fill("PRJ-CUSTOM")
  await page.getByLabel("Titel", { exact: true }).fill("Veldentest")
  await page
    .getByLabel("Groep", { exact: true })
    .selectOption({ label: "G-1 · Zorg en werking" })
  await page.getByLabel("Fase", { exact: true }).fill("Initiatie")
  await page.getByLabel("Begrotingscode", { exact: true }).fill("001-AB")
  await page
    .getByRole("button", { name: "Project opslaan", exact: true })
    .click()
  await expect(
    page.getByRole("heading", { name: "Veldentest", exact: true }),
  ).toBeVisible()
  const projectUrl = page.url()
  await page.getByRole("link", { name: "Overzicht", exact: true }).click()
  await expect(page.getByText("001-AB", { exact: true })).toBeVisible()
  await page.getByRole("link", { name: /^Journaal/ }).click()
  await page
    .getByRole("button", { name: /Nieuw topic/ })
    .first()
    .click()
  await page.getByLabel("Titel nieuw topic").fill("Technische afstemming")
  await page
    .getByRole("button", { name: "Topic toevoegen", exact: true })
    .click()
  const topic = page
    .locator(".journal-topic")
    .filter({ hasText: "Technische afstemming" })
  await topic.locator(".journal-topic__header").click()
  if (await page.getByLabel("Eigenschappen tonen").isVisible())
    await page.getByLabel("Eigenschappen tonen").click()
  const properties = page.getByRole("complementary", {
    name: "Topiceigenschappen",
  })
  await properties
    .getByLabel("Externe referentie", { exact: true })
    .fill("TOP-009")
  await properties
    .getByRole("button", { name: "Eigen velden opslaan", exact: true })
    .click()
  await expect(properties.getByText(/Eigen velden opgeslagen/)).toBeVisible()
  await page.keyboard.press("Escape")
  await topic.locator(".journal-topic__header").click()
  if (await page.getByLabel("Eigenschappen tonen").isVisible())
    await page.getByLabel("Eigenschappen tonen").click()
  await expect(
    properties.getByLabel("Externe referentie", { exact: true }),
  ).toHaveValue("TOP-009")
  await page.keyboard.press("Escape")

  await page
    .getByRole("navigation", { name: "Hoofdnavigatie" })
    .getByRole("link", { name: "Portfolio", exact: true })
    .click()
  await page.getByLabel("Kolommen", { exact: true }).click()
  await page
    .getByRole("checkbox", { name: "Kolom Begrotingscode", exact: true })
    .check()
  await page
    .getByRole("checkbox", { name: "Kolom Site", exact: true })
    .uncheck()
  await page
    .getByRole("button", { name: "Begrotingscode naar links", exact: true })
    .click()
  await page.getByLabel("Weergave instellen").click()
  await page.getByLabel("Naam weergave", { exact: true }).fill("Begroting")
  await page
    .getByLabel("Sorteren op", { exact: true })
    .selectOption({ label: "Begrotingscode" })
  await page.getByLabel("Groepering", { exact: true }).selectOption("none")
  await page.getByText("Filteren op eigen velden", { exact: true }).click()
  await page.getByLabel("Filter Begrotingscode", { exact: true }).fill("001")
  await page
    .getByRole("button", { name: "Weergave opslaan", exact: true })
    .click()
  const row = page.getByRole("button", {
    name: "PRJ-CUSTOM Veldentest eigenschappen openen",
  })
  await expect(row.locator("../..")).toContainText("001-AB")
  await page.keyboard.press("Escape")
  await page.screenshot({
    path: "test-results/custom-portfolio-desktop.png",
    fullPage: true,
  })
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(
    page.getByRole("button", { name: "PRJ-CUSTOM Veldentest journaal openen" }),
  ).toBeVisible()
  const headingBounds = await page
    .getByLabel("Portfolio weergaven")
    .boundingBox()
  expect(headingBounds!.x).toBeGreaterThanOrEqual(0)
  await expect(page.locator(".portfolio-page")).toHaveJSProperty(
    "scrollLeft",
    0,
  )
  await page.screenshot({
    path: "test-results/custom-portfolio-mobile.png",
    fullPage: true,
  })
  await page.setViewportSize({ width: 1440, height: 900 })

  const downloadPromise = page.waitForEvent("download")
  await page.getByRole("button", { name: "JSON opslaan", exact: true }).click()
  const exported = resolve("test-results/custom-fields-portfolio.json")
  await (await downloadPromise).saveAs(exported)
  const envelope = JSON.parse(await readFile(exported, "utf8"))
  expect(envelope.schemaVersion).toBe("1.4.0")
  const settings = envelope.records.config[0].customization
  expect(settings.fields).toHaveLength(2)
  expect(envelope.records.topics[0].customFields[settings.fields[1].id]).toBe(
    "TOP-009",
  )
  expect(settings.portfolioViews[0]).toMatchObject({
    name: "Begroting",
    grouping: "none",
  })
  expect(settings.portfolioViews[0].columns).not.toContain("site")
  expect(envelope.records.projects[0].customFields[settings.fields[0].id]).toBe(
    "001-AB",
  )

  await page.getByLabel("Bestandsmenu").click()
  const chooser1 = await chooseJson(page)
  const dialog = page.getByRole("dialog", { name: "JSON-gegevensbestand" })
  await chooser1.setFiles(exported)
  await expect(dialog.getByText("Geen blokkerende fouten")).toBeVisible()
  await dialog
    .getByRole("button", { name: "Bestand openen", exact: true })
    .click()
  await page
    .getByRole("navigation", { name: "Hoofdnavigatie" })
    .getByRole("link", { name: "Portfolio", exact: true })
    .click()
  await expect(page.locator(".switch-view")).toContainText("Begroting")
  await expect(row.locator("../..")).toContainText("001-AB")
  await expect(page.locator(".sheet-scroll thead")).not.toContainText("Site")
  await expect(page.locator(".portfolio-chapter")).toHaveCount(0)
  await row.click()
  await page.getByLabel("Begrotingscode", { exact: true }).fill("002-CD")
  await page
    .getByRole("button", { name: "Wijzigingen opslaan", exact: true })
    .click()
  await expect(
    page.getByRole("dialog", { name: "Projecteigenschappen" }),
  ).toBeVisible()
  await page.getByRole("link", { name: "Open volledig dossier" }).click()
  await expect(page).toHaveURL(projectUrl)
  await page.getByRole("link", { name: "Overzicht", exact: true }).click()
  await expect(page.getByText("002-CD", { exact: true })).toBeVisible()
})
