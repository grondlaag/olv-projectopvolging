import { readFile } from "node:fs/promises"
import { expect, test, type Page } from "@playwright/test"
import { chooseJson } from "./choose-json"

async function open(page: Page, count = 34) {
  const data = JSON.parse(
    await readFile("src/tests/fixtures/json/small-valid.json", "utf8"),
  )
  const r = data.records
  if (count > 34)
    r.actors.push({
      ...r.actors[0],
      id: "40000000-0000-4000-8000-000000000022",
      displayName: "Tweede Collega",
    })
  r.actions = Array.from({ length: count }, (_, i) => ({
    id: "71000000-0000-4000-8000-" + String(i).padStart(12, "0"),
    objectType: i === 0 ? "Cluster" : i === 1 ? "Topic" : "Project",
    objectId:
      i === 0
        ? r.clusters[0].id
        : i === 1
          ? r.topics[0].id
          : r.projects[i % 2].id,
    code: "ACT-" + (100 + i),
    title: "Controle " + (100 + i),
    ownerActorId: r.actors[0].id,
    priority: i === 3 ? "Kritiek" : "Normaal",
    status:
      count > 34 && i >= 6 && i < 10
        ? "Wacht op beslissing"
        : i === 2
          ? "Bezig"
          : "Open",
    audit: r.topics[0].audit,
    ...(i === 1 || (count > 34 && i >= 2 && i <= 5)
      ? { deadline: "2020-01-03" }
      : {}),
  }))
  await page.goto("/#/dashboard")
  const file = await chooseJson(page)
  await file.setFiles({
    name: "mobiel.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(data)),
  })
  await page.getByLabel("Werken als").selectOption({ label: "Testcoördinator" })
  await page.getByRole("button", { name: "Bestand openen" }).click()
  await expect(page.locator(".phone-work")).toBeVisible()
  return r
}

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })
test("Mijn werk groepeert alle 34 acties en bewaart de mobiele weergave apart", async ({
  page,
}) => {
  const r = await open(page)
  const groups = page.locator(".phone-group")
  const actions = page.locator(".phone-title")
  await expect(actions).toHaveCount(34)
  await expect(groups).toHaveCount(3)
  await expect(groups.first().locator("li")).toHaveCount(17)
  await expect(groups.first()).toContainText("Controle 101")
  await expect(groups.last()).toContainText("Zonder project")
  await expect(page.getByText("Geen deadline")).toHaveCount(0)
  await page.getByLabel("Alles inklappen").tap()
  await expect(actions).toHaveCount(0)
  await groups.first().getByRole("button").tap()
  await expect(actions).toHaveCount(17)
  await page.getByRole("button", { name: "Filters", exact: true }).tap()
  const filters = page.getByRole("dialog", { name: "Filters" })
  await filters.getByRole("combobox").selectOption(r.projects[1].id)
  await filters.getByText("Alle open acties").tap()
  await expect(groups).toHaveCount(1)
  await expect(actions).toHaveCount(16)
  await page.getByRole("button", { name: "Alles 34" }).tap()
  await page.getByText("Deadline", { exact: true }).tap()
  await expect(groups.last()).toContainText("Zonder datum")
  await page.getByText("Prioriteit", { exact: true }).tap()
  await expect(groups.first()).toContainText("Kritiek")
  await page.locator(".phone-nav").getByText("Acties").tap()
  await expect(page.getByText("Per project", { exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  )
  await page.locator(".phone-nav").getByText("Mijn werk").tap()
  await expect(page.getByText("Prioriteit", { exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  )
  for (const width of [320, 375, 430, 600]) {
    await page.setViewportSize({ width, height: 780 })
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width)
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  await expect(page.getByText("8 van 34 open acties")).toBeVisible()
  await expect(page.locator(".phone-nav")).toHaveCount(0)
  await page.getByText("Alle 34 bekijken").click()
  await expect(page.getByText("Lijst", { exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  )
})

test("afvinken, herstellen, dagkeuze en selectie gebruiken dezelfde acties", async ({
  page,
}) => {
  await open(page)
  await page.getByLabel("Afronden van Controle 102").tap()
  await expect(page.locator(".phone-title")).toHaveCount(33)
  await page.getByText("Ongedaan maken").tap()
  await expect(page.getByLabel("Details van Controle 102")).toContainText(
    "Bezig",
  )
  await page.getByLabel("Dagkeuze · ACT-102").tap()
  await page.getByText("Dagkeuze 1/3").tap()
  await expect(page.locator(".phone-title")).toHaveCount(1)
  await page.getByText("Alles 34").tap()
  await page.getByLabel("Details van Controle 102").click({ delay: 620 })
  await page.getByLabel("Selecteer Controle 101").tap()
  await page.getByText("Wijzig selectie (2)").tap()
  const bulk = page.getByRole("dialog")
  await bulk.getByLabel("Status").selectOption("Wacht op beslissing")
  await bulk.getByText("Wijziging toepassen").tap()
  await expect(
    page.locator(".phone-title").filter({ hasText: "Wacht op beslissing" }),
  ).toHaveCount(2)
})

test("mobiel aanmaken vanuit een projectgroep en met de centrale plus", async ({
  page,
}) => {
  const r = await open(page)
  await page.getByLabel("Actie toevoegen aan PRJ-002").tap()
  const panel = page.locator(".action-panel")
  await expect(panel).toContainText(r.projects[1].title)
  await panel.locator("[name=title]").fill("Opmeten op locatie")
  await expect(panel.locator("[name=ownerActorId]")).toHaveValue(r.actors[0].id)
  await panel.getByText("Actie opslaan").tap()
  await expect(page.locator(".phone-group").nth(1)).toContainText(
    "Opmeten op locatie",
  )
  await page.getByLabel("Open project PRJ-002").tap()
  await page.locator(".phone-add").tap()
  const sheet = page.locator(".phone-sheet")
  await expect(sheet.locator("select").first()).toHaveValue(r.projects[1].id)
  await sheet.getByLabel("Actie kiezen", { exact: true }).tap()
  await sheet
    .getByLabel("Nieuwe bijdrage aan PRJ-002")
    .fill("Controle op de werf")
  await sheet.getByLabel("Bijdrage toevoegen").tap()
  await expect(sheet).toContainText("Bijdrage toegevoegd")
  await sheet.getByRole("button", { name: "Sluiten" }).tap()
  await page.locator(".phone-nav").getByText("Mijn werk").tap()
  await expect(page.locator(".phone-group").nth(1)).toContainText(
    "Controle op de werf",
  )
})

test("links vegen opent de details zonder de actie af te ronden", async ({
  page,
}) => {
  await open(page)
  const title = page.getByLabel("Details van Controle 101")
  const box = await title.boundingBox()
  if (!box) throw Error("Actie ontbreekt")
  const x = box.x + box.width - 10
  const y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x - 100, y, { steps: 5 })
  await page.mouse.up()
  const sheet = page.getByRole("dialog", { name: "Actie", exact: true })
  await expect(sheet.getByLabel("Status van Controle 101")).toHaveValue("Open")
  await sheet.getByLabel("Prioriteit van Controle 101").selectOption("Hoog")
  await sheet.getByText("Sluiten").tap()
  await title.tap()
  await expect(sheet.getByLabel("Prioriteit van Controle 101")).toHaveValue(
    "Hoog",
  )
})

test("Acties telt over alle 157 rijen, ook voorbij de grens van 50", async ({
  page,
}) => {
  const r = await open(page, 157)
  await page.locator(".phone-nav").getByText("Acties").tap()
  const groups = page.locator(".phone-group")
  const rows = page.locator(".phone-title")
  await expect(groups).toHaveCount(3)
  await expect(groups.locator("h2 b")).toHaveText(["79", "77", "1"])
  await expect(page.locator(".action-pages")).toHaveCount(0)
  await expect(rows).toHaveCount(0)
  await expect(page.locator(".phone-action-heading span")).toHaveText("157")
  for (const width of [320, 375, 430, 600]) {
    await page.setViewportSize({ width, height: 820 })
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width)
    expect((await groups.first().boundingBox())!.y).toBeLessThan(160)
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await groups.first().getByRole("button").tap()
  await expect(rows).toHaveCount(79)
  await page.getByLabel("Wijzig eigenaar van Controle 101").tap()
  await page
    .getByRole("dialog")
    .getByRole("combobox")
    .selectOption(r.actors[1].id)
  await expect(page.getByLabel("Wijzig eigenaar van Controle 101")).toHaveText(
    "TC",
  )
  await page.getByLabel("Afronden van Controle 102").tap()
  await expect(rows).toHaveCount(78)
  await page.getByText("Ongedaan maken").tap()
  await expect(page.getByLabel("Details van Controle 102")).toContainText(
    "Bezig",
  )
  await page.evaluate(() => window.scrollTo(0, 420))
  await expect(page.locator(".phone-toolbar")).toHaveCSS("opacity", "0")
  await expect(groups.first().locator("h2")).toBeInViewport()
  await page.evaluate(() => window.scrollTo(0, 385))
  await expect(page.locator(".phone-toolbar")).toHaveCSS("opacity", "1")
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.getByLabel("Alles inklappen").tap()
  await page.getByLabel("Alles uitklappen").tap()
  await expect(rows).toHaveCount(157)
  await page.getByText("Achterstallig 5").tap()
  await expect(rows).toHaveCount(5)
  await page.getByText("Beslissing 4").tap()
  await expect(rows).toHaveCount(4)
  await page.getByText("Open 157").tap()
  await page.getByRole("button", { name: "Eigenaar", exact: true }).tap()
  await expect(groups).toHaveCount(2)
  await expect(page.locator(".phone-owner")).toHaveCount(0)
  await page.getByRole("button", { name: "Per project", exact: true }).tap()
  await page.getByRole("button", { name: "Zoek actie of project" }).tap()
  await page.getByPlaceholder("Zoek actie of project…").fill("Controle 255")
  await expect(rows).toHaveCount(1)
  await expect(rows).toContainText("Controle 255")
  await page.getByLabel("Zoeken sluiten").tap()
  await expect(rows).toHaveCount(0)
  await page.getByRole("button", { name: "Filters", exact: true }).tap()
  await page.getByRole("dialog").getByText("Lijst", { exact: true }).tap()
  await expect(rows).toHaveCount(157)
  await expect(page.locator(".phone-group-head")).toHaveCount(0)
})
