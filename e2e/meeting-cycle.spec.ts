import { test, expect, type Page } from "@playwright/test"
import { readFile } from "node:fs/promises"
import { randomUUID } from "node:crypto"
import { chooseJson } from "./choose-json"

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true })
async function open(page: Page, secondAction = false) {
  const file = JSON.parse(
    await readFile("src/tests/fixtures/json/small-valid.json", "utf8"),
  )
  const r = file.records
  const base = r.topics[0]
  const audit = base.audit
  const meetingId = randomUUID()
  const actorId = randomUUID()
  r.actors.push({
    ...r.actors[0],
    id: actorId,
    displayName: "Nog toe te wijzen",
  })
  for (let i = 2; i <= 16; i++)
    r.topics.push({
      ...base,
      id: randomUUID(),
      title: "Plan " + i,
      code: "T-" + i,
      order: i,
    })
  r.meetings.push({
    id: meetingId,
    title: "Afstemming 16/12/2026",
    date: "2026-12-16",
    type: "Werfoverleg",
    number: "261216",
    scopeType: "Portfolio",
    reporterActorId: r.actors[0].id,
    status: "Concept",
    audit,
  })
  r.agendaItems.push({
    id: randomUUID(),
    meetingId,
    title: "Toegang bespreken",
    order: 1,
    objectType: "Topic",
    objectId: base.id,
    discussionStatus: "Doorgeschoven",
    audit,
  })
  r.actions.push({
    id: randomUUID(),
    code: "AC-01",
    title: "Terrein opmeten",
    objectType: "Topic",
    objectId: base.id,
    ownerActorId: actorId,
    priority: "Hoog",
    status: "Open",
    audit,
  })
  if (secondAction)
    r.actions.push({
      ...r.actions.at(-1),
      id: randomUUID(),
      title: "Plan bijwerken",
      code: "AC-02",
    })
  await page.goto("/#/dashboard")
  await (
    await chooseJson(page)
  ).setFiles({
    name: "overleg.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(file)),
  })
  await page.getByLabel("Werken als").selectOption({ label: "Testcoördinator" })
  await button(page, "Bestand openen").click()
  await page.getByRole("link", { name: "Portfolio", exact: true }).waitFor()
  await page.getByRole("link", { name: "Overleg", exact: true }).click()
  await button(page, "Afstemming 16/12/2026 openen").click()
  await expect(page.locator(".meeting-agenda-groups li")).toHaveCount(1)
  return { meetingId, projectId: base.projectId, topicTitle: base.title }
}

test("projectboom, zoeken, Focus en gerichte controle op deelnemers en eigenaars", async ({
  page,
}) => {
  await open(page)
  await expect(page.locator(".meeting-suggestions")).toHaveCount(0)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.locator(".mc-bottom").click()
  const tree = page
    .locator(".source-branch")
    .filter({ hasText: "Synthetisch renovatieproject" })
    .first()
  await tree.locator("summary").click()
  await tree.getByRole("button", { name: /T-16 · Plan 16/ }).click()
  await expect(page.locator(".meeting-agenda-groups li")).toHaveCount(2)
  await expect(page.locator(".agenda-follow-up li")).toHaveCount(1)
  await page.locator(".phone-sheet-heading button").click()
  const checks = page.locator(".meeting-checks")
  await expect(checks).toContainText(
    "Geen deelnemers · 1 actie zonder eigenaar",
  )
  await checks.locator("summary").click()
  await checks
    .getByLabel("Eigenaar van Terrein opmeten")
    .selectOption({ label: "Testcoördinator" })
  await expect(checks).not.toContainText("zonder eigenaar")
  await expect(page.locator(".agenda-follow-up h3")).toHaveText(
    "Testcoördinator",
  )
  await checks.getByRole("link", { name: "Deelnemers toevoegen" }).click()
  await page.getByRole("checkbox", { name: /Testcoördinator/ }).check()
  await button(page, "Wijzigingen opslaan").click()
  await expect(checks).toHaveCount(0)
  await page.getByRole("button", { name: /^Overleg \d/ }).click()
  await expect(page.locator(".meeting-journal-point:visible")).toHaveCount(1)
  await button(page, "Volgend agendapunt").click()
  await expect(page.locator(".meeting-journal-point:visible")).toContainText(
    "Plan 16",
  )
  await button(page, "Agenda tijdens overleg").click()
  const index = page.getByRole("dialog", { name: "Agenda", exact: true })
  await expect(index.locator(".phone-option")).toHaveCount(2)
  await index.locator(".phone-option").first().click()
  await page.getByRole("button", { name: /^Verslag \d/ }).click()
  await expect(checks).toContainText("Geen aanwezigen aangeduid")
  await checks.locator("summary").click()
  await button(page, "Aanwezigheid invullen").click()
  const excused = page
    .locator(".meeting-process-attendance button")
    .filter({ hasText: "Verontschuldigd" })
  await excused.click()
  await expect(excused).toHaveAttribute("aria-pressed", "true")
  await page.locator(".meeting-process-attendance input").check()
  await expect(excused).toHaveAttribute("aria-pressed", "false")
  await expect(
    page.locator(".meeting-process-attendance summary"),
  ).toContainText("1/1")
})

