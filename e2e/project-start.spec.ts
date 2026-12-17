import { test, expect, type Page } from "@playwright/test"
import { readFile } from "node:fs/promises"
import { chooseJson } from "./choose-json"

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true })
const link = (page: Page, name: string) =>
  page.getByRole("link", { name, exact: true })
const input = (page: Page) =>
  page.getByRole("textbox", { name: /Nieuwe bijdrage/ }).first()
async function start(page: Page) {
  await page.goto("/#/dashboard")
  await button(page, "Nieuw").click()
}
async function records(page: Page) {
  const promise = page.waitForEvent("download")
  await page.keyboard.press("Control+s")
  const output = await promise
  return JSON.parse(await readFile(await output.path(), "utf8")).records
}

test("eerste bijdrage op mobiel blijft na annuleren staan en wordt bij naamkeuze één keer verzonden", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 740 })
  await start(page)
  await page.getByLabel("Projectnaam").fill("Deuren")
  await page.getByLabel("Projectnaam").press("Enter")
  await expect(input(page)).toBeFocused()
  const text = "Afspraak opmeting"
  await input(page).fill(text)
  await input(page).press("Enter")
  const panel = page.getByRole("dialog", { name: "Bijdrage plaatsen als" })
  await expect(panel.getByLabel("Persoon zoeken")).toBeFocused()
  await panel.getByRole("button", { name: "Annuleren" }).click()
  await expect(panel).toBeHidden()
  await expect(input(page)).toHaveValue(text)
  await expect(page.locator(".journal-entry")).toHaveCount(0)
  await input(page).press("Enter")
  await panel.getByLabel("Persoon zoeken").press("Escape")
  await expect(panel).toBeHidden()
  await expect(input(page)).toHaveValue(text)
  await input(page).press("Enter")
  await panel.getByLabel("Persoon zoeken").fill("Testgebruiker")
  await panel.getByLabel("Persoon zoeken").press("Enter")
  await expect(panel).toBeHidden()
  await expect(input(page)).toHaveValue("")
  await expect(page.getByText(text, { exact: true })).toHaveCount(1)
  await input(page).fill("Tweede stand")
  await input(page).press("Enter")
  await expect(page.getByText("Tweede stand", { exact: true })).toBeVisible()
  const saved = await records(page)
  expect(saved.projects[0]).toMatchObject({
    code: "P-001",
    title: "Deuren",
    status: "Idee",
  })
  expect(saved.actors).toHaveLength(1)
  expect(saved.updates).toHaveLength(2)
  expect(
    saved.updates.every(
      (u: { authorActorId: string }) => u.authorActorId === saved.actors[0].id,
    ),
  ).toBe(true)
  expect(saved.config[0].currentActorId).toBeUndefined()
})

test("lege portfolio toont één aanmaakactie, een naam opent het journaal en een tweede project krijgt een vrije code", async ({
  page,
}) => {
  await start(page)
  await button(page, "Leeg starten in Instellingen").click()
  await link(page, "Portfolio").click()
  await expect(button(page, "Filters wissen")).toHaveCount(0)
  await expect(button(page, "Eerste project aanmaken")).toHaveCount(1)
  await expect(button(page, "+ Nieuw project")).toHaveCount(0)
  await button(page, "Eerste project aanmaken").click()
  await expect(page.getByLabel("Projectnaam")).toBeFocused()
  await expect(page.getByLabel("Groep", { exact: true })).toHaveCount(0)
  await button(page, "Project aanmaken").click()
  await expect(page.getByRole("alert")).toContainText("Vul een projectnaam in")
  await page.getByLabel("Projectnaam").fill("Gevel")
  await page.getByLabel("Projectnaam").press("Enter")
  await expect(input(page)).toBeFocused()
  await expect(page.locator(".project-identity")).toContainText("P-001")
  await expect(page.locator(".project-identity")).not.toContainText("cluster")
  await link(page, "Terug naar portfolio").click()
  await button(page, "+ Nieuw project").click()
  await page.getByLabel("Projectnaam").fill("Dak")
  await button(page, "Meer gegevens").click()
  await expect(page.getByLabel("Titel", { exact: true })).toHaveValue("Dak")
  await expect(page.getByLabel("Projectcode")).toHaveValue("P-002")
  await expect(
    page.getByLabel("Groep", { exact: true }).locator("option"),
  ).toHaveCount(1)
  await page.getByLabel("Projectcode").fill("p-000")
  await button(page, "Project opslaan").click()
  await expect(page.getByText("Kies een vrije projectcode.")).toBeVisible()
  await page.getByLabel("Projectcode").fill("p-001")
  await button(page, "Project opslaan").click()
  await expect(page.getByText("Kies een vrije projectcode.")).toBeVisible()
  await page.getByLabel("Projectcode").fill("P-002")
  await button(page, "Project opslaan").click()
  await expect(input(page)).toBeVisible()
  const saved = await records(page)
  expect(saved.projects.map((p: { code: string }) => p.code)).toEqual([
    "P-001",
    "P-002",
  ])
  expect(saved.chapters).toHaveLength(1)
})

