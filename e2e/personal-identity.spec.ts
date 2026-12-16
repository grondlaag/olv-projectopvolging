import { expect, test, type Page } from "@playwright/test"
import { readFile } from "node:fs/promises"
import { chooseJson } from "./choose-json"

async function review(page: Page, source: string) {
  await page.goto("/#/dashboard")
  const picker = await chooseJson(page)
  await picker.setFiles(source)
  return page.getByRole("dialog", { name: "JSON-gegevensbestand" })
}
test("Persoonlijke keuze blijft lokaal, werkruimte reist mee", async ({
  page,
  browser,
}) => {
  const reviewDialog = await review(
    page,
    "src/tests/fixtures/json/small-valid.json",
  )
  await expect(reviewDialog.getByLabel("Werken als")).toHaveValue("")
  await reviewDialog.getByRole("button", { name: "Bestand openen" }).click()
  await page.getByRole("button", { name: "Naam kiezen", exact: true }).click()
  const menu = page.getByRole("dialog", { name: "Werken als" })
  await menu.getByLabel("Persoon zoeken").fill("coörd")
  await menu.getByLabel("Persoon zoeken").press("Enter")
  await expect(page.locator(".identity-button")).toHaveText("T")
  await expect(page.locator(".app-header__status")).toContainText(
    "Bestand geopend",
  )
  await page.getByRole("link", { name: "Instellingen", exact: true }).click()
  await page.getByRole("tab", { name: "Algemeen" }).click()
  await page.getByRole("tab", { name: "Werkruimte" }).click()
  await page.getByLabel("Naam werkruimte").fill("Testomgeving")
  await page.getByLabel("Naam werkruimte").press("Tab")
  await page.getByLabel("Basisnaam voor downloads").fill("Team_bouw")
  await page.getByLabel("Basisnaam voor downloads").press("Enter")
  await expect(page.locator(".general-content")).toContainText("Team_bouw_")
  await page
    .getByLabel("Omschrijving", { exact: true })
    .and(page.locator(".general-fields textarea"))
    .fill("Gedeelde test")
  const downloaded = page.waitForEvent("download")
  await page.keyboard.press("Control+s")
  const file = await downloaded
  expect(file.suggestedFilename()).toMatch(/^Team_bouw_.*\.json$/)
  const path = test.info().outputPath("hernoemd.json")
  await file.saveAs(path)
  const data = JSON.parse(await readFile(path, "utf8"))
  expect(data.records.config[0].currentActorId).toBeUndefined()
  expect(data.records.config[0].workspace.description).toBe("Gedeelde test")
  expect(data.records.config[0].workspace.name).toBe("Testomgeving")
  expect(data.records.projects[0].audit.createdByActorId).toBe(
    data.records.actors[0].id,
  )
  const colleague = await browser.newPage({
    viewport: { width: 320, height: 680 },
  })
  try {
    const fresh = await review(colleague, path)
    await expect(fresh.getByLabel("Werken als")).toHaveValue("")
    await expect(fresh.getByText("Testomgeving")).toBeVisible()
    await fresh.getByRole("button", { name: "Bestand openen" }).click()
    await colleague.locator(".identity-button").click()
    const actorMenu = colleague.getByRole("dialog", { name: "Werken als" })
    await expect(actorMenu).toBeVisible()
    const box = await actorMenu.boundingBox()
    expect(box!.x).toBeGreaterThanOrEqual(0)
    expect(box!.x + box!.width).toBeLessThanOrEqual(320)
    await actorMenu.getByLabel("Persoon zoeken").fill("Nieuwe Collega")
    await actorMenu.getByText(/toevoegen aan Actoren/).click()
    await expect(colleague.locator(".identity-button")).toHaveText("NC")
  } finally {
    await colleague.close()
  }
  await page.reload()
  const again = await review(page, path)
  await expect(again.getByLabel("Werken als")).toHaveValue(
    data.records.actors[0].id,
  )
  await again.getByLabel("Werken als").selectOption("")
  await again.getByRole("button", { name: "Bestand openen" }).click()
  await expect(
    page.getByRole("button", { name: "Mijn naam kiezen", exact: true }),
  ).toBeVisible()
})
