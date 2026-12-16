import { test, expect, type Page } from "@playwright/test"
import { chooseJson } from "./choose-json"

async function open(page: Page) {
  await page.goto("/#/dashboard")
  const file = await chooseJson(page)
  await file.setFiles("src/tests/fixtures/json/small-valid.json")
  await page.getByRole("button", { name: "Bestand openen" }).click()
  await page
    .getByRole("link", { name: "Instellingen", exact: true })
    .first()
    .click()
}

test("teams, filter, selectie en veilige overdracht", async ({ page }) => {
  await open(page)
  await page.getByRole("tab", { name: "Algemeen" }).click()
  const name = page.getByLabel("Nieuwe actornaam")
  await name.fill("Nieuwe collega")
  await name.press("Enter")
  const team = page.getByLabel("Teams · Nieuwe collega")
  await team.fill("Bouw; Techniek")
  await team.press("Enter")
  await page.getByLabel("Filter op team").selectOption({ label: "Bouw" })
  await expect(
    page.getByRole("table", { name: "Actoren" }).locator("tbody tr"),
  ).toHaveCount(1)
  await page.getByLabel("Filter op team").selectOption("")
  await page.getByLabel("Details van Testcoördinator").click()
  const panel = page.getByRole("dialog", { name: "Testcoördinator" })
  await panel.getByRole("button", { name: "Overdragen", exact: true }).click()
  await panel.getByLabel("Opvolger").fill("Techniek")
  await panel.getByRole("button", { name: /Nieuwe collega/ }).click()
  const confirm = panel.getByRole("button", {
    name: "Overdragen en inactief maken",
  })
  await expect(confirm).toBeVisible()
  page.once("dialog", (d) => d.dismiss())
  await confirm.click()
  await expect(panel).toBeVisible()
  page.once("dialog", (d) => d.accept())
  await confirm.click()
  await expect(panel).toBeHidden()
  await page.getByLabel("Filter op activiteit").selectOption("inactive")
  await expect(
    page.getByLabel("Naam · Testcoördinator", { exact: true }),
  ).toBeVisible()
  await expect(page.getByLabel("Actief · Testcoördinator")).not.toBeChecked()
  await page.setViewportSize({ width: 375, height: 720 })
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(375)
})

test("Shift selecteert projecten in de boom en past alleen gewijzigde velden toe", async ({
  page,
}) => {
  await open(page)
  const projects = page.locator(".org-node.project .org-title")
  await projects.first().click()
  await projects.last().click({ modifiers: ["Shift"] })
  const panel = page.getByLabel("Structuurselectie")
  await expect(panel).toContainText("2 geselecteerd")
  await expect(panel.getByLabel("Status", { exact: true })).toHaveValue(
    "__mixed",
  )
  const field = panel.getByLabel("Site", { exact: true })
  await field.fill("Campus")
  await panel.getByRole("button", { name: "Toepassen op 2 projecten" }).click()
  await expect(panel.getByText("Wijzigingen toegepast")).toBeVisible()
  await expect(panel.getByLabel("Status", { exact: true })).toHaveValue(
    "__mixed",
  )
  await panel.getByText("Selectie wissen").click()
  await projects.first().click()
  await expect(page.locator('.project-inspector [name="site"]')).toHaveValue(
    "Campus",
  )
  await page.getByRole("link", { name: "Open volledig dossier" }).click()
  await expect(page.locator(".project-identity")).toBeVisible()
  await expect(page.locator(".project-inspector")).toBeVisible()
  await page.goBack()
  await expect(page.locator(".org-node.project.chosen")).toHaveCount(1)
})
