import { chooseJson } from "./choose-json"
import { resolve } from "node:path"
import { expect, test } from "@playwright/test"

test("nieuwe JSON-set ondersteunt instellingen en inline groepen en subgroepen", async ({
  page,
}) => {
  await page.goto("/#/dashboard")
  await page.getByRole("button", { name: "Nieuw", exact: true }).click()
  let dialog = page.getByRole("dialog", { name: "Nieuw gegevensbestand" })
  await expect(dialog.getByLabel("Projectnaam")).toBeVisible()
  await dialog
    .getByRole("button", { name: "Leeg starten in Instellingen" })
    .click()

  await expect(
    page.getByRole("heading", { name: "Instellingen", exact: true }),
  ).toBeVisible()
  await page
    .getByRole("link", { name: "Structuur beheren", exact: true })
    .click()
  await expect(page.locator(".org-node")).toHaveCount(0)
  await expect(page.getByText("＋ Groep toevoegen")).toBeVisible()
  await page.screenshot({
    path: "test-results/json-settings-page.png",
    fullPage: true,
  })

  await page.getByRole("link", { name: "Portfolio" }).click()
  await page.getByRole("button", { name: "Eerste project aanmaken" }).click()
  await page.getByRole("button", { name: "Meer gegevens" }).click()
  await page.getByLabel("Projectcode").fill("PRJ-JSON-01")
  await page.getByLabel("Titel").fill("JSON beheerproef")
  await page
    .getByLabel("Omschrijving")
    .fill("Project met inline structuurbeheer.")
  await page.getByLabel("Fase").fill("Initiatie")

  await page.getByRole("button", { name: "+ Nieuwe groep" }).click()
  dialog = page.getByRole("dialog", { name: "Nieuwe groep" })
  await dialog.getByLabel("Groepscode").fill("H9")
  await dialog.getByLabel("Groepsnaam").fill("Digitale werkplek")
  await dialog.getByRole("button", { name: "Groep opslaan" }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByLabel("Groep")).not.toHaveValue("")

  await page.getByRole("button", { name: "+ Nieuwe subgroep" }).click()
  dialog = page.getByRole("dialog", { name: "Nieuwe groep" })
  await dialog.getByLabel("Groepscode").fill("CL-DIG")
  await dialog.getByLabel("Groepsnaam").fill("Digitale werkplek")
  await dialog.getByRole("button", { name: "Groep opslaan" }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByLabel("Groep")).not.toHaveValue("")
  await page.screenshot({
    path: "test-results/json-project-form.png",
    fullPage: true,
  })

  await page.getByRole("button", { name: "Project opslaan" }).click()
  await expect(
    page.getByRole("heading", { name: "JSON beheerproef" }),
  ).toBeVisible()

  const downloadPromise = page.waitForEvent("download")
  await page.getByRole("button", { name: "JSON opslaan" }).click()
  const exportedPath = resolve(
    process.cwd(),
    "test-results/json-settings-project-roundtrip.json",
  )
  await (await downloadPromise).saveAs(exportedPath)

  await page.getByLabel("Bestandsmenu").click()
  const chooser1 = await chooseJson(page)
  dialog = page.getByRole("dialog", { name: "JSON-gegevensbestand" })
  await chooser1.setFiles(exportedPath)
  await expect(dialog.getByText("Geen blokkerende fouten")).toBeVisible()
  await dialog.getByRole("button", { name: "Bestand openen" }).click()
  await expect(page).toHaveURL(/#\/dashboard$/u)
  await page
    .getByRole("navigation", { name: "Hoofdnavigatie" })
    .getByRole("link", { name: "Portfolio" })
    .click()
  await expect(
    page.getByRole("button", {
      name: "PRJ-JSON-01 JSON beheerproef eigenschappen openen",
    }),
  ).toBeVisible()
})
