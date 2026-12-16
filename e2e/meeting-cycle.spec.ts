import { test, expect, type Page } from "@playwright/test"
import { readFile } from "node:fs/promises"
import { randomUUID } from "node:crypto"
import { chooseJson } from "./choose-json"

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true })
async function open(page: Page) {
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
}

test("beperkte suggesties, zoeken, Focus en gerichte controle op deelnemers en eigenaars", async ({
  page,
}) => {
  await open(page)
  const suggestions = page.locator(".meeting-suggestions")
  await expect(suggestions.locator("li")).toHaveCount(5)
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(button(page, "Zoeken (15)")).toBeInViewport()
  await button(page, "Zoeken (15)").click()
  await button(page, "Volgende suggesties").click()
  await expect(suggestions.getByRole("status")).toHaveText("6–10 van 15")
  await page.getByLabel("Zoek in suggesties").fill("Plan 16")
  await expect(suggestions.locator("li")).toHaveCount(1)
  await suggestions.getByRole("button", { name: /Toevoegen · T-16/ }).click()
  await expect(suggestions.getByRole("status")).toContainText("Geen suggesties")
  await expect(page.locator(".meeting-agenda-groups li")).toHaveCount(2)
  await expect(page.locator(".agenda-follow-up li")).toHaveCount(1)
  await suggestions.getByRole("button", { name: "Sluiten" }).click()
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
  await button(page, "Focus").click()
  await expect(page.locator(".meeting-journal-point:visible")).toHaveCount(1)
  await button(page, "Volgend agendapunt").click()
  await expect(page.locator(".meeting-journal-point:visible")).toContainText(
    "Plan 16",
  )
  await button(page, "Alles").click()
  await expect(page.locator(".meeting-journal-point:visible")).toHaveCount(2)
  await page.getByRole("button", { name: /^Verslag \d/ }).click()
  await expect(checks).toContainText("Geen aanwezigen aangeduid")
  await checks.locator("summary").click()
  await button(page, "Aanwezigheid invullen").click()
  await page.locator(".meeting-process-attendance input").check()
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
