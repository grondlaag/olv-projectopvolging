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
  await page.getByRole("tab", { name: "Objecten en velden" }).click()
  const catalog = page.getByRole("region", { name: "Objecten en velden" })
  const core = catalog.getByRole("table", { name: "Kernvelden voor Projecten" })
  await expect(core.getByRole("rowheader")).toHaveText([
    "Projectnaam",
    "Projectcode",
    "Groep",
    "Status",
  ])
  await expect(catalog.getByText("Site", { exact: true })).toBeHidden()
  await catalog.getByText(/Aanvullende velden/).click()
  await expect(catalog.getByText("Site", { exact: true })).toBeVisible()
  await catalog
    .getByRole("button", { name: "Bekijk kernvelden van Groepen" })
    .click()
  await catalog.getByRole("button", { name: "+ Eigen veld" }).click()
  await catalog.getByLabel("Veldnaam").fill("Regio")
  await catalog
    .getByRole("button", { name: "Veld opslaan", exact: true })
    .click()
  await catalog.getByText("Eigen waarden per record beheren").click()
  const record = catalog.getByLabel("Record", { exact: true })
  await record.selectOption({ index: 1 })
  await catalog.getByLabel("Regio").fill("West")
  await catalog.getByRole("button", { name: "Eigen velden opslaan" }).click()
  await record.selectOption({ index: 2 })
  await expect(catalog.getByLabel("Regio")).toHaveValue("")
  await record.selectOption({ index: 1 })
  await expect(catalog.getByLabel("Regio")).toHaveValue("West")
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