test("een eenmalig vervolg vraagt een latere datum en neemt het doorgeschoven punt één keer mee", async ({
  page,
}) => {
  await open(page)
  await button(page, "Overlegacties").click()
  await button(page, "Vervolgoverleg maken").click()
  const date = page.locator("input[name=date]")
  const number = page.locator("input[name=number]")
  await expect(date).toHaveValue("")
  await expect(date).toHaveAttribute("min", "2026-12-17")
  await date.fill("2026-12-16")
  await button(page, "Overleg opslaan").click()
  await expect(page.locator(".meeting-form")).toContainText(
    "na het vorige overleg",
  )
  await date.fill("2027-01-06")
  await expect(number).toHaveValue("270106")
  await expect(page.getByLabel("Titel")).toHaveValue("Afstemming 06/01/2027")
  await number.fill("BO-023")
  await date.fill("2027-01-07")
  await expect(number).toHaveValue("BO-023")
  await button(page, "Overleg opslaan").click()
  await expect(page.locator(".meeting-line")).toContainText(
    "Afstemming 07/01/2027",
  )
  await expect(page.locator(".meeting-agenda-groups li")).toHaveCount(1)
  await expect(page.locator(".meeting-agenda-groups")).toContainText(
    "Toegang bespreken",
  )
})

test("afronden en definitief maken houden het vervolg en het verslag apart", async ({
  page,
}) => {
  await open(page)
  await page.getByRole("button", { name: /^Verslag \d/ }).click()
  await page.getByText("Overleg afronden", { exact: true }).click()
  const date = page.getByLabel("Vervolg plannen")
  await expect(date).toHaveValue("")
  await date.fill("2026-12-15")
  await button(page, "Vergadering afronden").click()
  await expect(date).toBeVisible()
  await date.fill("2027-01-06")
  await expect(page.getByText(/Nummer 270106/)).toBeVisible()
  await button(page, "Vergadering afronden").click()
  await expect(page.getByRole("link", { name: /Vervolg ·/ })).toBeVisible()
  await button(page, "Definitief maken").click()
  await button(page, "Ja, definitief maken").click()
  await expect(page.getByText("Historisch vastgelegd")).toBeVisible()
  await expect(page.locator(".meeting-checks")).toHaveCount(0)
  await button(page, "Vervolg").click()
  await expect(page.locator(".meeting-line")).toContainText("270106")
  await expect(page.locator(".meeting-agenda-groups li")).toHaveCount(1)
})

