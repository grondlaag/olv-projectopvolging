import { resolve } from "node:path"
import { expect, test } from "@playwright/test"

test("fase-2-hoofdflow werkt volledig lokaal en herstelt de projectroute", async ({
  page,
}) => {
  await page.goto("/#/dashboard")
  await page.getByRole("button", { name: "JSON openen", exact: true }).click()
  const dialog = page.getByRole("dialog", { name: "JSON-gegevensbestand" })
  await dialog
    .locator('input[type="file"]')
    .setInputFiles(
      resolve(process.cwd(), "src/tests/fixtures/json/small-valid.json"),
    )

  await expect(dialog.getByText("Gegevenscontrole")).toBeVisible()
  await expect(dialog.getByText("Blocking: 0")).toBeVisible()
  await dialog.getByRole("button", { name: "Bestand openen" }).click()

  await expect(page.getByRole("heading", { name: "Mijn werk" })).toBeVisible()
  await expect(
    page.getByRole("region", { name: "Mijn open acties" }),
  ).toBeVisible()
  await page.screenshot({
    path: "test-results/phase2-dashboard.png",
    fullPage: true,
  })
  await page.getByRole("link", { name: "Portfolio" }).click()

  await page.screenshot({
    path: "test-results/phase2-portfolio.png",
    fullPage: true,
  })

  await expect(
    page.getByRole("button", {
      name: "PRJ-001 Synthetisch renovatieproject eigenschappen openen",
    }),
  ).toBeVisible()
  await page
    .getByRole("button", {
      name: "PRJ-001 Synthetisch renovatieproject eigenschappen openen",
    })
    .click()
  await page.getByRole("link", { name: "Open volledig dossier" }).click()

  await expect(page).toHaveURL(
    /#\/projects\/50000000-0000-4000-8000-000000000001$/,
  )
  await expect(
    page.getByRole("heading", { name: "Synthetisch renovatieproject" }),
  ).toBeVisible()

  await page.waitForTimeout(500)
  await page.reload()
  await page.getByRole("button", { name: "Herstellen", exact: true }).click()
  await page.getByRole("button", { name: "Sessie herstellen" }).click()

  await expect(page).toHaveURL(
    /#\/projects\/50000000-0000-4000-8000-000000000001$/,
  )
  await expect(
    page.getByRole("heading", { name: "Synthetisch renovatieproject" }),
  ).toBeVisible()
})
