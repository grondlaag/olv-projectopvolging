import { chooseJson } from "./choose-json"
import { readFile } from "node:fs/promises"
import { budgetEnabled } from "../src/config/features"
import { resolve } from "node:path"
import { expect, test } from "@playwright/test"

test.setTimeout(150_000)

if (!budgetEnabled) {
  test("Budget blijft buiten de navigatie en historische bedragen en mutaties blijven bewaard", async ({
    page,
  }) => {
    const data = JSON.parse(
      await readFile("src/tests/fixtures/json/small-valid.json", "utf8"),
    )
    const r = data.records
    const { id: projectId, audit } = r.projects[0]
    const date = "2026-01-15"
    const id = "84000000-0000-4000-8000-000000000001"
    r.budgets = [
      {
        id,
        audit,
        projectId,
        topicId: r.topics[0].id,
        type: "Raming",
        category: "Werken",
        description: "Historische kostenregel",
        date,
        status: "Goedgekeurd",
        amountCents: 12500,
        extra: "bewaren",
      },
    ]
    r.budgetMutations = [
      {
        id: "84000000-0000-4000-8000-000000000002",
        audit,
        budgetRecordId: id,
        changeType: "Foutcorrectie",
        reason: "Afronding",
        date,
        authorActorId: r.actors[0].id,
        previousAmountCents: 12000,
        newAmountCents: 12500,
        deltaCents: 500,
      },
    ]
    await page.goto("/#/dashboard")
    const chooser1 = await chooseJson(page)
    const dialog = page.getByRole("dialog", { name: "JSON-gegevensbestand" })
    await chooser1.setFiles({
      name: "historiek.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(data)),
    })
    await expect(dialog.getByText("Geen blokkerende fouten")).toBeVisible()
    await dialog.getByRole("button", { name: "Bestand openen" }).click()
    await page.goto(new URL("#/budget?project=" + projectId, page.url()).href)
    await expect(page).toHaveURL(/#\/portfolio$/)
    await expect(page.locator('a[href*="/budget"]')).toHaveCount(0)
    const root = "#/projects/" + projectId
    await page.goto(
      new URL(root + "/budget?topicId=" + r.topics[0].id, page.url()).href,
    )
    await expect(page).toHaveURL(new RegExp(root + "$"))
    await expect(
      page.getByRole("navigation", { name: "Projectdossierweergave" }),
    ).toBeVisible()
    await expect(
      page.locator('a[href*="/budget"],option[value="budget"]'),
    ).toHaveCount(0)
    await page.getByRole("link", { name: "Overzicht", exact: true }).click()
    await expect(
      page.getByRole("region", { name: "Actuele stand" }),
    ).toBeVisible()
    await expect(
      page.getByText(/Budgetfeiten|Budget en mutatiehistoriek/),
    ).toHaveCount(0)
    await page.setViewportSize({ width: 320, height: 820 })
    await page
      .getByRole("navigation", { name: "Hoofdnavigatie" })
      .getByRole("button", { name: "Meer" })
      .click()
    await expect(
      page.getByRole("link", { name: "Overleg", exact: true }),
    ).toBeVisible()
    const rail = page.getByRole("dialog", { name: "Meer" })
    await expect(rail.getByRole("link", { name: "Budget" })).toHaveCount(0)
    await expect(rail.getByRole("link", { name: "Planning" })).toBeVisible()
    await page.setViewportSize({ width: 1440, height: 840 })
    const downloading = page.waitForEvent("download")
    await page.getByRole("button", { name: "JSON opslaan" }).click()
    const saved = JSON.parse(
      await readFile(await (await downloading).path(), "utf8"),
    ).records
    expect(saved.budgets).toEqual(r.budgets)
    expect(saved.budgetMutations).toEqual(r.budgetMutations)
  })
} else {
  test("fase-7-hoofdflow beheert budget, correctiehistorie en JSON-roundtrip lokaal", async ({
    page,
  }) => {
    await page.goto("/#/dashboard")
    const chooser2 = await chooseJson(page)
    let importDialog = page.getByRole("dialog", {
      name: "JSON-gegevensbestand",
    })
    await chooser2.setFiles(
      resolve(process.cwd(), "src/tests/fixtures/json/small-valid.json"),
    )
    await expect(
      importDialog.getByText("Geen blokkerende fouten"),
    ).toBeVisible()
    await importDialog.getByRole("button", { name: "Bestand openen" }).click()

    await page
      .getByRole("navigation", { name: "Hoofdnavigatie" })
      .getByRole("link", { name: "Portfolio" })
      .click()
    await page
      .getByRole("button", {
        name: "PRJ-001 Synthetisch renovatieproject eigenschappen openen",
      })
      .click()
    await page.getByRole("link", { name: "Open volledig dossier" }).click()
    await page.getByLabel("Meer projectweergaven").selectOption("budget")
    await expect(
      page.getByRole("heading", { name: "Synthetisch renovatieproject" }),
    ).toBeVisible()

    const addBudgetItem = async (input: {
      type: string
      status: string
      description: string
      amount: string
      topic?: string
    }) => {
      await page.getByRole("button", { name: "+ Budgetitem" }).click()
      const panel = page.getByRole("dialog", { name: "Budgetitem toevoegen" })
      await panel.getByLabel("Type").selectOption(input.type)
      await panel.getByText("Meer opties", { exact: true }).click()
      await panel.getByLabel("Status").selectOption(input.status)
      await panel.getByLabel("Categorie").fill("Fase 7 E2E")
      await panel.getByLabel("Bedrag").fill(input.amount)
      await panel.getByLabel("Datum").fill("2026-08-09")
      await panel.getByLabel("Omschrijving").fill(input.description)
      if (input.topic) {
        await panel.getByLabel("Topic").selectOption({ label: input.topic })
      }
      await panel.getByRole("button", { name: "Budgetitem opslaan" }).click()
      await expect(
        page.getByText(
          "Budgetitem opgeslagen in de lokale sessie · back-up nodig",
        ),
      ).toBeVisible()
    }

    await addBudgetItem({
      type: "Goedgekeurd budget",
      status: "Goedgekeurd",
      description: "E2E goedgekeurd budget",
      amount: "1.000.000,00",
    })
    await addBudgetItem({
      type: "Raming",
      status: "Verwacht",
      description: "E2E actuele raming",
      amount: "1.100.000,00",
    })
    await addBudgetItem({
      type: "Contract",
      status: "Vastgelegd",
      description: "E2E hoofdcontract",
      amount: "800.000,00",
    })
    await addBudgetItem({
      type: "Meerwerk",
      status: "Vastgelegd",
      description: "E2E topicgekoppeld meerwerk",
      amount: "25.000,00",
      topic: "TOP-001 · Tijdelijke toegang",
    })

    await expect(page.getByText("E2E goedgekeurd budget")).toBeVisible()
    await expect(page.getByText("E2E actuele raming")).toBeVisible()
    await expect(page.getByText("E2E hoofdcontract")).toBeVisible()
    await expect(page.getByText("E2E topicgekoppeld meerwerk")).toBeVisible()
    await expect(
      page.getByText("€ 25.000,00", { exact: true }).first(),
    ).toBeVisible()
    await expect(
      page.getByText("Kerncijfers wachten op een besliste rekenregel."),
    ).toBeVisible()
    await page.screenshot({
      path: "test-results/phase7-project-budget.png",
      fullPage: true,
    })

    await page
      .getByRole("navigation", { name: "Projectdossierweergave" })
      .getByRole("link", { name: /^Journaal/ })
      .click()
    const topic = page.locator(".journal-topic").filter({
      hasText: "Tijdelijke toegang",
    })
    await topic.locator(".journal-topic__header").click()
    if (await page.getByLabel("Eigenschappen tonen").isVisible())
      await page.getByLabel("Eigenschappen tonen").click()
    const properties = page.getByRole("complementary", {
      name: "Topiceigenschappen",
    })
    await properties.getByText("Planning en budget").click()
    await expect(properties).toContainText("Budgetrecords")
    await expect(properties).toContainText("2")
    await page.getByLabel("Meer projectweergaven").selectOption("budget")
    await expect(page.getByText("E2E topicgekoppeld meerwerk")).toBeVisible()

    await page
      .getByRole("navigation", { name: "Hoofdnavigatie" })
      .getByRole("link", { name: "Budget" })
      .click()
    await expect(
      page.getByRole("heading", { name: "Budget", exact: true }),
    ).toBeVisible()
    await page
      .getByRole("region", { name: "Filters" })
      .getByText("Filters", { exact: true })
      .click()
    await page
      .getByLabel("Projectfilter")
      .selectOption({ label: "PRJ-001 · Synthetisch renovatieproject" })
    await page.getByText("H1 · Gebouw en ruimte", { exact: true }).click()
    await page.locator("summary").filter({ hasText: "Zorgcampus" }).click()
    await expect(
      page.locator("#main-content").getByRole("link", {
        name: "PRJ-001 · Synthetisch renovatieproject",
        exact: true,
      }),
    ).toBeVisible()
    await page.screenshot({
      path: "test-results/phase7-portfolio-budget.png",
      fullPage: true,
    })
    await page
      .locator("#main-content")
      .getByRole("link", {
        name: "PRJ-001 · Synthetisch renovatieproject",
        exact: true,
      })
      .click()

    const approvedRow = page
      .getByRole("row")
      .filter({ hasText: "E2E goedgekeurd budget" })
    await approvedRow.getByRole("button", { name: "Corrigeren" }).click()
    let panel = page.getByRole("dialog", { name: "Bedrag corrigeren" })
    await panel.getByLabel("Nieuw bedrag").fill("950.000,00")
    await panel
      .getByLabel("Reden")
      .fill("E2E foutcorrectie van het ingelezen bedrag.")
    await panel.getByRole("button", { name: "Correctie opslaan" }).click()
    await expect(
      page.getByText("Foutcorrectie opgeslagen met historie · back-up nodig"),
    ).toBeVisible()
    await approvedRow.getByRole("button", { name: "Corrigeren (1)" }).click()
    panel = page.getByRole("dialog", { name: "Bedrag corrigeren" })
    await expect(
      panel.getByText("E2E foutcorrectie van het ingelezen bedrag."),
    ).toBeVisible()
    await panel.getByRole("button", { name: "Sluiten" }).click()

    const downloadPromise = page.waitForEvent("download")
    await page.getByRole("button", { name: "JSON opslaan" }).click()
    const download = await downloadPromise
    const exportedPath = resolve(
      process.cwd(),
      "test-results/phase7-budget-roundtrip.json",
    )
    await download.saveAs(exportedPath)

    if (await page.getByLabel("Bestandsmenu").isVisible())
      await page.getByLabel("Bestandsmenu").click()
    const chooser3 = await chooseJson(page)
    importDialog = page.getByRole("dialog", { name: "JSON-gegevensbestand" })
    await chooser3.setFiles(exportedPath)
    await expect(importDialog.getByText("Geen blokkerende fouten")).toBeVisible(
      {
        timeout: 20_000,
      },
    )
    await importDialog.getByRole("button", { name: "Bestand openen" }).click()
    await page
      .getByRole("navigation", { name: "Hoofdnavigatie" })
      .getByRole("link", { name: "Portfolio" })
      .click()
    await page
      .getByRole("button", {
        name: "PRJ-001 Synthetisch renovatieproject eigenschappen openen",
      })
      .click()
    await page.getByRole("link", { name: "Open volledig dossier" }).click()
    await page.getByLabel("Meer projectweergaven").selectOption("budget")
    await expect(page.getByText("E2E goedgekeurd budget")).toBeVisible()
    await expect(approvedRow.getByText(/€\s?950\.000,00/)).toBeVisible()
    await expect(
      page.getByRole("row").filter({ hasText: "E2E topicgekoppeld meerwerk" }),
    ).toContainText("TOP-001 · Tijdelijke toegang")
    await expect(
      page
        .getByRole("row")
        .filter({ hasText: "E2E goedgekeurd budget" })
        .getByRole("button", { name: "Corrigeren (1)" }),
    ).toBeVisible()
  })
}