test("overlegactie zonder deadline via Mijn werk afronden en opnieuw openen", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-12-16T10:00:00Z"))
  const { meetingId, projectId, topicTitle } = await open(page)
  const go = async (path: string) => {
    await page.goto(new URL("#/" + path, page.url()).href)
  }
  await page.getByRole("button", { name: /^Overleg \d/ }).click()
  const composer = page.getByLabel("Nieuwe bijdrage aan " + topicTitle)
  const title = "Controleer de doorgang"
  await composer.fill("/actie " + title)
  await composer.press("Enter")
  const follow = page.locator(".meeting-open-actions")
  const row = follow.locator("li").filter({ hasText: title })
  await expect(row).toHaveCount(1)
  await row
    .getByLabel("Eigenaar van " + title)
    .selectOption({ label: "Nog toe te wijzen" })
  await expect(
    follow.locator("section").filter({ hasText: "Nog toe te wijzen" }),
  ).toContainText(title)
  await row.getByLabel("Opvolgdatum van " + title).fill("2026-12-16")
  await row.getByLabel("Opvolgdatum van " + title).press("Enter")
  await row.getByLabel("Status van " + title).selectOption("Bezig")
  await go("dashboard")
  const work = page.getByRole("region", { name: "Mijn open acties" })
  await expect(work).not.toContainText(title)
  await work.getByRole("link", { name: /2 acties per eigenaar/ }).click()
  const register = page.locator(".actions-table tbody tr")
  await expect(register).toHaveCount(2)
  const action = register.filter({ hasText: title })
  await expect(action.getByLabel("Opvolgdatum van " + title)).toHaveValue(
    "2026-12-16",
  )
  await action
    .getByLabel("Eigenaar van " + title)
    .selectOption({ label: "Testcoördinator" })
  await go("dashboard")
  await work.getByRole("button", { name: "Te bespreken 1" }).click()
  await expect(work.locator("li")).toContainText(title)
  await expect(work.getByLabel("Status van " + title)).toHaveValue("Bezig")
  await expect(work).toContainText("Geen deadline")
  await expect(
    work.getByRole("button", { name: "Achterstallig 0" }),
  ).toBeVisible()
  await work.getByRole("button", { name: "Opvolgen 1" }).click()
  await page.setViewportSize({ width: 390, height: 820 })
  await work.getByLabel("Details van " + title).click()
  await expect(work.getByLabel("Opvolgdatum van " + title)).toHaveValue(
    "2026-12-16",
  )
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390)
  await page
    .getByRole("dialog", { name: "Actie", exact: true })
    .getByRole("button", { name: "Sluiten" })
    .click()
  await work.getByLabel("Afronden van " + title).click()
  await expect(work).not.toContainText(title)
  await work.getByRole("button", { name: "Filters" }).click()
  await expect(
    page.getByRole("button", { name: "Te bespreken 0" }),
  ).toBeVisible()
  await page.setViewportSize({ width: 1440, height: 840 })
  await go("actions?overleg=" + meetingId)
  await expect(register).toHaveCount(1)
  await expect(register).not.toContainText(title)
  const dl = page.waitForEvent("download")
  await page.keyboard.press("Control+s")
  const bytes = await readFile((await (await dl).path())!)
  const r = JSON.parse(bytes.toString("utf8")).records
  const record = r.actions.find((a: { title: string }) => a.title === title)
  expect(record).toMatchObject({
    status: "Afgerond",
    sourceMeetingId: meetingId,
    completedAt: "2026-12-16",
    followUpDate: "2026-12-16",
    ownerActorId: r.actors[0].id,
  })
  expect(record.deadline).toBeUndefined()
  expect(
    r.actionHistory.some(
      (h: { actionId: string; field: string }) =>
        h.actionId === record.id && h.field === "followUpDate",
    ),
  ).toBe(true)
  await (
    await chooseJson(page)
  ).setFiles({
    name: "opvolging.json",
    mimeType: "application/json",
    buffer: bytes,
  })
  await button(page, "Bestand openen").click()
  await expect(
    page.getByRole("dialog", { name: "JSON-gegevensbestand" }),
  ).toBeHidden()
  await go("projects/" + projectId + "/journal?bron=" + record.id)
  await expect(
    page.locator(".journal-entry.is-completed").filter({ hasText: title }),
  ).toHaveCount(1)
  await go("actions")
  await expect(register).toHaveCount(1)
  await expect(register).not.toContainText(title)
})

