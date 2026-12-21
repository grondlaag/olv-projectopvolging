import { chooseJson } from "./choose-json"
import { budgetEnabled } from "../src/config/features"
import { readFile } from "node:fs/promises"
import { resolve } from "node:path"
import { expect, test } from "@playwright/test"

test("gekoppelde werkruimte werkt op desktop, tablet en mobiel", async ({
  page,
}) => {
  test.setTimeout(120_000)
  const errors: string[] = []
  page.on("pageerror", (error) => errors.push(error.message))
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text())
  })
  const source = JSON.parse(
    await readFile(resolve("src/tests/fixtures/json/small-valid.json"), "utf8"),
  )
  const project = source.records.projects[0]
  const actor = source.records.actors[0]
  source.externalMetadata = { source: "synthetische regressie", version: 3 }
  source.records.externalFiles = [{ name: "dossier.pdf", revision: 2 }]
  source.records.milestones.push({
    id: "f1000000-0000-4000-8000-000000000001",
    projectId: project.id,
    name: "Controleoplevering",
    date: "2026-12-01",
    status: "Gepland",
    audit: project.audit,
  })
  await page.goto("/#/dashboard")
  const chooser1 = await chooseJson(page)
  const dialog = page.getByRole("dialog", { name: "JSON-gegevensbestand" })
  await chooser1.setFiles({
    name: "workspace.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(source)),
  })
  await expect(dialog.getByText("Geen blokkerende fouten")).toBeVisible()
  await dialog
    .getByLabel("Werken als")
    .selectOption({ label: "Testcoördinator" })
  await dialog.getByRole("button", { name: "Bestand openen" }).click()
  for (const width of [1440, 768, 390]) {
    await page.setViewportSize({ width, height: 900 })
    for (const route of [
      "dashboard",
      "portfolio",
      "actions",
      "planning",
      ...(budgetEnabled ? ["budget"] : []),
      "meetings",
      "settings",
      `projects/${project.id}/journal`,
    ]) {
      await page.evaluate((hash) => {
        window.location.hash = hash
      }, `#/${route}`)
      await expect(
        page.locator("main h1, .dossier-bar h1, .module-heading h1").first(),
      ).toBeVisible()
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth + 1,
        ),
        `${route} at ${width}`,
      ).toBe(true)
      await page.screenshot({
        path: `test-results/workspace-${width}-${route.replaceAll("/", "-")}.png`,
        fullPage: true,
      })
    }
    await page.locator(".milestone-list summary").click()
    await page
      .getByRole("region", { name: "Planning in het journaal" })
      .getByRole("link", { name: "Controleoplevering" })
      .click()
    await expect(page.getByRole("dialog")).toBeVisible()
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Sluiten", exact: true })
      .click()
    await page.evaluate((hash) => {
      window.location.hash = hash
    }, `#/dashboard?record=actor:${actor.id}`)
    await expect(
      page.getByRole("dialog", { name: actor.displayName }),
    ).toBeVisible()
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth + 1,
      ),
    ).toBe(true)
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Sluiten", exact: true })
      .click()
  }
  const downloading = page.waitForEvent("download")
  await page.getByRole("button", { name: "JSON opslaan", exact: true }).click()
  const download = await downloading
  const saved = JSON.parse(await readFile((await download.path())!, "utf8"))
  expect(saved.externalMetadata).toEqual(source.externalMetadata)
  expect(saved.records.externalFiles).toEqual(source.records.externalFiles)
  await page.reload()
  await expect(page.getByRole("button", { name: "Herstellen" })).toBeVisible()
  await expect(
    page.getByRole("navigation", { name: "Hoofdnavigatie" }),
  ).toHaveCount(0)
  await expect(page.getByText("Verder als " + actor.displayName)).toHaveCount(0)
  await page.getByRole("button", { name: "Herstellen", exact: true }).click()
  await expect(page.getByText("Verder als " + actor.displayName)).toBeVisible()
  await page.getByRole("button", { name: "Sessie herstellen" }).click()
  await expect(
    page.getByRole("button", { name: "Sessie herstellen" }),
  ).toHaveCount(0)
  await expect(
    page.locator("main h1, .dossier-bar h1, .module-heading h1").first(),
  ).toBeVisible()
  expect(errors).toEqual([])
})

