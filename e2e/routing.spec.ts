import { budgetEnabled } from "../src/config/features"
import { expect, test, type Page } from "@playwright/test"

async function openPortfolio(page: Page) {
  await page.goto("/#/portfolio")
  await page.getByRole("button", { name: "JSON openen", exact: true }).click()
  await page
    .locator('input[type="file"]')
    .setInputFiles("src/tests/fixtures/json/small-valid.json")
  await page.getByRole("button", { name: "Bestand openen" }).click()
  await page.getByRole("link", { name: "Portfolio", exact: true }).click()
}

test("een directe route zonder gegevens toont het startscherm", async ({
  page,
}) => {
  await page.goto("/#/portfolio")
  await expect(
    page.getByRole("heading", { name: "Projectopvolging" }),
  ).toBeVisible()
  await expect(
    page.getByRole("navigation", { name: "Hoofdnavigatie" }),
  ).toHaveCount(0)
  await expect(
    page.getByRole("button", { name: "Sessie herstellen" }),
  ).toHaveCount(0)
})

test("hashroutes werken na openen van een bestand", async ({ page }) => {
  await openPortfolio(page)

  await expect(
    page.getByRole("heading", { name: "Portfolio", exact: true }),
  ).toBeVisible()
  await page.getByRole("link", { name: "Mijn werk" }).click()
  await expect(page).toHaveURL(/#\/dashboard$/)
  await expect(
    page.getByRole("heading", { name: "Mijn werk", exact: true }),
  ).toBeVisible()
})

test("de technische navigatie blijft bruikbaar op een smal scherm", async ({
  page,
}) => {
  await page.setViewportSize({ width: 720, height: 900 })
  await openPortfolio(page)

  await expect(
    page.getByRole("navigation", { name: "Hoofdnavigatie" }),
  ).toBeVisible()
  await expect(page.getByRole("link", { name: "Mijn werk" })).toBeVisible()
  await expect(page.getByRole("link", { name: "Portfolio" })).toBeVisible()
  await expect(
    page.getByRole("link", { name: "Overleg", exact: true }),
  ).toBeVisible()
  await expect(page.getByRole("link", { name: "Budget" })).toHaveCount(
    budgetEnabled ? 1 : 0,
  )
})

test("compacte navigatie bewaart de voorkeur en laat het bestand ongemoeid", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await openPortfolio(page)
  const table = page.getByRole("region", { name: "Projecttabel" })
  await expect(table).toBeVisible()
  await page.getByRole("button", { name: "Navigatie uitklappen" }).click()
  const original = await table.evaluate((el) => el.clientWidth)
  const row = page.locator(".portfolio-row--project").first()
  expect((await row.boundingBox())!.y).toBeLessThan(500)
  await page.getByRole("button", { name: "Navigatie inklappen" }).click()
  expect(await table.evaluate((el) => el.clientWidth)).toBeGreaterThan(original)
  await page.getByLabel("Bestandsmenu").click()
  await expect(page.getByText("Bestand geopend", { exact: true })).toBeVisible()
  await page.reload()
  await page.getByRole("button", { name: "Sessie herstellen" }).click()
  await expect(
    page.getByRole("button", { name: "Navigatie uitklappen" }),
  ).toHaveAttribute("aria-expanded", "false")
  await page.getByRole("link", { name: "Mijn werk" }).click()
  await page.keyboard.press("Control+k")
  await expect(
    page.getByRole("combobox", { name: "Globaal zoeken" }),
  ).toBeFocused()
  await page.getByRole("button", { name: "Nieuw", exact: true }).click()
  await expect(page.getByRole("listbox")).toBeHidden()
  await expect(page.getByRole("menu")).toBeVisible()
  await page.keyboard.press("ArrowDown")
  await expect(page.getByRole("menuitem").first()).toBeFocused()
  await page.keyboard.press("ArrowUp")
  await expect(page.getByRole("menuitem").last()).toBeFocused()
  await page.keyboard.press("Escape")
  await expect(
    page.getByRole("button", { name: "Nieuw", exact: true }),
  ).toBeFocused()
  await page.keyboard.press("n")
  await page.getByRole("link", { name: "Planning", exact: true }).click()
  await expect(page.getByRole("menu")).toBeHidden()
  for (const width of [768, 390, 320]) {
    await page.setViewportSize({ width, height: 820 })
    await expect(
      page.getByRole("button", { name: "Navigatie uitklappen" }),
    ).toBeHidden()
    for (const link of await page
      .getByRole("navigation", { name: "Hoofdnavigatie" })
      .getByRole("link")
      .all())
      await expect(link).toBeInViewport({ ratio: 1 })
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width)
  }
})
