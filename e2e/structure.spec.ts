import { test, expect } from "@playwright/test"
import { chooseJson } from "./choose-json"
test("boom en canvas delen projecten, wijzigingen en herstel", async ({
  page,
}) => {
  await page.goto("/#/portfolio")
  const picker = await chooseJson(page)
  await picker.setFiles("src/tests/fixtures/json/small-valid.json")
  await page.getByRole("button", { name: "Bestand openen" }).click()
  await page.getByRole("link", { name: "Portfolio", exact: true }).click()
  const views = page.getByLabel("Portfolio weergaven")
  await views.click()
  await page
    .getByRole("button", { name: "Grafisch", exact: true })
    .first()
    .click()
  const org = page.locator(".org")
  await expect(org.locator(".org-graph")).toBeVisible()
  await org.getByText("＋ Groep", { exact: true }).click()
  await org.getByLabel("Groepsnaam").fill("Campus West")
  await org.getByLabel("Groepsnaam").press("Enter")
  await org.getByLabel("Subgroep onder Campus West").click()
  await org.getByLabel("Groepsnaam").fill("Gebouw A")
  await org.getByLabel("Groepsnaam").press("Enter")
  await views.click()
  await page.getByRole("button", { name: "Boom", exact: true }).click()
  const insert = org.getByLabel("Invoegen voor Gebouw A")
  await org.getByText("Gebouw A", { exact: false }).first().hover()
  await expect(insert).toHaveCSS("opacity", "0")
  await insert.hover()
  await expect(insert).toHaveCSS("opacity", "1")
  await expect(org.locator(".org-node.subgroup").first()).toHaveCSS(
    "background-color",
    "rgb(244, 246, 248)",
  )
  const source = org.locator(".project").first()
  const name = await source.locator(".org-title").innerText()
  await source.dragTo(org.locator(".org-node").filter({ hasText: "Gebouw A" }))
  await expect(
    org.locator(".org-node").filter({ hasText: "Campus West" }),
  ).toContainText("1 project")
  await org.getByText("Ongedaan maken").click()
  await expect(
    org.locator(".org-node").filter({ hasText: "Campus West" }),
  ).toContainText("0 projecten")
  await expect(source.locator(".org-title")).toHaveText(name)
  await org.getByLabel("Invoegen voor Gebouw A").click()
  await org.getByLabel("Soort", { exact: true }).selectOption("project")
  const input = org.getByLabel("Projectnaam")
  await input.fill("Nieuwe deuren")
  await input.press("Enter")
  const added = org.locator(".org-node").filter({ hasText: "Nieuwe deuren" })
  await added.locator("small").dblclick()
  await org.getByLabel("Nummer").fill("A-053")
  await org.getByLabel("Nummer").press("Enter")
  await expect(added).toContainText("A-053")
  await added.locator(".org-title").click()
  await expect(page.locator(".project-inspector")).toBeVisible()
  await page.keyboard.press("Escape")
  await page.setViewportSize({ width: 375, height: 812 })
  await views.click()
  await page.getByRole("button", { name: "Grafisch", exact: true }).click()
  await org.getByText("Passend").click()
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(375)
})
