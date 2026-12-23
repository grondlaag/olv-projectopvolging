import { test, expect, type Page } from "@playwright/test"
import { chooseJson } from "./choose-json"

async function open(page: Page) {
  await page.goto("/#/dashboard")
  const file = await chooseJson(page)
  await file.setFiles("src/tests/fixtures/json/small-valid.json")
  // Responsibility transfers require an identified editor for their audit trail.
  await page
    .getByRole("combobox", { name: "Werken als", exact: true })
    .selectOption({ label: "Testcoördinator" })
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
    page
      .getByRole("table", { name: "Actoren" })
      .locator("tbody tr[data-active]"),
  ).toHaveCount(1)
  await page.getByLabel("Filter op team").selectOption("")
  await page.getByLabel("Naam · Testcoördinator", { exact: true }).click()
  const panel = page.getByRole("dialog", { name: "Testcoördinator" })
  await panel.getByRole("button", { name: "Overdragen", exact: true }).click()
  await panel.getByLabel("Opvolger").fill("Techniek")
  await panel.getByRole("button", { name: /Nieuwe collega/ }).click()
  const confirm = panel.getByRole("button", {
    name: "Overdragen en inactief maken",
  })
  await expect(
    panel.locator(".actor-impact").getByText(/Synthetisch renovatieproject/),
  ).toBeVisible()
  await expect(
    panel.locator(".actor-impact").getByText(/Tijdelijke toegang/),
  ).toBeVisible()
  await expect(panel.getByText("Blijft bij Testcoördinator")).toBeVisible()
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
  await page
    .getByRole("link", { name: "Structuur beheren", exact: true })
    .click()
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

test("teams in de tabel, kolomsortering en opnieuw activeren", async ({
  page,
}) => {
  await open(page)
  await page.getByRole("tab", { name: "Algemeen" }).click()
  await expect(
    page.getByRole("button", { name: "+ Actor", exact: true }),
  ).toHaveCount(0)
  await page.getByRole("button", { name: "+ Team" }).click()
  const team = page.getByLabel("Nieuwe teamnaam")
  await team.fill("Bouw")
  await team.press("Enter")
  const entry = page.getByLabel("Nieuwe actornaam · Bouw")
  await expect(entry).toBeFocused()
  await entry.fill("Collega A")
  await entry.press("Enter")
  await entry.fill("Collega B")
  await entry.press("Enter")
  await expect(page.getByLabel("Teams · Collega B")).toHaveValue("Bouw")
  const org = page.getByLabel("Organisatie · Collega A")
  await org.fill("Zorg")
  await org.press("Enter")
  const list = page.getByRole("rowgroup", { name: "Bouw" })
  for (const name of [
    "Organisatie",
    "Rol",
    "E-mail",
    "Type",
    "Teams",
    "Actief",
    "Naam",
  ]) {
    const header = page.getByRole("columnheader", { name, exact: true })
    await header.getByRole("button").click()
    await expect(header).toHaveAttribute("aria-sort", "ascending")
    if (name === "Organisatie")
      await expect(list.locator("tr[data-active] input").first()).toHaveValue(
        "Collega B",
      )
    await header.getByRole("button").click()
    await expect(header).toHaveAttribute("aria-sort", "descending")
    if (name === "Organisatie")
      await expect(list.locator("tr[data-active] input").first()).toHaveValue(
        "Collega A",
      )
  }
  const collapse = list.getByRole("button", { name: /Bouw/ })
  await collapse.click()
  await expect(entry).toBeHidden()
  await collapse.click()
  const active = page.getByRole("switch", { name: "Actief · Collega A" })
  await active.click()
  await expect(active).toHaveCount(0)
  await page.getByLabel("Filter op activiteit").selectOption("inactive")
  await expect(active).not.toBeChecked()
  await active.click()
  await page.getByLabel("Filter op activiteit").selectOption("active")
  await expect(active).toBeChecked()
  await page.getByLabel("Filter op team").selectOption("")
  await page.getByRole("switch", { name: "Actief · Testcoördinator" }).click()
  await expect(page.getByLabel("Opvolger", { exact: true })).toBeVisible()
  await expect(
    page.getByRole("switch", { name: "Actief · Testcoördinator" }),
  ).toBeChecked()
  await page.getByRole("button", { name: "Samenvoegen", exact: true }).click()
  await page.getByRole("button", { name: /Collega A/ }).click()
  await expect(page.getByText(/E-mail · .* toegevoegd/)).toBeVisible()
  await expect(page.getByText(/Zorg behouden/)).toBeVisible()
  await page.getByLabel("Beheerpaneel sluiten").click()
  await expect(
    page.getByRole("switch", { name: "Actief · Testcoördinator" }),
  ).toBeChecked()
})
