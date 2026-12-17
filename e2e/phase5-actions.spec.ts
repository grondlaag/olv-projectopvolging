import { chooseJson } from "./choose-json"
import { resolve } from "node:path"
import { expect, test } from "@playwright/test"

test.setTimeout(90_000)

test("fase-5-hoofdflow beheert, groepeert en roundtript acties volledig lokaal", async ({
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
  await page.getByRole("link", { name: /^Journaal/ }).click()
  const topic = page.locator(".journal-topic").filter({
    hasText: "Tijdelijke toegang",
  })
  await topic.getByLabel("Nieuwe bijdrage aan Tijdelijke toegang").focus()
  await topic
    .getByRole("group", { name: "Soort bijdrage" })
    .getByRole("button", { name: "Actie" })
    .click()
  const composer = topic.getByLabel("Nieuwe bijdrage aan Tijdelijke toegang")
  await composer.fill("Controle medische toegang")
  await composer.press("Enter")
  await page.screenshot({
    path: "test-results/phase5-action-quick-input.png",
    fullPage: true,
  })
  await expect(topic.getByText("Controle medische toegang")).toBeVisible()

  await page
    .getByRole("navigation", { name: "Hoofdnavigatie" })
    .getByRole("link", { name: "Mijn werk" })
    .click()
  await expect(
    page
      .getByRole("region", { name: "Mijn open acties" })
      .getByRole("button", { name: /Controle medische toegang/ }),
  ).toBeVisible()

  await page
    .getByRole("navigation", { name: "Hoofdnavigatie" })
    .getByRole("link", { name: "Acties" })
    .click()
  await expect(
    page.getByRole("button", { name: /Controle medische toegang/ }),
  ).toBeVisible()

  await page.getByRole("button", { name: /Controle medische toegang/ }).click()
  let panel = page.getByRole("dialog", { name: "Actie bewerken" })
  await panel.getByLabel("Eigenaar").selectOption({ label: "Testcoördinator" })
  await panel.getByLabel(/Deadline/).fill("2026-08-01")
  await panel.getByLabel("Status").selectOption("Bezig")
  await panel.getByLabel("Prioriteit").selectOption("Hoog")
  await panel.getByRole("button", { name: "Wijzigingen opslaan" }).click()
  await panel.getByRole("button", { name: "Actiepaneel sluiten" }).click()

  await page.getByRole("button", { name: "Per eigenaar" }).click()
  await expect(
    page.getByRole("heading", { name: "Testcoördinator" }),
  ).toBeVisible()
  await page.screenshot({
    path: "test-results/phase5-actions-by-owner.png",
    fullPage: true,
  })

  await page.getByRole("button", { name: /Controle medische toegang/ }).click()
  panel = page.getByRole("dialog", { name: "Actie bewerken" })
  await panel.getByLabel("Status").selectOption("Afgerond")
  await panel.getByLabel(/Afronddatum/).fill("2026-08-09")
  await panel.getByRole("button", { name: "Wijzigingen opslaan" }).click()
  await panel.getByRole("button", { name: "Actiepaneel sluiten" }).click()
  await expect(
    page.getByRole("row", { name: /Controle medische toegang/ }),
  ).toHaveCount(0)
  await page
    .getByRole("region", { name: "Filters" })
    .getByText("Filters", { exact: true })
    .click()
  await page.getByRole("button", { name: "Alles" }).click()
  await expect(
    page.getByRole("row", { name: /Controle medische toegang/ }),
  ).toContainText("Afgerond")

  const downloadPromise = page.waitForEvent("download")
  await page.getByRole("button", { name: "JSON opslaan" }).click()
  const download = await downloadPromise
  const exportedPath = resolve(
    process.cwd(),
    "test-results/phase5-actions-roundtrip.json",
  )
  await download.saveAs(exportedPath)

  const chooser2 = await chooseJson(page)
  importDialog = page.getByRole("dialog", { name: "JSON-gegevensbestand" })
  await chooser2.setFiles(exportedPath)
  await expect(importDialog.getByText("Geen blokkerende fouten")).toBeVisible({
    timeout: 20_000,
  })
  await importDialog.getByRole("button", { name: "Bestand openen" }).click()
  await page
    .getByRole("navigation", { name: "Hoofdnavigatie" })
    .getByRole("link", { name: "Acties" })
    .click()
  await page
    .getByRole("region", { name: "Filters" })
    .getByText("Filters", { exact: true })
    .click()
  await page
    .getByRole("searchbox", { name: "Zoeken" })
    .fill("Controle medische toegang")
  await page.getByRole("button", { name: "Alles" }).click()
  await expect(
    page.getByRole("row", { name: /Controle medische toegang/ }),
  ).toContainText("Afgerond")
  await page.setViewportSize({ width: 720, height: 900 })
  await page.screenshot({
    path: "test-results/phase5-actions-mobile.png",
    fullPage: true,
  })
})
