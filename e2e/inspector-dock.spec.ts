import { expect, test } from "@playwright/test"
import { chooseJson } from "./choose-json"

test("Eigenschappen volgen de selectie met behoud van werkruimte", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1400, height: 840 })
  await page.goto("/#/portfolio")
  const chooser = await chooseJson(page)
  await chooser.setFiles("src/tests/fixtures/json/small-valid.json")
  await page.getByRole("button", { name: "Bestand openen" }).click()
  await page.getByRole("link", { name: "Portfolio", exact: true }).click()
  await page.locator(".code-link").first().click()
  const bar = page.locator(".dock-controls")
  const panel = page.locator(".project-inspector")
  await expect(panel).toBeVisible()
  await bar.getByRole("separator").press("ArrowLeft")
  await expect(page.locator(".app-shell__body")).toHaveCSS(
    "margin-right",
    "360px",
  )
  const title = panel.locator('[name="title"]')
  const original = await title.inputValue()
  await title.fill("Proef")
  await title.press("Tab")
  await expect(panel.getByText("Wijziging ongedaan maken")).toBeVisible()
  await panel.getByText("Wijziging ongedaan maken").click()
  await expect(title).toHaveValue(original)
  await bar.getByText("Vastzetten").click()
  await panel.getByRole("button", { name: "Paneel sluiten" }).click()
  await expect(page.locator(".dock-empty")).toBeVisible()
  await bar.getByText("Losmaken").click()
  await expect(bar).toBeHidden()
  await page.getByLabel("PRJ-001 selecteren", { exact: true }).check()
  await page.getByLabel("PRJ-002 selecteren", { exact: true }).check()
  const selected = page.locator(".selection-panel")
  await expect(selected).toContainText("2 geselecteerd")
  await page.setViewportSize({ width: 390, height: 800 })
  await expect(selected).toBeVisible()
  await bar.getByText("Groter").click()
  await bar.getByLabel("Eigenschappen inklappen").click()
  await expect(selected).toBeHidden()
  await bar.getByLabel("Eigenschappen tonen").click()
  await selected.getByText("Selectie opheffen").click()
  await expect(bar).toBeHidden()
})