test("overlegeigenschappen en agendapunt delen het paneel", async ({
  page,
}) => {
  const { meetingId } = await open(page)
  await page.evaluate(() => {
    location.hash = "#/meetings"
  })
  await page
    .getByRole("button", { name: /Eigenschappen van Afstemming/ })
    .click()
  const preview = page.getByRole("dialog", { name: "Overlegeigenschappen" })
  await expect(preview).toContainText("Agendapunten")
  await preview.getByText("Agenda openen").click()
  await expect(page).toHaveURL(new RegExp(meetingId))
  if (!(await page.locator(".subject-picker[open]").count()))
    await page.getByText("＋ Projectboom en agendapunten").click()
  await button(page, "Punt met extra velden").click()
  const panel = page.getByRole("dialog", { name: "Agendapunt toevoegen" })
  await panel.getByLabel("Titel").fill("Planning nakijken")
  await page.getByLabel("Eigenschappen inklappen").click()
  await expect(panel).toBeHidden()
  if (!(await page.locator(".subject-picker[open]").count()))
    await page.getByText("＋ Projectboom en agendapunten").click()
  await button(page, "Punt met extra velden").click()
  await expect(panel.getByLabel("Titel")).toHaveValue("Planning nakijken")
  await expect(
    page.locator(".record-inspector[data-current=true]"),
  ).toHaveCount(1)
  const process = page.getByRole("button", { name: /^Overleg \d/ })
  await process.click()
  const warning = page.getByRole("alertdialog")
  await warning.getByText("Verder bewerken").click()
  await expect(panel.getByLabel("Titel")).toHaveValue("Planning nakijken")
  await process.click()
  await warning.getByText("Invoer verwerpen").click()
  await expect(
    page.getByRole("region", { name: "Overlegjournaal" }),
  ).toBeVisible()
  await expect(panel).toHaveCount(0)
  await page.getByRole("button", { name: /^Agenda \d/ }).click()
  if (!(await page.locator(".subject-picker[open]").count()))
    await page.getByText("＋ Projectboom en agendapunten").click()
  await button(page, "Punt met extra velden").click()
  await expect(panel.getByLabel("Titel")).toHaveValue("")
})

test("bestaande actie in het paneel bijwerken en ongedaan maken", async ({
  page,
}) => {
  await open(page, true)
  await page.evaluate(() => {
    location.hash = "#/actions"
  })
  await button(page, "Terrein opmeten AC-01").click()
  const panel = page.locator(".action-panel")
  const title = panel.locator('[name="title"]')
  await title.fill("Terrein opnieuw opmeten")
  await title.press("Tab")
  await expect(button(page, "Terrein opnieuw opmeten AC-01")).toBeVisible()
  await panel
    .getByRole("button", { name: "Ongedaan maken", exact: true })
    .click()
  await expect(title).toHaveValue("Terrein opmeten")
  await expect(button(page, "Terrein opmeten AC-01")).toBeVisible()
  await page
    .getByLabel("Prioriteit van Terrein opmeten")
    .selectOption("Normaal")
  await expect(panel.locator("[name=priority]")).toHaveValue("Normaal")
  await page.locator(".dock-toggle").click()
  await button(page, "Plan bijwerken AC-02").click()
  await expect(title).toBeVisible()
  await expect(title).toHaveValue("Plan bijwerken")
  await expect(panel.locator("[name=priority]")).toHaveValue("Hoog")
})

