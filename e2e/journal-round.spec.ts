import { readFile } from "node:fs/promises"
import { randomUUID } from "node:crypto"
import { expect, test, type Page } from "@playwright/test"
import { chooseJson } from "./choose-json"

async function open(page: Page, bytes: Buffer) {
  await page.goto("/#/dashboard")
  const chooser = await chooseJson(page)
  await chooser.setFiles({
    name: "proef.json",
    mimeType: "application/json",
    buffer: bytes,
  })
  await page.getByLabel("Werken als").selectOption({ label: "Testcoördinator" })
  await page.getByRole("button", { name: "Bestand openen" }).click()
  await expect(
    page.getByRole("navigation", { name: "Hoofdnavigatie" }),
  ).toBeAttached()
}
async function download(page: Page) {
  const result = page.waitForEvent("download")
  await page.keyboard.press("Control+s")
  return readFile(await (await result).path())
}
async function start(page: Page, many = false) {
  const file = JSON.parse(
    await readFile("src/tests/fixtures/json/small-valid.json", "utf8"),
  )
  const r = file.records,
    topic = r.topics[0],
    audit = topic.audit,
    project = topic.projectId
  for (const [text, general] of [
    ["Werfafspraken", true],
    ["Toegang verleggen", false],
    ["Pad vrijhouden", false],
  ] as const)
    r.updates.push({
      id: randomUUID(),
      text,
      type: "Update",
      date: "2026-01-15",
      audit,
      objectType: general ? "Project" : "Topic",
      objectId: general ? project : topic.id,
      authorActorId: r.actors[0].id,
    })
  r.meetings.push({
    id: randomUUID(),
    title: "Overleg toegang",
    type: "Werfoverleg",
    date: "2099-12-16",
    scopeType: "Project",
    scopeId: project,
    status: "Concept",
    audit,
  })
  if (many)
    for (let i = 1; i <= 8; i++)
      r.meetings.push({
        ...r.meetings.at(-1),
        id: randomUUID(),
        title: "Ander overleg " + i,
        date: "2099-12-0" + i,
      })
  await open(page, Buffer.from(JSON.stringify(file)))
  const go = async (path: string) => {
    await page.evaluate((hash) => {
      location.hash = "#/" + hash
    }, path)
  }
  const journal = async () => {
    await go("projects/" + project + "/journal")
    await expect(page.locator(".journal-board")).toBeVisible()
  }
  await journal()
  return { go, journal }
}
test("benamingen, menu, filters en status blijven bruikbaar na downloaden en opnieuw openen", async ({
  page,
}) => {
  const { go, journal } = await start(page)
  await go("settings?tab=journal")
  const settings = page.locator(".journal-settings")
  await settings.getByLabel("Beslissing nodig").fill("Actie")
  await expect(settings.getByRole("alert")).toBeVisible()
  await settings.getByLabel("Beslissing nodig").fill("Beslisvraag")
  await settings.getByRole("button", { name: "Benamingen opslaan" }).click()
  await expect(settings.getByRole("status")).toBeVisible()
  await journal()
  const row = page
    .locator(".journal-entry")
    .filter({ hasText: "Toegang verleggen" })
  await row.getByLabel("Type van Toegang verleggen wijzigen").click()
  await row.getByRole("menuitem", { name: "Beslisvraag" }).click()
  await row.hover()
  await row.getByLabel("Beslisvraag afsluiten: Toegang verleggen").click()
  await expect(row).toContainText("Afgesloten zonder besluit")
  const general = page
    .locator(".journal-entry")
    .filter({ hasText: "Werfafspraken" })
  await general.getByLabel("Type van Werfafspraken wijzigen").click()
  await general
    .getByRole("menuitem", { name: "Beslissing", exact: true })
    .click()
  await general.getByLabel("Beslissing afsluiten: Werfafspraken").click()
  await page
    .getByRole("button", { name: "Alles inklappen", exact: true })
    .click()
  const filter = page.getByLabel("Bijdragen filteren")
  await filter.selectOption({ label: "Beslisvraag" })
  await page.getByRole("button", { name: "Openstaand", exact: true }).click()
  await expect(page.locator(".journal-entry")).toHaveCount(0)
  await page.getByRole("button", { name: "Afgesloten", exact: true }).click()
  await expect(row).toBeVisible()
  await filter.selectOption("decision")
  await expect(general).toBeVisible()
  await expect(row).toHaveCount(0)
  await page.getByRole("button", { name: "Wis filters" }).click()
  await expect(general).toBeHidden()
  await page
    .getByRole("button", { name: "Alles uitklappen", exact: true })
    .click()
  const bytes = await download(page)
  await page.reload()
  await open(page, bytes)
  await journal()
  await expect(row).toContainText("Beslisvraag")
  await expect(general).toContainText("Afgesloten")
  await row.getByLabel("Beslisvraag heropenen: Toegang verleggen").click()
  await expect(row).not.toContainText("Afgesloten zonder besluit")
  await page.getByLabel("Topic afsluiten: Tijdelijke toegang").click()
  await filter.selectOption("topics")
  await page.getByRole("button", { name: "Afgesloten", exact: true }).click()
  await expect(page.locator(".journal-topic")).toHaveCount(1)
  await page.getByLabel("Topic heropenen: Tijdelijke toegang").click()
  await expect(page.locator(".journal-topic")).toHaveCount(0)
})
test("rechtstreeks agenderen op telefoon en desktop houdt één punt per bron", async ({
  page,
}) => {
  await start(page)
  await page.setViewportSize({ width: 390, height: 844 })
  const panel = page.locator(".agenda-schedule-panel")
  const choose = async (text: string) => {
    await page.getByLabel("Agenderen: " + text, { exact: true }).click()
    await expect(panel).toBeVisible()
    await expect(panel.getByLabel("Reden of gewenste bespreking")).toHaveValue(
      text,
    )
    await panel.getByRole("radio", { name: /Overleg toegang/ }).check()
    await panel.getByRole("button", { name: "Op agenda plaatsen" }).click()
    await expect(panel).toHaveCount(0)
  }
  await choose("Toegang verleggen")
  await page.setViewportSize({ width: 1280, height: 768 })
  await page.getByLabel("Agenderen: Toegang verleggen", { exact: true }).click()
  await expect(panel.getByText("Reeds ingepland")).toBeVisible()
  await expect(
    panel.getByRole("radio", { name: /Overleg toegang/ }),
  ).toHaveCount(0)
  await page.keyboard.press("Escape")
  await choose("Pad vrijhouden")
  await choose("Werfafspraken")
  const records = JSON.parse((await download(page)).toString()).records
  const agenda = records.agendaItems.filter(
    (i: { meetingId: string }) => i.meetingId === records.meetings.at(-1).id,
  )
  expect(agenda).toHaveLength(2)
  expect(agenda[0]).toMatchObject({
    objectType: "Topic",
    reason: "Toegang verleggen\n\nPad vrijhouden",
  })
  expect(agenda[1]).toMatchObject({
    objectType: "Project",
    reason: "Werfafspraken",
  })
})

test("een actie krijgt een eigen agendakoppeling en de overlegkeuze is doorzoekbaar", async ({
  page,
}) => {
  await start(page, true)
  await page.getByLabel("Type van Pad vrijhouden wijzigen").click()
  await page.getByRole("menuitem", { name: "Actie", exact: true }).click()
  await page.getByLabel("Agenderen: Pad vrijhouden", { exact: true }).click()
  const panel = page.locator(".agenda-schedule-panel")
  await panel.getByLabel("Zoek overleg").fill("TOEGANG")
  await expect(panel.getByRole("radio")).toHaveCount(1)
  await panel.getByRole("radio", { name: /Overleg toegang/ }).check()
  await panel.getByRole("button", { name: "Op agenda plaatsen" }).click()
  await expect(panel).toHaveCount(0)
  const records = JSON.parse((await download(page)).toString()).records
  const action = records.actions.find(
    (a: { title: string }) => a.title === "Pad vrijhouden",
  )
  expect(
    records.agendaItems.filter(
      (i: { objectId: string }) => i.objectId === action.id,
    ),
  ).toEqual([
    expect.objectContaining({ objectType: "Action", title: "Pad vrijhouden" }),
  ])
})
