import { test, expect, type Page } from "@playwright/test"
import { chooseJson } from "./choose-json"

async function open(page: Page) {
  await page.goto("/#/dashboard")
  const file = await chooseJson(page)
  await file.setFiles("src/tests/fixtures/json/small-valid.json")
  await page.getByRole("button", { name: "Bestand openen" }).click()
  await page
    .getByRole("link", { name: "Instellingen", exact: true })
    .first()
    .click()
}

async function addGroup(page: Page, name: string, field: string) {
  await page.getByRole("button", { name: "+ Veldgroep", exact: true }).click()
  const title = page.getByLabel("Naam veldgroep")
  await title.fill(name)
  await title.press("Enter")
  const value = page.getByLabel("Veldnaam · " + name, { exact: true })
  await value.fill(field)
  await value.press("Enter")
  await expect(
    page.getByLabel("Veldnaam · " + field, { exact: true }),
  ).toBeVisible()
}

test("actortypes en veldgroepen volgen de fiche en de groepsvolgorde", async ({
  page,
}) => {
  await open(page)
  const tab = (name: string) => page.getByRole("tab", { name, exact: true })
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true })
  await tab("Algemeen").click()
  await tab("Actorvelden").click()
  await button("Keuzes voor Type").click()
  await page.getByLabel("Actortype 1", { exact: true }).fill("Collega")
  await page.getByLabel("Nieuw actortype").fill("Adviseur")
  await button("Keuzes opslaan").click()
  await addGroup(page, "Contact", "Telefoon")
  await addGroup(page, "Adres", "Straat")
  await button("Veldgroep Adres omhoog").click()
  await expect(page.locator(".pf-group-title strong")).toHaveText([
    /Adres/,
    /Contact/,
    /Zonder groep/,
  ])
  await tab("Actoren en teams").click()
  const type = page.getByLabel("Type · Testcoördinator", { exact: true })
  await expect(type.locator("option:checked")).toHaveText("Collega")
  await type.selectOption({ label: "Adviseur" })
  await expect(type.locator("option:checked")).toHaveText("Adviseur")
  await page.getByLabel("Naam · Testcoördinator", { exact: true }).click()
  const panel = page.getByRole("dialog", { name: "Testcoördinator" })
  const summaries = panel
    .locator("summary")
    .filter({ hasText: /Contact|Adres/ })
  await expect(summaries).toHaveText([/Adres/, /Contact/])
  await panel.getByLabel("Straat", { exact: true }).fill("Testlaan")
  await panel.getByRole("button", { name: "Eigen velden opslaan" }).click()
  await expect(panel.getByText(/Eigen velden opgeslagen/)).toBeVisible()
  await page.keyboard.press("Escape")
  await tab("Actorvelden").click()
  await button("Details · Straat").click()
  await page.getByLabel("Veldgroep · Straat").selectOption({ label: "Contact" })
  await expect(page.locator(".pf-group-title strong")).toHaveText([
    /Adres\s*0/,
    /Contact\s*2/,
    /Zonder groep/,
  ])
  page.once("dialog", (dialog) => dialog.accept())
  await button("Hef Contact op").click()
  await expect(page.locator(".pf-group-title strong")).toHaveText([
    /Adres/,
    /Zonder groep\s*2/,
  ])
  await expect(page.getByLabel(/^Straat · Testcoördinator/)).toHaveValue(
    "Testlaan",
  )
})

test("actievelden hebben dezelfde tabel en passen op een klein scherm", async ({
  page,
}) => {
  await open(page)
  await page.getByRole("tab", { name: "Acties", exact: true }).click()
  const catalog = page.locator(".object-catalog")
  await expect(
    catalog.getByRole("table", { name: "Systeemvelden voor Acties" }),
  ).toBeVisible()
  await expect(
    catalog.getByRole("group", { name: "Deadline", exact: true }),
  ).toBeVisible()
  await addGroup(page, "Opvolging", "Referentienummer")
  await page.setViewportSize({ width: 320, height: 680 })
  await expect(catalog.getByLabel("Details · Referentienummer")).toBeVisible()
  expect(
    await catalog.evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(1)
})
test("projectgroepen sturen het eigenschappenpaneel en bestaande keuzes kunnen hernoemd worden", async ({
  page,
}) => {
  await open(page)
  await page.getByRole("tab", { name: "Velden", exact: true }).click()
  await page.getByLabel("Keuzes voor Site").click()
  await page.getByLabel("Keuzes Site").fill("Testsite")
  await page.getByRole("button", { name: "Keuzes opslaan" }).click()
  await page.getByLabel("Keuzes voor Site").click()
  await page
    .getByRole("button", { name: /Hernoemen in bestaande projecten/ })
    .click()
  await page.getByLabel("Nieuwe naam").fill("Nieuwe site")
  await page.getByRole("button", { name: "Keuze hernoemen" }).click()
  await addGroup(page, "Identificatie", "Externe code")
  await page
    .getByRole("link", { name: "Portfolio", exact: true })
    .first()
    .click()
  await page.locator(".code-link").first().click()
  const panel = page.locator(".project-inspector")
  await expect(panel.locator("[name=site]")).toHaveValue("Nieuwe site")
  await expect(panel.getByLabel("Externe code", { exact: true })).toBeVisible()
  await panel.locator("summary").filter({ hasText: "Identificatie" }).click()
  await expect(panel.getByLabel("Externe code", { exact: true })).toBeHidden()
})
