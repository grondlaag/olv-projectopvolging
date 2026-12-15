import { chooseJson } from "./choose-json"
import { test, expect } from "@playwright/test"
import { readFile } from "node:fs/promises"

test("topic en project omzetten via controle, ook op mobiel", async ({
  page,
}) => {
  page.setDefaultTimeout(5500)
  const file = "src/tests/fixtures/json/small-valid.json"
  const data = JSON.parse(await readFile(file, "utf8"))
  const { records } = data
  const source = records.projects[0]
  records.planningDependencies = []
  await page.goto("/#/dashboard")
  const chooser1 = await chooseJson(page)
  const importer = page.getByRole("dialog", { name: "JSON-gegevensbestand" })
  await chooser1.setFiles({
    name: "demo.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(data)),
  })
  await importer
    .getByLabel("Werken als")
    .selectOption({ label: "Testcoördinator" })
  await importer.getByRole("button", { name: "Bestand openen" }).click()
  await expect(importer).toBeHidden()
  await page.goto(new URL("#/projects/" + source.id, page.url()).href)
  await page
    .locator(".journal-topic__header")
    .filter({ hasText: "Tijdelijke toegang" })
    .click()
  await page.getByRole("button", { name: "Topic naar project" }).click()
  const dialog = page.locator("dialog.conversion")
  await dialog.getByLabel("Nieuwe projectcode").fill("P-420")
  await dialog.getByText("Voorstel bekijken").click()
  await expect(dialog.getByRole("status")).toContainText("P-420")
  await dialog.getByText("Annuleren").click()
  await expect(page.locator(".project-identity")).toContainText(source.code)
  await page.getByRole("button", { name: "Topic naar project" }).click()
  await dialog.getByLabel("Nieuwe projectcode").fill("P-420")
  await dialog.getByText("Voorstel bekijken").click()
  await dialog.getByText("Omzetten", { exact: true }).click()
  await expect(page.locator(".project-identity")).toContainText("P-420")
  await page
    .getByRole("complementary", { name: "Topiceigenschappen" })
    .getByRole("button", { name: "Sluiten" })
    .click()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByLabel("Projectacties").click()
  await page.getByRole("button", { name: "Project naar topic" }).click()
  await dialog.getByLabel("Doelproject").selectOption(source.id)
  await dialog.getByText("Voorstel bekijken").click()
  await expect(dialog.getByRole("status")).toContainText(source.code)
  expect(
    await dialog.evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(1)
  await dialog.getByText("Omzetten", { exact: true }).click()
  await expect(page.locator(".project-identity")).toContainText(source.code)
  await expect(page.locator(".journal-board")).toContainText(
    "Tijdelijke toegang",
  )
})
