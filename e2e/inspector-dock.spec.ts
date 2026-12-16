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
  await page.getByLabel("Eigenschappen tonen").click()
  await selected.getByText("Selectie opheffen").click()
  await expect(bar).toBeHidden()
})

test("vastgezet paneel op elke werkruimte, Nieuw blijft bereikbaar en Escape sluit alleen het menu", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1100, height: 740 })
  await page.goto("/#/dashboard")
  const chooser = await chooseJson(page)
  await chooser.setFiles("src/tests/fixtures/json/small-valid.json")
  await page.getByRole("button", { name: "Bestand openen" }).click()
  const toggle = page.locator(".dock-toggle")
  await toggle.click()
  const bar = page.locator(".dock-controls")
  await bar.getByText("Vastzetten").click()
  for (const path of [
    "portfolio",
    "actions",
    "planning",
    "settings",
    "dashboard",
    "meetings",
  ]) {
    await page.evaluate((path) => {
      location.hash = "#/" + path
    }, path)
    await expect(page).toHaveURL(new RegExp("#/" + path))
    await expect(page.locator(".dock-empty")).toBeVisible()
    await expect(toggle).toHaveAttribute("aria-expanded", "true")
  }
  for (const width of [320, 390, 768, 1100]) {
    await page.setViewportSize({ width, height: 740 })
    const title = page.getByRole("heading", {
      name: "Overleg",
      level: 1,
      exact: true,
    })
    await expect(title).toBeVisible()
    await expect
      .poll(() => title.evaluate((h) => h.clientWidth >= h.scrollWidth))
      .toBe(true)
    await expect(toggle).toBeVisible()
  }
  await page.getByRole("button", { name: "Nieuw", exact: true }).click()
  const menu = page.getByRole("menuitem", { name: /Nieuw overlegmoment/ })
  await expect(menu).toBeVisible()
  expect(
    await menu.evaluate((el) => {
      const box = el.getBoundingClientRect()
      return el.contains(
        document.elementFromPoint(box.right - 6, box.y + box.height / 2),
      )
    }),
  ).toBe(true)
  await page.keyboard.press("Escape")
  await expect(menu).toBeHidden()
  await expect(bar).toBeVisible()
  await bar.getByText("Groter").click()
  await expect(page.locator(".app-shell")).toHaveAttribute("data-dock", "full")
  await bar.getByText("Kleiner").click()
  await toggle.click()
  await expect(bar).toBeHidden()
  await expect(page.locator(".app-shell__body")).toHaveCSS(
    "margin-right",
    "0px",
  )
})
test("mobiel paneel bewaart invoer bij inklappen en wisselt terug na nieuwe actor", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 775 })
  await page.goto("/#/portfolio")
  const chooser = await chooseJson(page)
  await chooser.setFiles("src/tests/fixtures/json/small-valid.json")
  await page.getByRole("button", { name: "Bestand openen" }).click()
  await page.evaluate(() => {
    location.hash =
      "#/portfolio?record=project:50000000-0000-4000-8000-000000000001"
  })
  const project = page.locator(".project-inspector")
  await expect(project).toBeVisible()
  await expect(page.locator(".app-shell")).toHaveAttribute("data-dock", "full")
  const title = project.locator("input[name=title]")
  await title.fill("Lopende invoer")
  await page.locator(".dock-toggle").click()
  await expect(project).toBeHidden()
  await page.locator(".dock-toggle").click()
  await expect(title).toHaveValue("Lopende invoer")
  await project.getByRole("button", { name: /Nieuwe actor/ }).click()
  await expect(page.locator(".project-inline-panel")).toBeVisible()
  await expect(project).toBeHidden()
  await page.getByLabel("Actorpaneel sluiten").click()
  await page.setViewportSize({ width: 1280, height: 720 })
  await expect(page.locator(".app-shell")).toHaveAttribute("data-dock", "open")
  await page.setViewportSize({ width: 1, height: 1 })
  await expect(page.locator(".app-shell")).toHaveAttribute("data-dock", "open")
  await page.setViewportSize({ width: 390, height: 775 })
  await expect(page.locator(".app-shell")).toHaveAttribute(
    "data-dock",
    "closed",
  )
  await page.locator(".dock-toggle").click()
  await expect(title).toHaveValue("Lopende invoer")
})
