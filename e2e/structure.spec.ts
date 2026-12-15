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
  await page
    .getByRole("button", { name: "Grafisch", exact: true })
    .first()
    .click()
  const org = page.locator(".org")
  await expect(org.locator(".org-graph")).toBeVisible()
  await org.getByText("＋ Groep", { exact: true }).click()
  await org.getByLabel("Groepsnaam").fill("Campus West")
  await org.getByLabel("Groepsnaam").press("Enter")
  await org.getByText("Klaar").click()
  await org.getByLabel("Subgroep onder Campus West").click()
  await org.getByLabel("Groepsnaam").fill("Gebouw A")
  await org.getByLabel("Groepsnaam").press("Enter")
  await org.getByText("Klaar").click()
  await org.getByText("Boom", { exact: true }).click()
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
  await page.setViewportSize({ width: 375, height: 812 })
  await org.getByText("Grafisch", { exact: true }).click()
  await org.getByText("Passend").click()
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(375)
})
