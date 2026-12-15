import { chooseJson } from "./choose-json"
import { resolve } from "node:path"
import { expect, test } from "@playwright/test"

test("geoptimaliseerde werkflow blijft compact en contextvast", async ({
  page,
}) => {
  await page.goto("/#/dashboard")
  const chooser1 = await chooseJson(page)
  const importDialog = page.getByRole("dialog", {
    name: "JSON-gegevensbestand",
  })
  await chooser1.setFiles(
    resolve(process.cwd(), "src/tests/fixtures/json/small-valid.json"),
  )
  await importDialog.getByRole("button", { name: "Bestand openen" }).click()

  const search = page.getByRole("combobox", { name: "Globaal zoeken" })
  await search.click()
  const searchResults = page.locator(".global-search-results")
  await expect(searchResults).toBeVisible()
  const searchIsAboveNavigation = await page.evaluate(() => {
    const result = document.querySelector(".global-search-results button")
    if (!(result instanceof HTMLElement)) return false
    const bounds = result.getBoundingClientRect()
    const topElement = document.elementFromPoint(
      bounds.left + bounds.width / 2,
      bounds.top + Math.min(bounds.height / 2, 20),
    )
    return Boolean(topElement?.closest(".global-search-results"))
  })
  expect(searchIsAboveNavigation).toBe(true)
  await page.keyboard.press("Escape")

  await expect(page.getByRole("heading", { name: "Mijn werk" })).toBeVisible()
  await page.screenshot({
    path: "test-results/ux-dashboard.png",
    fullPage: true,
  })

  await page.getByRole("button", { name: "Nieuw" }).click()
  await expect(
    page.getByRole("menuitem", { name: /Nieuw projectdossier/ }),
  ).toBeVisible()
  await page.keyboard.press("Escape")

  await page
    .getByRole("navigation", { name: "Hoofdnavigatie" })
    .getByRole("link", { name: "Portfolio" })
    .click()
  await expect(
    page.getByRole("region", { name: "Filters" }).getByLabel("Status"),
  ).not.toBeVisible()
  await page.getByRole("button", { name: "Filters", exact: true }).click()
  await expect(
    page.getByRole("region", { name: "Filters" }).getByLabel("Status"),
  ).toBeVisible()
  const group = page
    .getByRole("region", { name: "Filters" })
    .getByRole("combobox", { name: "Groep", exact: true })
  await group.selectOption("ungrouped")
  await expect(
    page.getByRole("button", { name: "Zonder groep verwijderen" }),
  ).toBeVisible()
  await group.selectOption("")
  await page.screenshot({
    path: "test-results/ux-portfolio.png",
    fullPage: true,
  })

  await page.keyboard.press("Escape")
  await page.locator(".portfolio-row--project .code-link").first().click()
  await page.getByRole("link", { name: "Open volledig dossier" }).click()
  await page.locator(".main-navigation__quick > summary").click()
  const quickList = page.locator(".main-navigation__quick ul")
  await expect(quickList).toBeVisible()
  expect(await quickList.locator("li").count()).toBeLessThanOrEqual(5)
  expect(
    await quickList.evaluate((element) => ({
      display: getComputedStyle(element).display,
      overflowY: getComputedStyle(element).overflowY,
    })),
  ).toEqual({ display: "grid", overflowY: "auto" })
  await page.locator(".main-navigation__quick > summary").click()
  await page.getByRole("button", { name: "Projectacties" }).click()
  await page.getByRole("button", { name: "Project bewerken" }).click()
  await expect(
    page.getByRole("heading", { name: "Project bewerken" }),
  ).toBeVisible()
  await expect(page.getByLabel("Voortgang (%)")).toBeVisible()
  await page.screenshot({
    path: "test-results/ux-project-editor.png",
    fullPage: true,
  })

  await page.getByLabel("Titel").fill("Nog niet bewaarde projecttitel")
  await page
    .getByRole("navigation", { name: "Hoofdnavigatie" })
    .getByRole("link", { name: "Portfolio" })
    .click()
  const guard = page.getByRole("alertdialog", {
    name: "Deze wijzigingen zijn nog niet toegepast",
  })
  await expect(guard).toBeVisible()
  await page.screenshot({
    path: "test-results/ux-unsaved-project-guard.png",
    fullPage: true,
  })
  await guard.getByRole("button", { name: "Verder bewerken" }).click()
  await expect(page.getByLabel("Titel")).toHaveValue(
    "Nog niet bewaarde projecttitel",
  )
})