test("vrij topic invoegen, doel wijzigen, koppelen en historische PDF ophalen", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-12-17T10:00:00Z"))
  const { projectId } = await open(page)
  await page.getByText("＋ Projectboom en agendapunten").click()
  await button(page, "Vrij agendapunt").click()
  const panel = page.getByRole("dialog", { name: "Agendapunt invoegen" })
  await panel.getByLabel("Titel").fill("Vrij onderwerp")
  await panel.getByRole("button", { name: "Invoegen", exact: true }).click()
  const row = page
    .locator(".meeting-agenda-groups li")
    .filter({ hasText: "Vrij onderwerp" })
  await row.getByRole("button", { name: "Beslissing", exact: true }).click()
  await expect(row.locator(".point-choice>span")).toHaveText("Beslissing")
  await row.getByText("P-000 · Koppelen").click()
  const link = page.getByRole("dialog", { name: "Punt koppelen" })
  await link
    .getByRole("listbox", { name: "Project", exact: true })
    .selectOption(projectId)
  await link.getByRole("button", { name: "Koppelen", exact: true }).click()
  await expect(row).toBeVisible()
  await expect(row.getByText("P-000 · Koppelen")).toHaveCount(0)
  await row.getByRole("button", { name: /Invoegen na/ }).click()
  await panel.getByRole("button", { name: "Actie", exact: true }).click()
  await panel.getByLabel("Titel").fill("Actie zonder project")
  await panel.getByRole("button", { name: "Actie toevoegen" }).click()
  await expect(page.getByText(/Actie zonder project/).first()).toBeVisible()
  await page.getByRole("link", { name: /Terug naar overleg/i }).click()
  await button(page, "Verslagen").click()
  const dl = page.waitForEvent("download")
  await button(page, "Reconstructie als PDF").click()
  expect((await dl).suggestedFilename()).toContain("reconstructie")
})
test("ad hoc starten en een leeg overleg bevestigd verwijderen", async ({
  page,
}) => {
  await open(page)
  await page.getByRole("link", { name: /Terug naar overleg/i }).click()
  await button(page, "Nieuw").click()
  await page.getByRole("menuitem", { name: /Ad hoc/ }).click()
  await page.getByPlaceholder("Waarover gaat het?").fill("Eenmalig testoverleg")
  await button(page, "Agenda openen").click()
  await expect(page.getByText("Eenmalig testoverleg").first()).toBeVisible()
  await page.getByRole("link", { name: /Terug naar overleg/i }).click()
  const select = button(page, "Eigenschappen van Eenmalig testoverleg")
  await select.click()
  await button(page, "Overleg verwijderen").click()
  await button(page, "Verwijderen bevestigen").click()
  await expect(select).toHaveCount(0)
})