test("invoer in boom en tabel blijft ter plaatse, een groepspad loopt door tot de projectkop", async ({
  page,
}) => {
  await start(page)
  await button(page, "Leeg starten in Instellingen").click()
  await page
    .getByRole("link", { name: "Structuur beheren", exact: true })
    .click()
  await button(page, "＋ Project").first().click()
  await page.getByLabel("Projectnaam").fill("Dak")
  await page.getByLabel("Projectnaam").press("Enter")
  await expect(page.locator(".org-list")).toContainText("P-001")
  await button(page, "Structuur als Invoertabel").click()
  const add = page.getByLabel("Snel toevoegen", { exact: true })
  await add.fill("Campus")
  await add.press("Enter")
  await page.getByLabel("Toevoegen onder").selectOption({ index: 1 })
  await add.fill("Oost")
  await add.press("Enter")
  await page.getByLabel("Toevoegen onder").selectOption({ index: 2 })
  await page.getByLabel("Nieuw type").selectOption({ label: "Project" })
  await add.fill("Isolatie")
  await add.press("Enter")
  await expect(page.getByLabel("Naam P-002", { exact: true })).toHaveValue(
    "Isolatie",
  )
  await expect(page).toHaveURL(/#\/portfolio\?structuur=tabel/)
  await expect(add).toBeFocused()
  await link(page, "Portfolio").click()
  await button(page, "+ Nieuw project").click()
  await page
    .getByLabel("Groep", { exact: true })
    .selectOption({ label: "G-1 · Campus › G-2 · Oost" })
  await page.getByLabel("Projectnaam").fill("Verlichting")
  await page.getByLabel("Projectnaam").press("Enter")
  await expect(page.locator(".project-identity")).toContainText(
    "P-003 · Campus · Oost",
  )
  await expect(input(page)).toBeFocused()
})

test("een bestaande auteur kiezen bewaart de eerste bijdrage bij de juiste persoon", async ({
  page,
}) => {
  await page.goto("/#/dashboard")
  await (
    await chooseJson(page)
  ).setFiles("src/tests/fixtures/json/small-valid.json")
  await button(page, "Bestand openen").click()
  await link(page, "Portfolio").click()
  await button(page, "+ Nieuw project").click()
  await page.getByLabel("Projectnaam").fill("Uitbreiding")
  await button(page, "Project aanmaken").click()
  await input(page).fill("Nieuwe opmeting")
  await input(page).press("Enter")
  const picker = page.getByRole("dialog", { name: "Bijdrage plaatsen als" })
  await picker.getByRole("button", { name: /Testcoördinator/ }).click()
  await expect(input(page)).toHaveValue("")
  await expect(page.getByText("Nieuwe opmeting", { exact: true })).toHaveCount(
    1,
  )
  const saved = await records(page)
  const authors = saved.actors.filter(
    (a: { displayName: string }) => a.displayName === "Testcoördinator",
  )
  expect(authors).toHaveLength(1)
  expect(
    saved.updates.find((u: { text: string }) => u.text === "Nieuwe opmeting")
      .authorActorId,
  ).toBe(authors[0].id)
})
