import { chooseJson } from "./choose-json"
import { readFile } from "node:fs/promises"
import { budgetEnabled } from "../src/config/features"
import { expect, test, type Page } from "@playwright/test"

async function openPortfolio(page: Page) {
  await page.goto("/#/portfolio")
  const chooser1 = await chooseJson(page)
  await chooser1.setFiles("src/tests/fixtures/json/small-valid.json")
  await page.getByRole("button", { name: "Bestand openen" }).click()
  await page.getByRole("link", { name: "Portfolio", exact: true }).click()
}

test("een directe route zonder gegevens toont het startscherm", async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      "olv-projectopvolging.workspace-preferences.v1",
      JSON.stringify({
        links: [
          {
            route: "/projects/50000000-0000-4000-8000-000000000001",
            label: "Vorig project",
            kind: "Project",
            favorite: true,
            visitedAt: "2026-12-14T10:00:00Z",
          },
        ],
      }),
    )
  })
  await page.goto("/#/portfolio")
  await expect(page.getByRole("button", { name: "Herstellen" })).toBeVisible()
  await expect(
    page.getByRole("navigation", { name: "Hoofdnavigatie" }),
  ).toHaveCount(0)
  await expect(
    page.getByRole("button", { name: "Sessie herstellen" }),
  ).toHaveCount(0)
  await page.getByRole("button", { name: "Nieuw", exact: true }).click()
  await page
    .getByRole("button", { name: "Leeg starten in Instellingen" })
    .click()
  await expect(
    page.getByRole("heading", { name: "Instellingen", exact: true }),
  ).toBeVisible()
  await expect(page.getByText("Snel bereikbaar")).toHaveCount(0)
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
  await page.getByRole("button", { name: "Herstellen", exact: true }).click()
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
      page.getByRole("button", {
        name: width <= 600 ? "Meer" : "Navigatie uitklappen",
        exact: true,
      }),
    ).toBeVisible()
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
test("eerste project opent meteen in het journaal en kan worden hersteld", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/#/projects/oud")
  await expect(page.locator("body")).toHaveText(/Nieuw\s*Herstellen\s*Openen/)
  await expect(page.getByRole("button", { name: "Herstellen" })).toBeDisabled()
  await page.getByText("Nieuw", { exact: true }).click()
  await page.getByLabel("Je naam").fill("Testpersoon")
  await page.getByLabel("Projectnaam").fill("A51 Deuren")
  await page.getByLabel("Projectnaam").press("Enter")
  await expect(page).toHaveURL(/#\/projects\/[a-f0-9-]+$/)
  await expect(
    page.getByText("A51 Deuren", { exact: true }).first(),
  ).toBeVisible()
  await page.waitForTimeout(600)
  await page.reload()
  await expect(page.getByText("A51 Deuren")).toHaveCount(0)
  await page.getByText("Herstellen", { exact: true }).click()
  await expect(page.getByText("Verder als Testpersoon")).toBeVisible()
  await page.getByRole("button", { name: "Sessie herstellen" }).click()
  await expect(
    page.getByText("A51 Deuren", { exact: true }).first(),
  ).toBeVisible()
})
test("losse notitie vanaf de basis-URL blijft in het algemene journaal", async ({
  page,
}) => {
  await page.goto("/")
  await page.getByText("Nieuw", { exact: true }).click()
  await page.getByText("Eerst een losse notitie").click()
  await expect(
    page.getByRole("textbox", { name: /Nieuwe bijdrage/ }),
  ).toBeFocused()
  await page.keyboard.type("Eerste melding")
  await expect(
    page.getByRole("textbox", { name: /Nieuwe bijdrage/ }),
  ).toHaveValue("Eerste melding")
  await expect(page).toHaveURL(/#\/projects\/[a-f0-9-]+$/)
})

test("Snel bereikbaar scheidt gegevenssets met identieke project-ID’s", async ({
  page,
}) => {
  const source = JSON.parse(
    await readFile("src/tests/fixtures/json/small-valid.json", "utf8"),
  )
  const other = structuredClone(source)
  other.dataSetId = "10000000-0000-4000-8000-000000000022"
  other.records.config[0].dataSetId = other.dataSetId
  async function open(data: unknown) {
    const chooser2 = await chooseJson(page)
    await chooser2.setFiles({
      name: "test.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(data)),
    })
    await page.getByRole("button", { name: "Bestand openen" }).click()
    await expect(
      page.getByRole("navigation", { name: "Hoofdnavigatie" }),
    ).toBeVisible()
  }
  await page.goto("/")
  await open(source)
  await page.goto(
    new URL("#/projects/" + source.records.projects[0].id, page.url()).href,
  )
  await expect(page.getByText("Snel bereikbaar")).toHaveCount(1)
  await page.reload()
  await open(other)
  await expect(page.getByText("Snel bereikbaar")).toHaveCount(0)
  await page.reload()
  await open(source)
  await expect(page.getByText("Snel bereikbaar")).toHaveCount(1)
})

test("bestandskeuze beschermt de vorige sessie en laat annuleren toe", async ({
  page,
}) => {
  await page.goto("/")
  const cancelled = await chooseJson(page)
  await cancelled.element().dispatchEvent("cancel")
  await expect(page.getByRole("dialog")).toHaveCount(0)
  await page.getByText("Nieuw", { exact: true }).click()
  await expect(page.getByRole("combobox")).toHaveCount(0)
  await page.getByLabel("Projectnaam").fill("Eigen dossier")
  await page.getByRole("button", { name: "Project aanmaken" }).click()
  await expect(
    page.getByText("Eigen dossier", { exact: true }).first(),
  ).toBeVisible()
  await expect(page.getByText("Snel bereikbaar")).toHaveCount(1)
  await page.reload()
  await expect(page.getByRole("button", { name: "Herstellen" })).toBeEnabled()
  const chooser = await chooseJson(page)
  await chooser.setFiles("src/tests/fixtures/json/small-valid.json")
  const dialog = page.getByRole("dialog", { name: "JSON-gegevensbestand" })
  await expect(dialog.getByText("Geen blokkerende fouten")).toBeVisible()
  await expect(
    dialog.getByText(/Je kunt de vorige lokale sessie/),
  ).toBeVisible()
  await expect(dialog.getByText(/Er zijn nog wijzigingen/)).toBeVisible()
  await expect(
    dialog.getByText(/Nieuwe gegevensset|Herstelpunt vóór import/),
  ).toHaveCount(0)
  const dl = page.waitForEvent("download")
  await dialog.getByRole("button", { name: "Vorige sessie downloaden" }).click()
  const file = JSON.parse(await readFile(await (await dl).path(), "utf8"))
  expect(file.records.projects[0].title).toBe("Eigen dossier")
  expect(file.records.chapters.map((c: { code: string }) => c.code)).toEqual([
    "H-000",
  ])
  await dialog.getByRole("button", { name: "Annuleren", exact: true }).click()
  await page.getByText("Herstellen", { exact: true }).click()
  await page.getByRole("button", { name: "Sessie herstellen" }).click()
  await expect(
    page.getByText("Eigen dossier", { exact: true }).first(),
  ).toBeVisible()
})