test("opslaan, bestandsversies en directe topiclinks behouden context", async ({
  page,
}) => {
  const source = JSON.parse(
    await readFile(resolve("src/tests/fixtures/json/small-valid.json"), "utf8"),
  )
  const project = source.records.projects[0]
  const topic = source.records.topics.find(
    (item: { projectId: string }) => item.projectId === project.id,
  )
  topic.status = "Afgesloten"
  await page.goto("/#/dashboard")
  const chooser2 = await chooseJson(page)
  const importer = page.getByRole("dialog", { name: "JSON-gegevensbestand" })
  await chooser2.setFiles({
    name: "ui-context.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(source)),
  })
  await importer.getByRole("button", { name: "Bestand openen" }).click()
  await page.evaluate((hash) => {
    window.location.hash = hash
  }, `#/portfolio?record=project:${project.id}`)
  const projectPanel = page.getByRole("dialog", {
    name: "Projecteigenschappen",
  })
  await projectPanel
    .getByLabel("Titel", { exact: true })
    .fill("Context behouden")
  await projectPanel
    .getByRole("button", { name: "Wijzigingen opslaan" })
    .click()
  await expect(
    projectPanel.getByRole("button", { name: "Wijzigingen opslaan" }),
  ).toBeDisabled()
  await expect(projectPanel.getByText("Wijzigingen toegepast")).toBeVisible()
  await projectPanel.getByRole("button", { name: "Paneel sluiten" }).click()
  await expect(page).toHaveURL(/#\/portfolio$/)
  await expect(page.getByLabel("Eigenschappen tonen")).toBeVisible()
  await page.evaluate((hash) => {
    window.location.hash = hash
  }, `#/projects/${project.id}/topics/${topic.id}`)
  await expect(
    page.getByRole("button", { name: new RegExp(topic.title) }).first(),
  ).toBeVisible()
  await page.getByLabel("Eigenschappen tonen").click()
  const properties = page.getByRole("complementary", {
    name: "Topiceigenschappen",
  })
  await expect(properties).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(properties).toHaveCount(0)
  await page.evaluate((hash) => {
    window.location.hash = hash
  }, `#/projects/${project.id}`)
  await page.getByRole("link", { name: "Overzicht", exact: true }).click()
  await page.getByText("Dossierdetails", { exact: true }).click()
  await page
    .getByRole("button", { name: "Bestandsverwijzing toevoegen", exact: true })
    .click()
  const filePanel = page.getByRole("dialog", {
    name: "Bestandsverwijzing toevoegen",
  })
  await filePanel.getByLabel("Titel of bestandsnaam").fill("Vergunning.pdf")
  await filePanel.getByRole("button", { name: "Sluiten", exact: true }).click()
  const unsaved = page.getByRole("alertdialog")
  await expect(unsaved).toBeVisible()
  await unsaved.getByRole("button", { name: "Verder bewerken" }).click()
  await expect(filePanel.getByLabel("Titel of bestandsnaam")).toHaveValue(
    "Vergunning.pdf",
  )
  await filePanel
    .getByLabel("Externe link of bestandspad")
    .fill("https://example.com/vergunning-v1.pdf")
  await filePanel.getByRole("button", { name: "Verwijzing opslaan" }).click()
  const evidence = page.getByRole("dialog", { name: "Vergunning.pdf" })
  await expect(
    evidence.getByRole("link", { name: "Extern bestand openen" }),
  ).toHaveAttribute("href", "https://example.com/vergunning-v1.pdf")
  await evidence
    .getByRole("button", { name: "Nieuwe versie of correctie" })
    .click()
  await evidence
    .getByLabel("Externe link of bestandspad")
    .fill("https://example.com/vergunning-v2.pdf")
  await evidence.getByRole("button", { name: "Verwijzing opslaan" }).click()
  await expect(
    page
      .getByRole("dialog")
      .getByRole("link", { name: "Extern bestand openen" }),
  ).toHaveAttribute("href", "https://example.com/vergunning-v2.pdf")
})

test("mobiele werkbalk houdt zoeken, filters en actorbeheer bereikbaar", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto("/#/actions")
  const chooser3 = await chooseJson(page)
  const dialog = page.getByRole("dialog", { name: "JSON-gegevensbestand" })
  await chooser3.setFiles(resolve("src/tests/fixtures/json/small-valid.json"))
  await dialog.getByRole("button", { name: "Bestand openen" }).click()
  await expect(dialog).toBeHidden()
  await page.evaluate(() => {
    window.location.hash = "#/actions"
  })
  const quick = page.getByPlaceholder("Zoek actie of project…")
  await expect(quick).toBeHidden()
  await page.getByRole("button", { name: "Zoek actie of project" }).click()
  await expect(quick).toBeInViewport()
  await quick.fill("geen resultaat")
  await page.getByRole("button", { name: "Filters", exact: true }).click()
  const filters = page.getByRole("dialog", { name: "Filters" })
  await filters.getByRole("button", { name: "Alle filters wissen" }).click()
  await expect(quick).toHaveValue("")
  await page.getByLabel("Bestandsmenu").click()
  await page.getByRole("button", { name: /Overal zoeken/ }).click()
  const search = page.getByRole("combobox", { name: "Globaal zoeken" })
  await expect(search).toBeFocused()
  await search.fill("renovatie")
  await expect(
    page.getByRole("option", { name: /Synthetisch renovatieproject/ }).first(),
  ).toBeInViewport()
  await search.press("Escape")
  await page.evaluate(() => {
    window.location.hash = "#/settings"
  })
  await page
    .getByLabel("Instellingencategorie", { exact: true })
    .selectOption("actors")
  const actors = page.getByLabel("Actoren zoeken")
  await actors.fill("ontbreekt")
  await expect(page.getByText("Geen overeenkomende actoren.")).toBeVisible()
  await actors.fill("TEST")
  await expect(
    page.getByLabel("Naam · Testcoördinator", { exact: true }),
  ).toBeVisible()
})
