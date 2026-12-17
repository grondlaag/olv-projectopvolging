import { chooseJson } from "./choose-json"
import { readFile } from "node:fs/promises"
import { resolve } from "node:path"
import { expect, test } from "@playwright/test"

test.setTimeout(120_000)

test("project en topic worden vanuit hun dossier op een overlegagenda geplaatst", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto("/#/dashboard")
  const chooser1 = await chooseJson(page)
  const importDialog = page.getByRole("dialog", {
    name: "JSON-gegevensbestand",
  })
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
    .getByRole("link", { name: "Overleg" })
    .click()
  await page.getByRole("button", { name: "Nieuw", exact: true }).click()
  await page.getByRole("menuitem", { name: /Nieuw overlegmoment/ }).click()
  await page.getByLabel("Titel").fill("Projectoverleg agenda")
  await page.getByLabel("Datum").fill("2099-01-12")
  await page
    .locator('select[name="scopeId"]')
    .selectOption({ label: "PRJ-001 · Synthetisch renovatieproject" })
  await page.getByRole("button", { name: "Overleg opslaan" }).click()
  await expect(
    page.getByRole("heading", { name: "Projectoverleg agenda" }),
  ).toBeVisible()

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

  await page.getByRole("button", { name: "Projectacties" }).click()
  await page
    .getByRole("button", { name: "Project bespreken op overleg" })
    .click()
  const panel = page.getByRole("dialog", { name: "Bespreken op overleg" })
  await panel.getByRole("radio", { name: /Projectoverleg agenda/ }).check()
  await panel
    .getByLabel("Reden of gewenste bespreking")
    .fill("Algemene projectvoortgang bespreken.")
  await panel.getByRole("button", { name: "Op agenda plaatsen" }).click()
  await expect(
    page.getByText(
      "Ingepland voor overleg in de lokale sessie · back-up nodig",
    ),
  ).toBeVisible()

  await page.getByRole("link", { name: /^Journaal/ }).click()
  const topic = page.locator(".journal-topic").filter({
    hasText: "Tijdelijke toegang",
  })
  await topic.locator(".journal-topic__header").click()
  if (await page.getByLabel("Eigenschappen tonen").isVisible())
    await page.getByLabel("Eigenschappen tonen").click()
  const properties = page.getByRole("complementary", {
    name: "Topiceigenschappen",
  })
  await properties.getByLabel("Vergadering kiezen").selectOption({ index: 1 })
  await properties.getByRole("button", { name: "+ Voeg toe" }).click()

  await page
    .getByRole("navigation", { name: "Hoofdnavigatie" })
    .getByRole("link", { name: "Overleg" })
    .click()
  await page
    .getByRole("button", { name: "Projectoverleg agenda openen" })
    .click()
  const agenda = page.locator(".meeting-agenda--grouped")
  await expect(agenda).toContainText("PRJ-001 · Synthetisch renovatieproject")
  await expect(agenda).toContainText("TOP-001 Tijdelijke toegang")
})

test("vanuit het journaal klaarzetten voor een tweewekelijks overleg", async ({
  page,
}) => {
  const data = JSON.parse(
    await readFile("src/tests/fixtures/json/small-valid.json", "utf8"),
  )
  const project = data.records.projects[0]
  await page.goto("/#/dashboard")
  const chooser2 = await chooseJson(page)
  const dialog = page.getByRole("dialog", { name: "JSON-gegevensbestand" })
  await chooser2.setFiles({
    name: "reeks.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(data)),
  })
  await dialog.getByRole("button", { name: "Bestand openen" }).click()
  await page.goto(new URL("#/meetings/new", page.url()).href)
  await page.getByLabel("Titel").fill("Bouwteam")
  await page.getByLabel("Herhaling").selectOption("fortnight")
  await page.getByLabel("Nummer").fill("BO-009")
  await page.getByLabel("Datum").fill("2025-01-03")
  await page.locator('select[name="scopeId"]').selectOption(project.id)
  await page.getByRole("button", { name: "Overleg opslaan" }).click()
  await expect(page.getByRole("heading", { name: "Bouwteam" })).toBeVisible()
  const source = page.url()
  await page.goto(new URL("#/projects/" + project.id, page.url()).href)
  await page
    .getByRole("button", {
      name: "Tijdelijke toegang verplaatsen",
      exact: true,
    })
    .click()
  await page.getByRole("button", { name: "Agenderen", exact: true }).click()
  await page.getByRole("radio", { name: /Bouwteam/ }).check()
  await page
    .getByLabel("Reden of gewenste bespreking")
    .fill("Toegang afstemmen")
  await page.getByRole("button", { name: "Op agenda plaatsen" }).click()
  await expect(page.getByText(/Klaargezet voor/)).toBeVisible()
  await page.goto(source)
  await page.getByRole("button", { name: "Overlegacties" }).click()
  await page.getByRole("button", { name: "Vervolgoverleg maken" }).click()
  await expect(page.getByLabel("Datum")).toHaveValue("2025-01-17")
  await expect(page.getByLabel("Nummer")).toHaveValue("BO-010")
  await page.getByRole("button", { name: "Overleg opslaan" }).click()
  await expect(page.locator(".meeting-agenda-groups li")).toHaveCount(1)
  await expect(page.locator(".meeting-agenda-groups")).toContainText(
    "Toegang afstemmen",
  )
})