test("Eerder overleg invoeren, punten op positie aanklikken en een verslag maken", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-12-17T10:00:00Z"))
  await open(page)
  await page.getByRole("link", { name: /Terug naar overleg/i }).click()
  await expect(button(page, "Nieuw")).toHaveCount(1)
  await button(page, "Nieuw").click()
  await page.getByRole("menuitem", { name: /Ad hoc/ }).click()
  await page
    .getByPlaceholder("Waarover gaat het?")
    .fill("Historisch werfoverleg")
  await page.getByLabel("Overlegdatum").fill("2026-03-12")
  await button(page, "Agenda openen").click()
  await expect(page.locator(".meeting-line")).toContainText(/12 .*2026/)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.locator(".mc-bottom").click()
  const picker = page.locator(".subject-picker")
  const position = picker.getByLabel("Invoegpositie")
  await expect(position).toHaveCount(0)
  const search = picker.getByLabel("Zoek project of topic")
  await search.fill("onbestaand")
  await expect(picker.getByRole("status")).toContainText("Geen project")
  await search.fill("plan 1")
  await expect(picker.locator(".subject-list button").first()).toContainText(
    "Plan 10",
  )
  await search.fill("t16 rénovatie PRJ001")
  await picker.getByRole("button", { name: /Plan 16/ }).click()
  await expect(picker.getByRole("button", { name: /Plan 16/ })).toBeDisabled()
  await position.selectOption("first")
  await search.fill("plan 15")
  await search.press("Enter")
  const rows = page.locator(".meeting-agenda-groups li")
  await expect(rows).toHaveCount(2)
  await expect(rows.first()).toContainText("Plan 15")
  await position.selectOption({ index: 2 })
  await search.fill("plan 14")
  await picker.getByRole("button", { name: /Plan 14/ }).click()
  await expect(rows.nth(1)).toContainText("Plan 14")
  await expect(rows.last()).toContainText("Plan 16")
  await expect
    .poll(() => picker.evaluate((el) => el.scrollWidth - el.clientWidth))
    .toBeLessThanOrEqual(1)
  await page.locator(".phone-sheet-heading button").click()
  await page.getByRole("button", { name: /^Verslag \d/ }).click()
  await expect(
    page.getByText(/Conceptverslag versie 1 opgebouwd/),
  ).toBeVisible()
  await page.getByLabel("Overlegacties").click()
  await button(page, "Definitief maken").click()
  await button(page, "Ja, definitief maken").click()
  await expect(page.getByText("Historisch vastgelegd")).toBeVisible()
  await expect(page.locator(".meeting-report-stream")).toContainText(
    /Verslag opgemaakt op 17 .*2026 voor het overleg van 12 .*2026/,
  )
  const download = page.waitForEvent("download")
  await button(page, "Verslag PDF").click()
  await expect((await download).suggestedFilename()).toContain(".pdf")
})

test("Reeksen op half scherm met drie selectiestanden en een extra overleg", async ({
  page,
}) => {
  await open(page)
  await page.setViewportSize({ width: 860, height: 850 })
  await page.getByRole("link", { name: /Terug naar overleg/i }).click()
  await button(page, "Nieuw").click()
  await page.getByRole("menuitem", { name: /Nieuw overlegmoment/ }).click()
  await page.locator('[name="title"]').fill("Bouwteam")
  await page.locator('[name="number"]').fill("BO-025")
  await page.locator('[name="date"]').fill("2026-12-04")
  await page.locator('[name="scopeType"]').selectOption("Portfolio")
  await page.locator('[name="cadence"]').selectOption("fortnight")
  await page.getByLabel("Aantal momenten").fill("3")
  await expect(page.getByText(/Volgend nummer BO-026/)).toBeVisible()
  await button(page, "Overleg opslaan").click()
  await page.getByText("＋ Projectboom en agendapunten").click()
  const branch = page
    .locator(".source-branch")
    .filter({ hasText: "Synthetisch renovatieproject" })
    .first()
  await branch.locator("summary").click()
  const all = branch.locator("summary input")
  await all.check()
  await branch.getByLabel(/Selecteer T-16 ·/).uncheck()
  await expect(all).toHaveJSProperty("indeterminate", true)
  await page.getByRole("button", { name: /Onderaan toevoegen/ }).click()
  await expect(page.locator(".meeting-agenda-groups li")).toHaveCount(15)
  await expect(page.locator(".meeting-agenda-groups")).not.toContainText(
    "Plan 16",
  )
  await page.getByRole("link", { name: /Terug naar overleg/i }).click()
  await button(page, "Reeksen").click()
  await page.locator(".series-register summary").first().click()
  await button(page, "Beheren").first().click()
  await page.getByText("Extra overleg tussenvoegen").click()
  const insert = page
    .locator(".calendar-controls details")
    .filter({ hasText: "Extra overleg tussenvoegen" })
  await insert.locator("input[name=date]").fill("2026-12-11")
  await insert.locator("button[type=submit]").click()
  await expect(page.locator(".series-register")).toContainText("BO-025A")
  await expect(page.locator(".series-register")).toContainText("BO-026")
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(860)
})

