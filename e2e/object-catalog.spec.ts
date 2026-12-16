import { expect, test } from "@playwright/test"
import { chooseJson } from "./choose-json"

test("kernvelden, relaties en groepswaarden op desktop en mobiel", async ({
  page,
}) => {
  await page.goto("/#/dashboard")
  const chooser = await chooseJson(page)
  await chooser.setFiles("src/tests/fixtures/json/small-valid.json")
  await page.getByRole("button", { name: "Bestand openen" }).click()
  await page
    .getByRole("link", { name: "Instellingen", exact: true })
    .first()
    .click()
  await page.getByRole("tab", { name: "Velden" }).click()
  const catalog = page.getByRole("region", { name: "Objecten en velden" })
  const core = catalog.getByRole("table", { name: "Kernvelden voor Projecten" })
  await catalog
    .locator("summary")
    .filter({ hasText: "Kernvelden voor Projecten" })
    .click()
  await expect(core.getByRole("rowheader")).toHaveText([
    "Projectnaam",
    "Projectcode",
    "Groep",
    "Status",
  ])
  await expect(
    catalog
      .getByRole("group", { name: "Projectvelden" })
      .getByRole("group", { name: "Site", exact: true }),
  ).toBeVisible()
  await catalog.getByRole("button", { name: "Groepen", exact: true }).click()
  await expect(
    catalog.getByRole("button", { name: "+ Eigen veld" }),
  ).toHaveCount(0)
  await catalog.getByLabel("Veldnaam").fill("Regio")
  await catalog
    .getByRole("button", { name: "Veld opslaan", exact: true })
    .click()
  const values = catalog.getByRole("table", { name: "Eigen waarden" })
  await expect(catalog.getByLabel("Record", { exact: true })).toHaveCount(0)
  const region = values.getByLabel(/^Regio · /)
  await region.first().fill("West")
  await region.first().press("Enter")
  await expect(region.nth(1)).toBeFocused()
  await expect(region.nth(1)).toHaveValue("")
  await expect(region.first()).toHaveValue("West")
  await page.setViewportSize({ width: 320, height: 680 })
  const picker = catalog.getByRole("combobox", { name: "Object", exact: true })
  await picker.selectOption({ label: "Vragen" })
  await expect(
    catalog.getByRole("table", { name: "Kernvelden voor Vragen" }),
  ).toBeVisible()
  await expect(
    catalog.getByRole("button", { name: "+ Eigen veld" }),
  ).toHaveCount(0)
  await picker.selectOption({ label: "Projecten" })
  await expect(core).toBeVisible()
  expect(
    await catalog.evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(1)
})

test("eigen velden in rijen, Excel-plakken, annuleren en herstellen", async ({
  page,
}) => {
  await page.goto("/#/dashboard")
  const chooser = await chooseJson(page)
  await chooser.setFiles("src/tests/fixtures/json/small-valid.json")
  await page.getByRole("button", { name: "Bestand openen" }).click()
  await page
    .getByRole("link", { name: "Instellingen", exact: true })
    .first()
    .click()
  await page.getByRole("tab", { name: "Velden" }).click()
  const catalog = page.getByRole("region", { name: "Objecten en velden" })
  const blank = catalog.getByLabel("Veldnaam", { exact: true })
  await expect(catalog.locator(".catalog-custom select")).toHaveCount(0)
  await blank.fill("Referentie")
  await blank.press("Enter")
  await expect(blank).toBeFocused()
  await expect(blank).toHaveValue("")
  const fresh = catalog.getByRole("group", { name: "Nieuw veld", exact: true })
  await fresh.getByRole("button", { name: "Getal" }).click()
  await blank.fill("Oppervlakte")
  await blank.press("Enter")
  const paste = async (
    target: import("@playwright/test").Locator,
    text: string,
  ) => {
    await target.focus()
    await target.evaluate((el, text) => {
      const data = new DataTransfer()
      data.setData("text/plain", text)
      el.dispatchEvent(
        new ClipboardEvent("paste", {
          clipboardData: data,
          bubbles: true,
          cancelable: true,
        }),
      )
    }, text)
  }
  await paste(blank, "Regio\tKeuzelijst\tOost;West\nReferentie")
  await expect(fresh.getByRole("alert")).toContainText("Rij 2")
  await expect(catalog.getByLabel("Veldnaam · Regio")).toHaveCount(0)
  await paste(blank, "Regio\tKeuzelijst\tOost;West\nGekeurd\tJa/nee")
  const values = catalog.getByRole("table", { name: "Eigen waarden" })
  const first = values.getByLabel(/^Referentie · /).first()
  await paste(first, "001\t20,5\tOost\tJa\r\n002\t0\tWest\tNee\r\n")
  await expect(first).toHaveValue("001")
  await expect(values.getByLabel(/^Oppervlakte · /).first()).toHaveValue("20.5")
  await expect(values.getByLabel(/^Gekeurd · /).nth(1)).toHaveValue("Nee")
  await paste(first, "003\t12\n004\tfout")
  await expect(catalog.getByRole("alert")).toContainText("Oppervlakte")
  await expect(first).toHaveValue("001")
  await first.fill("003")
  await first.press("Escape")
  await expect(first).toHaveValue("001")
  await first.fill("004")
  await first.press("Tab")
  await expect(values.getByLabel(/^Oppervlakte · /).first()).toBeFocused()
  const rename = catalog.getByLabel("Veldnaam · Referentie")
  await rename.fill("Kenmerk")
  await rename.press("Enter")
  await catalog.getByLabel("Details · Kenmerk").click()
  await catalog.getByRole("button", { name: "Archiveren", exact: true }).click()
  await expect(values.getByLabel(/^Kenmerk · /)).toHaveCount(0)
  await catalog.getByText(/Gearchiveerde velden/).click()
  await catalog
    .getByRole("button", { name: "Verwijderen", exact: true })
    .click()
  const dialog = page.getByRole("dialog", { name: /Kenmerk/ })
  await expect(dialog).toContainText("2 ingevulde waarden")
  await dialog.getByRole("button", { name: "Annuleren" }).click()
  await catalog.getByRole("button", { name: "Herstellen", exact: true }).click()
  await expect(values.getByLabel(/^Kenmerk · /).first()).toHaveValue("004")
  await page.setViewportSize({ width: 320, height: 680 })
  await catalog.getByLabel("Details · Kenmerk").click()
  await catalog
    .getByRole("button", { name: "Verwijderen", exact: true })
    .click()
  await expect(dialog).toContainText("Alle ingevulde waarden")
  await dialog.getByRole("button", { name: "Definitief verwijderen" }).click()
  await expect(catalog.getByLabel("Veldnaam · Kenmerk")).toHaveCount(0)
  await expect(values.getByLabel(/^Kenmerk · /)).toHaveCount(0)
  await expect(values.getByLabel(/^Oppervlakte · /).first()).toHaveValue("20.5")
  await expect(blank).toBeVisible()
  expect(
    await catalog.evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(1)
})
