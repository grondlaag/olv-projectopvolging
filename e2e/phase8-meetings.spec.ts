import { chooseJson } from "./choose-json"
import { resolve } from "node:path"
import { expect, test } from "@playwright/test"

test.setTimeout(180_000)

test("fase-8-hoofdflow verwerkt overleg en bewaart een historisch verslag via JSON", async ({
  page,
}) => {
  page.setDefaultTimeout(10_000)
  await page.goto("/#/dashboard")
  const chooser1 = await chooseJson(page)
  let importDialog = page.getByRole("dialog", { name: "JSON-gegevensbestand" })
  await chooser1.setFiles(
    resolve(process.cwd(), "src/tests/fixtures/json/small-valid.json"),
  )
  await expect(importDialog.getByText("Geen blokkerende fouten")).toBeVisible()
  await importDialog
    .getByLabel("Werken als")
    .selectOption({ label: "Testcoördinator" })
  await importDialog.getByRole("button", { name: "Bestand openen" }).click()

  await page
    .getByRole("navigation", { name: "Hoofdnavigatie" })
    .getByRole("link", { name: "Overleg", exact: true })
    .click()
  await page.getByRole("button", { name: "Nieuw", exact: true }).click()
  await page.getByRole("menuitem", { name: /Nieuw overlegmoment/ }).click()
  await page.getByLabel("Nummer").fill("OV-F8-E2E")
  await page.getByLabel("Titel").fill("Fase 8 werfoverleg")
  await page.getByLabel("Datum").fill("2026-08-12")
  await page.getByLabel("Volgend overleg").fill("2026-08-26")
  await page.locator('select[name="scopeId"]').selectOption({ index: 1 })
  await page.locator('select[name="chairActorId"]').selectOption({ index: 1 })
  await page
    .locator('select[name="reporterActorId"]')
    .selectOption({ index: 1 })
  await page.getByRole("checkbox").first().check()
  await page.getByRole("button", { name: "Overleg opslaan" }).click()

  await expect(
    page.getByRole("heading", { name: "Fase 8 werfoverleg" }),
  ).toBeVisible()

  const addAgendaItem = async (input: {
    title: string
    reason: string
    sourceType: "Project" | "Topic"
  }) => {
    if (!(await page.locator(".subject-picker[open]").count()))
      await page.getByText("＋ Projectboom en agendapunten").click()
    await page.getByRole("button", { name: "Punt met extra velden" }).click()
    const panel = page.getByRole("dialog", { name: "Agendapunt toevoegen" })
    await panel.getByLabel("Brontype").selectOption(input.sourceType)
    await panel.getByLabel("Bronrecord").selectOption({ index: 1 })
    await panel.getByLabel("Titel").fill(input.title)
    await panel.getByLabel("Aanleiding").fill(input.reason)
    await panel
      .getByLabel("Notities")
      .fill(`Voorbereidingsnotitie voor ${input.title}.`)
    await panel.getByRole("button", { name: "Agendapunt opslaan" }).click()
  }

  await addAgendaItem({
    title: "Tijdelijke toegang bespreken",
    reason: "Bestaand projecttopic",
    sourceType: "Topic",
  })
  await addAgendaItem({
    title: "Bestaande actie opvolgen",
    reason: "Open projectactie",
    sourceType: "Project",
  })
  await expect(page.locator(".meeting-agenda-groups li")).toHaveCount(2)

  await page.getByRole("button", { name: /^Overleg \d/ }).click()
  await page.locator(".meeting-process-attendance summary").click()
  await page.getByRole("checkbox").first().check()
  await expect(
    page.getByRole("region", { name: "Overlegjournaal" }),
  ).toBeVisible()
  const composer = page.getByLabel("Nieuwe bijdrage aan Tijdelijke toegang")
  await composer.fill("De tijdelijke toegang is technisch gevalideerd.")
  await composer.press("Enter")
  await expect(
    page.getByText("De tijdelijke toegang is technisch gevalideerd.").first(),
  ).toBeVisible()

  await composer.fill(
    "/besluit De technische toegangsvariant is definitief goedgekeurd.",
  )
  await composer.press("Enter")
  await expect(
    page
      .getByText("De technische toegangsvariant is definitief goedgekeurd.")
      .first(),
  ).toBeVisible()
  await composer.fill("/actie Werfzone toegang afbakenen")
  await composer.press("Enter")
  await expect(
    page.getByText("Werfzone toegang afbakenen").first(),
  ).toBeVisible()
  await page
    .getByText("De technische toegangsvariant is definitief goedgekeurd.")
    .first()
    .click()
  await expect(page.getByLabel("Entry-eigenschappen")).toBeVisible()
  await page.screenshot({
    path: "test-results/phase8-meeting-processing.png",
    fullPage: true,
  })

  await page.getByRole("button", { name: "Conceptverslag opbouwen" }).click()
  await expect(
    page.getByRole("heading", { name: "Verslag versie 1" }),
  ).toBeVisible()
  await expect(
    page.getByText("De technische toegangsvariant is definitief goedgekeurd."),
  ).toBeVisible()
  await expect(page.locator(".meeting-report-stream")).toContainText(
    "Testcoördinator",
  )
  await page
    .locator(".meeting-report-stream section")
    .filter({
      hasText: "De technische toegangsvariant is definitief goedgekeurd.",
    })
    .getByRole("button", { name: "Bron bewerken" })
    .click()
  await page.getByLabel("Brontekst").fill("De toegangsvariant is bevestigd.")
  await page.getByRole("button", { name: "Bron opslaan" }).click()
  await expect(page.locator(".meeting-report-stream")).toContainText(
    "De toegangsvariant is bevestigd.",
  )
  const reportPdfPromise = page.waitForEvent("download")
  await page.getByRole("button", { name: "Verslag PDF" }).click()
  const reportPdf = await reportPdfPromise
  expect(reportPdf.suggestedFilename()).toMatch(/verslag-.+\.pdf$/)
  await page.getByRole("button", { name: "Definitief maken" }).click()
  await page.getByRole("button", { name: "Ja, definitief maken" }).click()
  await expect(page.getByText("Historisch vastgelegd")).toBeVisible()
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.screenshot({
    path: "test-results/phase8-definitive-report.png",
    fullPage: true,
  })
  await page.emulateMedia({ media: "print" })
  await expect(page.locator(".app-header")).toBeHidden()
  await expect(page.locator(".main-navigation")).toBeHidden()
  await page.screenshot({
    path: "test-results/phase8-print-preview.png",
    fullPage: true,
  })
  await page.emulateMedia({ media: "screen" })

  const downloadPromise = page.waitForEvent("download")
  await page.getByRole("button", { name: "JSON opslaan" }).click()
  const download = await downloadPromise
  const exportedPath = resolve(
    process.cwd(),
    "test-results/phase8-meeting-roundtrip.json",
  )
  await download.saveAs(exportedPath)

  if (await page.getByLabel("Bestandsmenu").isVisible())
    await page.getByLabel("Bestandsmenu").click()
  const chooser2 = await chooseJson(page)
  importDialog = page.getByRole("dialog", { name: "JSON-gegevensbestand" })
  await chooser2.setFiles(exportedPath)
  await expect(importDialog.getByText("Geen blokkerende fouten")).toBeVisible({
    timeout: 20_000,
  })
  await importDialog.getByRole("button", { name: "Bestand openen" }).click()
  await page
    .getByRole("navigation", { name: "Hoofdnavigatie" })
    .getByRole("link", { name: "Overleg" })
    .click()
  await page.getByRole("button", { name: "Fase 8 werfoverleg openen" }).click()
  await expect(page.getByRole("button", { name: /^Verslag \d/ })).toHaveClass(
    "is-active",
  )
  await expect(
    page.getByRole("heading", { name: "Verslag versie 1" }),
  ).toBeVisible()
  await expect(page.getByText("De toegangsvariant is bevestigd.")).toBeVisible()
  await expect(page.getByText("Historisch vastgelegd")).toBeVisible()
})
