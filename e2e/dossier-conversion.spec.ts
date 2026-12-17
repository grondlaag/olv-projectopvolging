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
  if (await page.getByLabel("Eigenschappen tonen").isVisible())
    await page.getByLabel("Eigenschappen tonen").click()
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
  if (await page.getByLabel("Eigenschappen tonen").isVisible())
    await page.getByLabel("Eigenschappen tonen").click()
  await expect(
    page.getByRole("complementary", { name: "Topiceigenschappen" }),
  ).toBeVisible()
  await page.keyboard.press("Escape")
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

test("gelijknamige projecten samenvoegen en de bron opruimen zonder Structuur te verlaten", async ({
  page,
}) => {
  const data = JSON.parse(
    await readFile("src/tests/fixtures/json/small-valid.json", "utf8"),
  )
  const [target, source] = data.records.projects
  source.title = target.title = "Zelfde naam"
  data.records.projects.push({
    ...source,
    id: "50000000-0000-4000-8000-000000000099",
    code: "A-000",
    title: "Ander project",
  })
  await page.goto("/#/settings")
  const picker = await chooseJson(page)
  await picker.setFiles({
    name: "dubbel.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(data)),
  })
  const importer = page.getByRole("dialog", { name: "JSON-gegevensbestand" })
  await importer
    .getByLabel("Werken als")
    .selectOption({ label: "Testcoördinator" })
  await importer.getByRole("button", { name: "Bestand openen" }).click()
  await page
    .getByRole("link", { name: "Instellingen", exact: true })
    .first()
    .click()
  await page
    .getByRole("link", { name: "Structuur beheren", exact: true })
    .click()
  const row = page.locator(".org-node.project").filter({ hasText: source.code })
  await row.locator(".org-title").click()
  const url = page.url()
  await page.locator(".project-maintenance summary").click()
  await page.getByRole("button", { name: "Projecten samenvoegen" }).click()
  const dlg = page.locator("dialog.conversion")
  const radio = dlg.getByRole("radio")
  await expect(radio).toHaveCount(2)
  await expect(radio.first()).toHaveValue(target.id)
  await dlg.getByRole("searchbox").fill("PRJ-001 zelfde")
  await expect(radio).toHaveCount(1)
  await radio.check()
  await dlg.getByText("Voorstel bekijken").click()
  await dlg.getByRole("button", { name: "Samenvoegen", exact: true }).click()
  await expect(page).toHaveURL(url)
  await expect(row).toContainText("Afgesloten")
  const remove = page.getByRole("button", {
    name: "Samengevoegd project verwijderen",
  })
  page.once("dialog", (d) => d.dismiss())
  await remove.click()
  await expect(row).toBeVisible()
  page.once("dialog", (d) => d.accept())
  await remove.click()
  await expect(row).toHaveCount(0)
  await expect(
    page.locator(".org-node.project").filter({ hasText: target.code }),
  ).toBeVisible()
  await expect(page).toHaveURL(url)
})