test("verslagpunt rechtzetten in het volgende overleg", async ({ page }) => {
  const { topicTitle } = await open(page)
  await page.getByRole("button", { name: /^Overleg \d/ }).click()
  const composer = page.getByLabel("Nieuwe bijdrage aan " + topicTitle)
  await composer.fill("Ramen aan de noordkant")
  await composer.press("Enter")
  const toggle = page.getByLabel("In verslag · Ramen aan de noordkant")
  await expect(toggle).toHaveAttribute("aria-pressed", "true")
  await toggle.click()
  await expect(toggle).toHaveAttribute("aria-pressed", "false")
  await toggle.click()
  await page.getByRole("button", { name: /^Verslag \d/ }).click()
  await page.getByText("Overleg afronden", { exact: true }).click()
  await page.getByLabel("Vervolg plannen").fill("2027-01-06")
  await button(page, "Vergadering afronden").click()
  await button(page, "Definitief maken").click()
  await button(page, "Ja, definitief maken").click()
  await button(page, "Vervolg").click()
  await page.getByRole("button", { name: /^Overleg \d/ }).click()
  await page.locator(".minutes-review > summary").click()
  await page.locator(".minutes-review details > summary").first().click()
  const point = page
    .locator(".minutes-point")
    .filter({ hasText: "Ramen aan de noordkant" })
  await point.getByText("Bron corrigeren").click()
  await page.getByLabel("Actuele bron").fill("Ramen aan de zuidkant")
  await button(page, "Bronwijziging opslaan").click()
  await page.getByLabel(/^Beoordeling /).selectOption("Goedgekeurd")
  await page.getByRole("button", { name: /^Verslag \d/ }).click()
  const view = page.locator(".meeting-report-stream")
  await expect(view.locator(".minutes-chapter")).toHaveCount(4)
  await expect(view).toContainText("Goedgekeurd met opmerkingen")
  await expect(view).toContainText(
    "Ramen aan de noordkant → Ramen aan de zuidkant",
  )
})

test("mobiel van kalender tot verslag met meerdere topics en afhandeling", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-12-14T10:00:00Z"))
  await open(page)
  await page.setViewportSize({ width: 375, height: 812 })
  await page.getByRole("link", { name: /Terug naar overleg/ }).click()
  await expect(page.locator('.mc-row[data-next="true"]')).toContainText(
    "Afstemming",
  )
  await button(page, "Zoek overleg").click()
  await page.getByRole("searchbox", { name: "Zoek overleg" }).fill("Afstemming")
  await button(page, "Zoeken sluiten").click()
  await button(page, "Filters").click()
  await page.getByRole("button", { name: /Toon resultaten/ }).click()
  await button(page, "Afstemming 16/12/2026 openen").click()
  const agenda = page.locator(".mc-agenda")
  await expect(page.locator(".subject-list")).toHaveCount(0)
  await agenda.locator(".mc-point").first().click()
  const inspector = page.getByRole("dialog", { name: "Agendapunt bewerken" })
  await expect(inspector).toBeVisible()
  await page.locator(".dock-toggle").click()
  await expect(inspector).toBeHidden()
  await expect(page.locator(".mc-bottom")).toBeVisible()
  await expect(page.locator(".dock-toggle")).toBeVisible()
  await page.locator(".dock-toggle").click()
  await expect(inspector.getByLabel("Titel")).toHaveValue("Toegang bespreken")
  await page.keyboard.press("Escape")
  await expect(inspector).toBeHidden()
  await agenda.locator(".mc-choice").first().click()
  await button(page, "Afstemming").click()
  await expect(agenda.locator(".mc-choice")).toContainText("Afstemming")
  await page.locator(".mc-bottom").click()
  await page.getByLabel("Zoek project of topic").fill("Plan 1")
  for (const n of [10, 11])
    await page
      .getByRole("checkbox", { name: new RegExp("Selecteer .*Plan " + n) })
      .check()
  await page.locator(".mc-multi").click()
  await expect(agenda.locator("li")).toHaveCount(3)
  await page.locator(".mc-order button").click()
  await button(page, "Plan 11 omhoog").click()
  await expect(agenda.locator("li").nth(1)).toContainText("Plan 11")
  await page.locator(".mc-order button").click()
  await page.locator(".mc-bottom").click()
  await page.locator(".mc-tabs").getByText("Nieuw topic").click()
  await page
    .getByLabel("Onderwerp", { exact: true })
    .fill("Controle op de werf")
  await button(page, "Invoegen").click()
  await expect(agenda.locator("li")).toHaveCount(4)
  await page.getByRole("button", { name: /^Overleg \d/ }).click()
  await expect(page.locator(".mc-nav")).toBeVisible()
  await expect(page.locator(".phone-nav")).toBeHidden()
  await page
    .locator(".mc-action")
    .getByLabel("Afvinken · Terrein opmeten")
    .click()
  await expect(page.locator(".mc-action")).toHaveCount(0)
  await page
    .locator(".mc-handling")
    .getByText(/Besproken/)
    .click()
  await expect(page.locator(".mc-focus h2")).toHaveText("Plan 11")
  await page
    .locator(".mc-handling")
    .getByText(/Doorschuiven/)
    .click()
  await expect(page.locator(".mc-focus h2")).toHaveText("Plan 10")
  await page.locator(".journal-quick [data-kind=decision]").click()
  await page
    .locator(".mc-focus .journal-composer textarea")
    .fill("Akkoord met het plan")
  await button(page, "Bijdrage toevoegen").click()
  await expect(page.locator(".mc-focus")).toContainText("Akkoord met het plan")
  await page.getByRole("button", { name: /^Verslag \d/ }).click()
  const report = page.locator(".mc-minutes")
  await expect(report).toContainText("Beslissingen · 1")
  await expect(report).toContainText("Doorgeschoven punten · 1")
  await report.getByText("Doorgeschoven punten · 1").click()
  await report.getByRole("button", { name: /Plan 11/ }).click()
  await expect(page.getByLabel("Verslag PDF")).toBeVisible()
})

