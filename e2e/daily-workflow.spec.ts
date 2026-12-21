import { chooseJson } from "./choose-json"
import { readFile } from "node:fs/promises"
import { resolve } from "node:path"
import { expect, test } from "@playwright/test"

test("van project en actuele stand naar een actie op Mijn werk en JSON-heropening", async ({
  page,
}) => {
  test.setTimeout(120_000)
  const errors: string[] = []
  page.on("pageerror", (error) => errors.push(error.message))
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto("/#/dashboard")
  const chooser1 = await chooseJson(page)
  const importer = page.getByRole("dialog", { name: "JSON-gegevensbestand" })
  await chooser1.setFiles(resolve("src/tests/fixtures/json/small-valid.json"))
  await importer
    .getByLabel("Werken als")
    .selectOption({ label: "Testcoördinator" })
  await importer.getByRole("button", { name: "Bestand openen" }).click()
  await page
    .getByRole("navigation", { name: "Hoofdnavigatie" })
    .getByRole("link", { name: "Portfolio" })
    .click()
  await page.getByRole("button", { name: "+ Nieuw project" }).click()
  await page.getByRole("button", { name: "Meer gegevens" }).click()
  await page.getByLabel("Projectcode").fill("PRJ-DAG")
  await page.getByLabel("Titel", { exact: true }).fill("Dagelijkse opvolging")
  await page.getByLabel("Groep").selectOption({ index: 1 })
  await page.getByLabel("Fase", { exact: true }).fill("Voorbereiding")
  await page
    .getByRole("button", { name: "Project opslaan", exact: true })
    .click()
  await expect(
    page.getByRole("heading", { level: 1, name: "Dagelijkse opvolging" }),
  ).toBeVisible()
  await page.getByRole("link", { name: "Overzicht", exact: true }).click()
  await expect(page).toHaveURL(/#\/projects\/[^/?]+\/dashboard$/)
  const projectUrl = page.url()
  const current = page.getByRole("region", { name: "Actuele stand" })
  await current.getByRole("button", { name: "Stand vastleggen" }).click()
  await current
    .getByLabel("Nieuwe actuele stand")
    .fill("Voorontwerp klaar. Toegankelijkheid nog controleren.")
  await current.getByLabel("Auteur").selectOption({ label: "Testcoördinator" })
  await current.getByRole("button", { name: "Stand vastleggen" }).click()
  await expect(
    current.getByText("Voorontwerp klaar. Toegankelijkheid nog controleren."),
  ).toBeVisible()
  await page.screenshot({
    path: "test-results/daily-project-overview.png",
    fullPage: true,
  })

  await page.getByRole("link", { name: /^Journaal/ }).click()
  await page.getByRole("button", { name: "+ Nieuw topic", exact: true }).click()
  await page.getByLabel("Titel nieuw topic").fill("Toegankelijkheid")
  await page
    .getByRole("button", { name: "Topic toevoegen", exact: true })
    .click()
  const topic = page.getByRole("region", {
    name: "Toegankelijkheid",
    exact: true,
  })
  await topic.getByLabel("Nieuwe bijdrage aan Toegankelijkheid").focus()
  await topic.getByLabel("Soort bijdrage").click()
  await topic.getByRole("menuitem", { name: "Actie", exact: true }).click()
  const composer = topic.getByLabel("Nieuwe bijdrage aan Toegankelijkheid")
  await composer.fill("Controleer vrije doorgang")
  await composer.press("Enter")
  await expect(topic.getByText("Controleer vrije doorgang")).toBeVisible()
  await page
    .getByRole("navigation", { name: "Hoofdnavigatie" })
    .getByRole("link", { name: "Mijn werk" })
    .click()
  const work = page.getByRole("region", { name: "Mijn open acties" })
  await expect(
    work.getByRole("button", { name: /Controleer vrije doorgang/ }),
  ).toBeVisible()
  await work
    .getByLabel("Status van Controleer vrije doorgang")
    .selectOption("Bezig")
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 })
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth + 1,
      ),
    ).toBe(true)
    await page.screenshot({
      path: `test-results/daily-work-${width}.png`,
      fullPage: true,
    })
  }
  const downloading = page.waitForEvent("download")
  await page.getByRole("button", { name: "JSON opslaan", exact: true }).click()
  const downloaded = await downloading
  const savedPath = (await downloaded.path())!
  const saved = JSON.parse(await readFile(savedPath, "utf8"))
  const action = saved.records.actions.find(
    (item: { title: string }) => item.title === "Controleer vrije doorgang",
  )
  expect(action.status).toBe("Bezig")
  expect(
    saved.records.actionHistory.some(
      (item: { actionId: string }) => item.actionId === action.id,
    ),
  ).toBe(true)
  await page.getByLabel("Bestandsmenu").click()
  const [chooser2] = await Promise.all([
    page.waitForEvent("filechooser"),
    page.getByRole("button", { name: "Ander bestand openen" }).click(),
  ])
  await chooser2.setFiles({
    name: "dagelijkse-opvolging.json",
    mimeType: "application/json",
    buffer: Buffer.from(await readFile(savedPath)),
  })
  await expect(importer.getByText("Geen blokkerende fouten")).toBeVisible()
  await importer.getByRole("button", { name: "Bestand openen" }).click()
  await expect(importer).toBeHidden()
  await work.getByLabel("Details van Controleer vrije doorgang").click()
  await expect(
    page.getByLabel("Status van Controleer vrije doorgang"),
  ).toHaveValue("Bezig")
  await page
    .getByRole("dialog", { name: "Actie", exact: true })
    .getByRole("button", { name: "Sluiten" })
    .click()
  await page.evaluate((hash) => {
    location.hash = hash
  }, new URL(projectUrl).hash)
  await expect(page).toHaveURL(projectUrl)
  await expect(
    current.getByText("Voorontwerp klaar. Toegankelijkheid nog controleren."),
  ).toBeVisible()
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 1,
    ),
  ).toBe(true)
  await page.screenshot({
    path: "test-results/daily-project-mobile.png",
    fullPage: true,
  })
  expect(errors).toEqual([])
})
