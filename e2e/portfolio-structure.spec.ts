import { test, expect, type Page } from "@playwright/test"
import { readFile } from "node:fs/promises"
import { randomUUID } from "node:crypto"
import { chooseJson } from "./choose-json"

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true })
async function portfolio(page: Page) {
  const data = JSON.parse(
    await readFile("src/tests/fixtures/json/small-valid.json", "utf8"),
  )
  const topics = data.records.topics
  topics.push({
    ...topics[0],
    id: randomUUID(),
    code: "TOP-002",
    title:
      "Aansluiting op de bestaande gebouwen en technische installaties " +
      "A".repeat(75),
    order: 2,
  })
  await page.goto("/#/dashboard")
  const picker = await chooseJson(page)
  await picker.setFiles({
    name: "portfolio.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(data)),
  })
  await button(page, "Bestand openen").click()
  await page
    .getByRole("link", { name: "Portfolio", exact: true })
    .first()
    .click()
}
test("F33 · korte en lange topics volgen de titel bij horizontaal scrollen en een bredere code", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1050, height: 720 })
  await portfolio(page)
  await button(page, "Onderwerpen PRJ-001").click()
  const topics = page.locator(".topic-info a")
  await expect(topics).toHaveCount(2)
  expect(
    await topics
      .filter({ hasText: "TOP-002" })
      .evaluate((el) => el.getClientRects().length),
  ).toBeGreaterThan(1)
  const left = async () => {
    const title = page
      .locator(".portfolio-row--project")
      .filter({ hasText: "PRJ-001" })
      .locator(".project-title-text")
    const x = await title.evaluate((el) => el.getBoundingClientRect().left)
    for (const topic of await topics.all()) {
      const position = await topic.evaluate((el) => ({
        x: el.getBoundingClientRect().left,
        fits: el.parentElement!.scrollWidth <= el.parentElement!.clientWidth,
      }))
      expect(Math.abs(position.x - x)).toBeLessThan(1)
      expect(position.fits).toBe(true)
    }
    return x
  }
  const x = await left()
  await page.locator("th[data-col=code] .resize").press("ArrowRight")
  await page.locator(".sheet-scroll").evaluate((el) => {
    el.scrollLeft = 150
  })
  expect(
    await page.locator(".sheet-scroll").evaluate((el) => el.scrollLeft),
  ).toBeGreaterThan(0)
  expect(await left()).toBeGreaterThan(x)
  await topics.first().click()
  await expect(page).toHaveURL(/projects\/[^/]+\/topics\//)
})
test("F34 · plus in een ingeklapte groep, subgroep, eerste project en herstel zonder dossiersprong", async ({
  page,
}) => {
  await portfolio(page)
  const group = page.locator("tr.group").filter({ hasText: "Zorgcampus" })
  await group.locator("[aria-expanded]").click()
  await button(page, "Toevoegen onder Zorgcampus").click()
  await expect(group.locator("[aria-expanded]")).toHaveAttribute(
    "aria-expanded",
    "true",
  )
  const form = page.getByRole("form", { name: "Nieuw onder Zorgcampus" })
  await expect(form.getByLabel("Projectnaam")).toBeFocused()
  await form.getByLabel("Soort").selectOption("group")
  await form.getByLabel("Groepsnaam").fill("Revalidatie")
  await form.getByLabel("Groepsnaam").press("Enter")
  await button(page, "Toevoegen onder Revalidatie").click()
  await page.getByLabel("Projectnaam", { exact: true }).fill("Gevel")
  await page.keyboard.press("Enter")
  await expect(page).toHaveURL(/#\/portfolio$/)
  await expect(
    page.locator("tr.group").filter({ hasText: "Revalidatie" }),
  ).toContainText("1")
  await expect(
    page.locator(".project-title-text").filter({ hasText: "Gevel" }),
  ).toBeVisible()
  await button(page, "Ongedaan maken").click()
  await expect(
    page.locator(".project-title-text").filter({ hasText: "Gevel" }),
  ).toHaveCount(0)
  await page.setViewportSize({ width: 375, height: 720 })
  await button(page, "Toevoegen onder Revalidatie").click()
  await page.getByLabel("Projectnaam", { exact: true }).fill("Vervalt")
  await page.keyboard.press("Escape")
  await expect(page.locator(".group-entry")).toHaveCount(0)
  await button(page, "Toevoegen onder Revalidatie").click()
  await page.getByLabel("Projectnaam", { exact: true }).fill("Inkom")
  await page.keyboard.press("Enter")
  await expect(page.locator(".mobile-projects")).toContainText("Inkom")
  await expect(page.locator(".mobile-projects")).not.toContainText("Vervalt")
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(375)
})
test("F34 · één beheerplek, zoeken en terugkeren met dezelfde filters en open topics", async ({
  page,
}) => {
  await portfolio(page)
  await button(page, "Onderwerpen PRJ-001").click()
  const term = page.getByLabel("Zoekterm", { exact: true })
  await term.fill("PRJ-001")
  await expect(page.locator(".portfolio-row--project")).toHaveCount(1)
  await button(page, "Structuur beheren").click()
  await expect(page.locator(".org-node.project")).toHaveCount(1)
  await button(page, "Structuur als Grafisch").click()
  await expect(page.locator(".org-graph .project")).toHaveCount(1)
  await term.fill("PRJ-002")
  await expect(page.locator(".org-graph .project")).toContainText("PRJ-002")
  await button(page, "Structuur als Invoertabel").click()
  await expect(page.getByLabel("Naam PRJ-002")).toBeVisible()
  await term.fill("PRJ-001")
  await expect(page.getByLabel("Naam PRJ-001")).toBeVisible()
  await button(page, "Terug naar overzicht").click()
  await expect(term).toHaveValue("PRJ-001")
  await expect(page.locator(".topic-line")).toHaveCount(2)
  await page.goto(new URL("#/settings?tab=structure", page.url()).href)
  await expect(page).toHaveURL(/#\/portfolio\?structuur=boom&weergave=all/)
  await expect(page.locator(".org-node.project")).toHaveCount(2)
})

test("F34 · een filter verbergt de invoer pas na bevestiging en kan een nieuw project terug tonen", async ({
  page,
}) => {
  await portfolio(page)
  const search = page.getByLabel("Zoekterm", { exact: true })
  await search.pressSequentially("PRJ-001")
  await expect(search).toHaveValue("PRJ-001")
  await button(page, "Toevoegen onder Zorgcampus").click()
  const name = page.getByLabel("Projectnaam", { exact: true })
  await name.fill("Aanbouw")
  await button(page, "Structuur beheren").click()
  await button(page, "Verder bewerken").click()
  await expect(name).toHaveValue("Aanbouw")
  await name.press("Enter")
  await expect(
    page.getByText("Toegevoegd buiten de huidige selectie.", { exact: false }),
  ).toBeVisible()
  await page
    .locator(".sheet-edit")
    .getByRole("button", { name: "Filters wissen" })
    .click()
  await expect(
    page.locator(".project-title-text").filter({ hasText: "Aanbouw" }),
  ).toBeVisible()
  await button(page, "Structuur beheren").click()
  await button(page, "Structuur als Invoertabel").click()
  const draft = page.getByLabel("Snel toevoegen", { exact: true })
  await draft.fill("Onbewaard")
  await button(page, "Terug naar overzicht").click()
  await button(page, "Verder bewerken").click()
  await expect(draft).toHaveValue("Onbewaard")
  await button(page, "Terug naar overzicht").click()
  await button(page, "Invoer verwerpen").click()
  await expect(page.locator(".sheet-scroll")).toBeVisible()
  await expect(page.locator(".sheet-scroll")).not.toContainText("Onbewaard")
})