test("vegen en lang indrukken op een telefoon behouden de agendapunten", async ({
  page,
}) => {
  await open(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.locator(".mc-bottom").click()
  const picker = page.locator(".mc-picker")
  await picker.getByLabel("Zoek project of topic").fill("Plan 16")
  await picker.getByRole("button", { name: /Plan 16/ }).click()
  await page.locator(".phone-sheet-heading button").click()
  const first = page.locator(".mc-point").first()
  const box = await first.boundingBox()
  await page.mouse.move(box!.x + 100, box!.y + 12)
  await page.mouse.down()
  await page.mouse.move(box!.x + 10, box!.y + 12, { steps: 5 })
  await page.mouse.up()
  await button(page, "Van agenda verwijderen").click()
  await button(page, "Behouden").click()
  await page.locator(".phone-sheet-heading button").click()
  await first.hover()
  await page.mouse.down()
  await expect(page.locator(".mc-grip").first()).toBeVisible()
  await page.mouse.up()
  await page.locator(".mc-grip").last().dragTo(first)
  await expect(first).toContainText("Plan 16")
  await page.getByRole("button", { name: /^Overleg \d/ }).click()
  const title = page.locator(".mc-focus h2")
  await expect(title).toHaveText("Plan 16")
  await title.evaluate((el) => {
    const point = (clientX: number) =>
      new Touch({ identifier: 1, target: el, clientX, clientY: 120 })
    el.dispatchEvent(
      new TouchEvent("touchstart", { bubbles: true, touches: [point(230)] }),
    )
    el.dispatchEvent(
      new TouchEvent("touchend", {
        bubbles: true,
        changedTouches: [point(60)],
      }),
    )
  })
  await expect(title).toHaveText("Toegang bespreken")
  await page.locator(".mc-nav").getByText("Meer").click()
  await button(page, "Acties per eigenaar").click()
  await expect(page.locator(".mc-owners")).toHaveAttribute("open", "")
})
