import { chooseJson } from "./choose-json"
import { resolve } from "node:path"
import { expect, test } from "@playwright/test"

test("de productie-interface bewaart een JSON-roundtrip", async ({ page }) => {
  await page.goto("/#/dashboard")
  const chooser1 = await chooseJson(page)
  let dialog = page.getByRole("dialog", { name: "JSON-gegevensbestand" })
  await chooser1.setFiles(
    resolve(process.cwd(), "src/tests/fixtures/json/small-valid.json"),
  )
  await expect(dialog.getByText("Geen blokkerende fouten")).toBeVisible()
  await dialog.getByRole("button", { name: "Bestand openen" }).click()
  await expect(
    page.getByRole("region", { name: "Mijn open acties" }),
  ).toBeVisible()

  const downloadPromise = page.waitForEvent("download")
  await page.getByRole("button", { name: "JSON opslaan" }).click()
  const download = await downloadPromise
  const exportedPath = resolve(
    process.cwd(),
    "test-results/json-roundtrip.json",
  )
  await download.saveAs(exportedPath)

  const chooser2 = await chooseJson(page)
  dialog = page.getByRole("dialog", { name: "JSON-gegevensbestand" })
  await chooser2.setFiles(exportedPath)
  await expect(dialog.getByText("Geen blokkerende fouten")).toBeVisible()
  await dialog.getByRole("button", { name: "Bestand openen" }).click()
  await expect(page.getByRole("heading", { name: "Mijn werk" })).toBeVisible()
  await expect(
    page.getByText("Synthetisch renovatieproject").first(),
  ).toBeVisible()
})
