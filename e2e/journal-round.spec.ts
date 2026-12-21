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
  await page
    .locator(".pj-open")
    .filter({ hasText: "Tijdelijke toegang" })
    .click()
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

test("Visuele opmaak blijft beschikbaar bij schrijven, aanpassen en opnieuw openen", async ({
  page,
}) => {
  const { journal } = await start(page)
  const editor = page.locator(".journal-composer").first()
  const input = editor.getByRole("textbox", { name: /Nieuwe bijdrage/ })
  await input.fill("Plaatsbezoek")
  await input.selectText()
  await editor.getByRole("button", { name: "Vet", exact: true }).click()
  await expect(editor.locator(".rich-input strong")).toHaveText("Plaatsbezoek")
  await input.press("Enter")
  const row = page
    .locator(".journal-entry")
    .filter({ hasText: "Plaatsbezoek" })
    .first()
  await expect(row.locator(".markdown-content strong")).toHaveText(
    "Plaatsbezoek",
  )
  await row.hover()
  await row.locator(".journal-edit").click()
  await expect(row.getByRole("group", { name: "Tekstopmaak" })).toBeVisible()
  await row.getByRole("button", { name: "Checklist", exact: true }).click()
  await row.getByLabel("Inhoud bewerken").press("Control+Enter")
  await expect(row.locator(".markdown-content li strong")).toHaveText(
    "Plaatsbezoek",
  )
  await input.pressSequentially("Volgende regel")
  await expect(input).toHaveValue("Volgende regel")
  await input.press("Enter")
  const bytes = await download(page)
  await page.reload()
  await open(page, bytes)
  await journal()
  await expect(row.locator(".markdown-content li strong")).toHaveText(
    "Plaatsbezoek",
  )
})
test("Eigen soort bewaart de actie, filter en naam na archivering", async ({
  page,
}) => {
  const { go, journal } = await start(page)
  const settings = page.locator(".journal-settings")
  await go("settings?tab=journal")
  await settings.getByRole("button", { name: "+ Eigen soort" }).click()
  await settings.getByLabel("Naam eigen soort 1").fill("Werfpunt")
  await settings.getByLabel("Werkt als 1").selectOption("action")
  const save = settings.getByRole("button", { name: "Benamingen opslaan" })
  await save.click()
  await expect(settings.getByRole("status")).toBeVisible()
  await journal()
  const editor = page.locator(".journal-composer").first()
  const input = editor.getByRole("textbox", { name: /Nieuwe bijdrage/ })
  await input.fill("Controle na de werken")
  const picker = editor.getByLabel("Soort bijdrage")
  await picker.click()
  await editor.getByRole("menuitem", { name: "Werfpunt" }).click()
  await expect(picker).toContainText("Werfpunt")
  await input.press("Enter")
  const row = page
    .locator(".journal-entry")
    .filter({ hasText: "Controle na de werken" })
  await page
    .getByLabel("Bijdragen filteren")
    .selectOption({ label: "Werfpunt" })
  await expect(row).toBeVisible()
  await expect(page.locator(".journal-entry")).toHaveCount(1)
  await row.locator(".markdown-content").click()
  if (await page.getByLabel("Eigenschappen tonen").isVisible())
    await page.getByLabel("Eigenschappen tonen").click()
  const panel = page.locator(".action-panel")
  const title = panel.getByRole("textbox", { name: "Titel", exact: true })
  await title.selectText()
  await panel.getByRole("button", { name: "Cursief", exact: true }).click()
  await title.press("Control+Enter")
  await expect(row.locator(".markdown-content em")).toHaveText(
    "Controle na de werken",
  )
  const bytes = await download(page)
  const r = JSON.parse(bytes.toString()).records
  expect(
    r.actions.some(
      (a: { journalKindId: string }) =>
        a.journalKindId === r.config[0].customization.journalVariants[0].id,
    ),
  ).toBeTruthy()
  await page.reload()
  await open(page, bytes)
  await go("settings?tab=journal")
  await settings.getByRole("button", { name: "Archiveren" }).click()
  await save.click()
  await expect(settings.getByRole("status")).toBeVisible()
  await journal()
  await expect(row.locator(".journal-entry__label")).toHaveText("Werfpunt")
  await expect(row.locator(".markdown-content em")).toHaveText(
    "Controle na de werken",
  )
  await input.click()
  await picker.click()
  const archived = editor.getByRole("menuitem", { name: "Werfpunt" })
  await expect(archived).toHaveCount(0)
})

test("Snel schrijven met het soortmenu en over meerdere regels in de fiche", async ({
  page,
}) => {
  const { journal } = await start(page)
  const editor = page.locator(".journal-composer").first()
  const input = editor.getByRole("textbox", { name: /Nieuwe bijdrage/ })
  await editor.getByLabel("Soort bijdrage").click()
  const decision = { name: "Beslissing", exact: true }
  await editor.getByRole("menuitem", decision).click()
  await expect(input).toBeFocused()
  await page.keyboard.press("Control+b")
  await page.keyboard.type("Oplevering")
  await page.keyboard.press("Shift+Enter")
  await page.keyboard.type("Na controle")
  await page.keyboard.press("Enter")
  const row = page
    .locator(".journal-entry")
    .filter({ hasText: "Oplevering" })
    .first()
  await expect(row.locator(".journal-entry__label")).toHaveText("Beslissing")
  await expect(row.locator(".markdown-content strong")).toHaveText("Oplevering")
  await row.locator(".markdown-content").click()
  if (await page.getByLabel("Eigenschappen tonen").isVisible())
    await page.getByLabel("Eigenschappen tonen").click()
  const panel = page.locator(".journal-properties")
  await expect(panel.getByRole("group", { name: "Tekstopmaak" })).toBeVisible()
  const content = panel.getByRole("textbox", { name: "Inhoud", exact: true })
  await content.click()
  await content.press("Control+End")
  await panel.getByRole("button", { name: "Opsomming", exact: true }).click()
  await content.press("Control+Enter")
  await expect(row.locator("li")).toHaveText("Na controle")
  const bytes = await download(page)
  await page.reload()
  await open(page, bytes)
  await journal()
  await expect(row.locator(".markdown-content strong")).toHaveText("Oplevering")
  await expect(row.locator("li")).toHaveText("Na controle")
})

test("De opmaakbalk loopt onder het tekstveld en de knoppen door", async ({
  page,
}) => {
  await start(page)
  const editor = page.locator(".journal-composer").first()
  const input = editor.getByRole("textbox", { name: /Nieuwe bijdrage/ })
  await input.fill("Opmeting ramen")
  const toolbar = editor.getByRole("group", { name: "Tekstopmaak" })
  const send = editor.getByLabel("Bijdrage toevoegen")
  const field = await input.boundingBox()
  const bar = await toolbar.boundingBox()
  const button = await send.boundingBox()
  if (!field || !bar || !button) throw Error("Invoer ontbreekt")
  expect(button.y).toBeLessThan(field.y + field.height)
  expect(bar.y).toBeGreaterThanOrEqual(button.y + button.height - 1)
  const right = button.x + button.width
  expect(bar.x + bar.width).toBeGreaterThanOrEqual(right - 1)
  await toolbar.getByRole("button", { name: "Voorbeeld" }).click()
  const preview = editor.getByLabel("Markdownvoorbeeld")
  await expect(preview).toHaveText("Opmeting ramen")
  await toolbar.getByRole("button", { name: "Schrijven" }).click()
  await expect(preview).toHaveCount(0)
  await expect(input).toHaveValue("Opmeting ramen")
})

test("Invoer en navigatie blijven stabiel", async ({ page }) => {
  await page.setViewportSize({ width: 880, height: 800 })
  await start(page)
  const nav = page.locator(".main-navigation")
  const board = page.locator(".journal-board")
  const editor = board.locator(".journal-composer").first()
  const input = editor.getByRole("textbox", { name: /Nieuwe bijdrage/ })
  await input.fill("Opmeting controleren")
  const toolbar = editor.getByRole("group", { name: "Tekstopmaak" })
  const before = await toolbar.boundingBox()
  await editor.getByLabel("Soort bijdrage").click()
  await editor.getByRole("menuitem", { name: "Actie", exact: true }).click()
  await expect(input).toHaveValue("Opmeting controleren")
  const after = await toolbar.boundingBox()
  expect(after?.y).toEqual(before?.y)
  const due = editor.getByLabel("Tegen", { exact: true })
  const deadline = await due.boundingBox()
  if (!after || !deadline) throw Error("Actievelden ontbreken")
  expect(deadline.y).toBeGreaterThan(after.y)
  const rows = board.locator(".journal-entry")
  const row = rows.filter({ hasText: "Werfafspraken" })
  await row.hover()
  await row.locator(".journal-edit").click()
  const edit = board.getByLabel("Inhoud bewerken")
  const editing = rows.filter({ has: page.getByLabel("Inhoud bewerken") })
  await edit.fill("Controle van de ramen en deuren. ".repeat(18))
  for (const width of [620, 390, 320]) {
    await page.setViewportSize({ width, height: 800 })
    const rail = await (
      width <= 600 ? page.locator(".phone-nav") : nav
    ).boundingBox()
    const area = await editing.boundingBox()
    const box = await edit.boundingBox()
    if (!rail || !area || !box) throw Error("Journaal ontbreekt")
    if (width <= 600) {
      expect(rail.width).toBe(width)
      expect(rail.y + rail.height).toBe(800)
      expect(area.width).toBeGreaterThan(width * 0.8)
    } else {
      expect(rail.x + rail.width).toBeLessThanOrEqual(area.x)
      expect(rail.height).toBeGreaterThan(rail.width)
    }
    expect(box.width).toBeGreaterThan(area.width * 0.85)
    expect(box.height).toBeGreaterThan(100)
  }
})

test("journaaldatum blijft bewaard na heropenen", async ({ page }) => {
  const { journal } = await start(page)
  const row = page
    .locator(".journal-entry")
    .filter({ hasText: "Pad vrijhouden" })
  const date = row.getByRole("button", { name: /^Journaaldatum wijzigen/ })
  await date.click()
  await row.getByLabel("Journaaldatum", { exact: true }).fill("2025-11-05")
  await row.getByRole("button", { name: "Datum opslaan" }).click()
  await expect(date).toContainText("5 nov")
  const bytes = await download(page)
  await page.reload()
  await open(page, bytes)
  await journal()
  await expect(date).toContainText("5 nov")
  const rows = await page.locator(".journal-entry").allTextContents()
  const index = (s: string) => rows.findIndex((r) => r.includes(s))
  expect(index("Pad vrijhouden")).toBeLessThan(index("Toegang verleggen"))
})

test("Een ingeklapt paneel blijft dicht bij selecteren, bewerken en invoeren", async ({
  page,
}) => {
  await start(page)
  const board = page.locator(".journal-board")
  const toggle = page.getByLabel("Eigenschappen tonen")
  for (const width of [1440, 1024, 390]) {
    await page.setViewportSize({ width, height: 800 })
    const row = board
      .locator(".journal-entry")
      .filter({ hasText: "Toegang verleggen" })
    if (width === 390) {
      if (await board.locator(".pj-open").count())
        await board
          .locator(".pj-open")
          .filter({ hasText: "Tijdelijke toegang" })
          .click()
      await row.locator(".markdown-content").click()
    } else {
      await row.locator(".markdown-content").click()
      await expect(row).toHaveAttribute("aria-pressed", "true")
      await expect(toggle).toBeVisible()
      await row.locator(".markdown-content").dblclick()
    }
    const editor = board.getByLabel("Inhoud bewerken", { exact: true })
    await editor.fill("Toegang verleggen " + width)
    await editor.press("Control+Enter")
    await expect(row.locator(".markdown-content")).toHaveText(
      "Toegang verleggen " + width,
    )
    await expect(toggle).toBeVisible()
    const input = board
      .locator(".journal-composer")
      .first()
      .getByRole("textbox", { name: /Nieuwe bijdrage/ })
    await input.fill("Nieuwe nota " + width)
    await input.press("Enter")
    await expect(
      board.getByText("Nieuwe nota " + width, { exact: true }),
    ).toBeVisible()
    await expect(toggle).toBeVisible()
  }
})

test("Snelkeuze behoudt de tekst en herdateren laat de deadline intact", async ({
  page,
}) => {
  await start(page)
  const topic = page
    .locator(".journal-topic")
    .filter({ hasText: "Toegang verleggen" })
  const form = topic.locator(".journal-composer")
  const input = form.getByRole("textbox", { name: /Nieuwe bijdrage/ })
  const quick = form.getByRole("group", { name: "Snel soort kiezen" })
  await expect(quick.locator("button[data-kind]")).toHaveCount(4)
  await input.fill("Test de toegangscontrole")
  const x = (await input.boundingBox())!.x
  for (const kind of ["decision", "decision_request", "update", "action"]) {
    const button = quick.locator('[data-kind="' + kind + '"]')
    await button.click()
    await expect(button).toHaveAttribute("aria-pressed", "true")
    await expect(input).toHaveValue("Test de toegangscontrole")
    await expect(input).toBeFocused()
    expect((await input.boundingBox())!.x).toEqual(x)
  }
  await form.getByLabel("Tegen", { exact: true }).fill("2028-04-22")
  await input.press("Enter")
  const row = topic
    .locator(".journal-entry")
    .filter({ hasText: "Test de toegangscontrole" })
  const day = row.locator(".journal-date-key")
  const registered = await row.locator("time").getAttribute("title")
  const deadline = await row.locator(".journal-entry__meta").innerText()
  const initial = await day.innerText()
  await day.click()
  await row.getByLabel("Journaaldatum", { exact: true }).fill("2025-03-08")
  await row.getByText("Datum opslaan").click()
  await expect(topic.locator(".journal-entry").first()).toContainText(
    "Test de toegangscontrole",
  )
  await expect(day).toBeFocused()
  await expect(row.locator("time")).toHaveAttribute("datetime", "2025-03-08")
  await expect(row.locator("time")).toHaveAttribute("title", registered!)
  await expect(row.locator(".journal-entry__meta")).toHaveText(deadline)
  await page.getByRole("button", { name: "Ongedaan maken" }).click()
  await expect(day).toHaveText(initial)
  await expect(row.locator(".journal-entry__meta")).toHaveText(deadline)
  await expect(page.getByLabel("Eigenschappen tonen")).toBeVisible()
})

test("Ordenen met filters bewaart verborgen posities, inklapstand en pinnen", async ({
  page,
}) => {
  const { journal } = await start(page)
  const board = page.locator(".journal-board")
  const titles = board.locator(".journal-topic__identity b")
  const topic = (name: string) =>
    board.locator(".journal-topic").filter({
      has: page.locator(".journal-topic__identity b").filter({ hasText: name }),
    })
  const first = "Tijdelijke toegang"
  const last = "Toegang café"
  for (const title of ["Tussenruimte", last]) {
    await board
      .getByRole("button", { name: "+ Nieuw topic", exact: true })
      .click()
    await board.getByLabel("Titel nieuw topic").fill(title)
    await board.getByLabel("Titel nieuw topic").press("Enter")
  }
  await expect(titles).toHaveText([
    "Algemene projectopvolging",
    first,
    "Tussenruimte",
    last,
  ])
  await topic(first).getByLabel("Topic inklappen").click()
  await page.getByLabel("Zoeken en filteren").click()
  const field = page.getByLabel("Journaal filteren")
  await field.fill("cafe toegang")
  await expect(titles).toHaveText([last])
  await field.fill("pad t001")
  await expect(titles).toHaveText([first])
  await expect(board.locator(".journal-entry")).toHaveCount(1)
  await field.fill("toegang")
  await expect(titles).toHaveText([first, last])
  await board.getByLabel(last + " verplaatsen", { exact: true }).click()
  await board.getByRole("button", { name: "Omhoog", exact: true }).click()
  await expect(titles).toHaveText([last, first])
  await board.getByText("Wis filters").click()
  await expect(titles).toHaveText([
    "Algemene projectopvolging",
    last,
    "Tussenruimte",
    first,
  ])
  await expect(topic(first).getByLabel("Topic uitklappen")).toBeVisible()
  await board.getByLabel("Vastzetten " + first).click()
  await board
    .getByLabel(last + " verplaatsen", { exact: true })
    .dragTo(topic(first).locator(".topic-line-head"))
  await expect(board.getByLabel("Vastzetten " + last)).toHaveAttribute(
    "aria-pressed",
    "false",
  )
  await expect(topic(first).getByLabel("Topic uitklappen")).toBeVisible()
  await board.getByRole("button", { name: "Vastgezet", exact: true }).click()
  await expect(titles).toHaveText([first])
  await board.getByText("Wis filters").click()
  const bytes = await download(page)
  await page.reload()
  await open(page, bytes)
  await journal()
  await expect(titles).toHaveText([
    "Algemene projectopvolging",
    first,
    last,
    "Tussenruimte",
  ])
  await expect(board.getByLabel("Losmaken " + first)).toBeVisible()
})

test("Een bijdrage verplaatsen naar een ingeklapt topic en terug op telefoon", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const { journal } = await start(page)
  const board = page.locator(".journal-board")
  const general = board.locator(".journal-topic").first()
  for (const title of ["Tuin", "Inkom", "Keuken", "Dak café"]) {
    await board
      .getByRole("button", { name: "+ Nieuw topic", exact: true })
      .click()
    await board.getByLabel("Titel nieuw topic").fill(title)
    await board.getByLabel("Titel nieuw topic").press("Enter")
  }
  const target = board.locator(".pj-open").filter({ hasText: "Dak café" })
  await board.locator(".pj-open").first().click()
  const handle = general.getByLabel("Werfafspraken verplaatsen")
  await handle.click()
  await general.getByLabel("Bestemming zoeken").fill("cafe dak")
  const picker = general.getByLabel("Verplaatsen naar")
  await expect(picker.locator("option")).toHaveCount(2)
  await picker.selectOption({ index: 1 })
  await expect(target).toBeHidden()
  await expect(target.getByText("Werfafspraken", { exact: true })).toBeHidden()
  await expect(general.getByText("Werfafspraken", { exact: true })).toHaveCount(
    0,
  )
  await board.getByText("Ongedaan maken").click()
  await expect(
    general.getByText("Werfafspraken", { exact: true }),
  ).toBeVisible()
  await handle.click()
  await general.getByLabel("Bestemming zoeken").fill("dak")
  await picker.selectOption({ index: 1 })
  await board.getByLabel("Terug naar projectjournaal").click()
  await target.click()
  await expect(
    general.getByText("Werfafspraken", { exact: true }),
  ).toBeVisible()
  const bytes = await download(page)
  await page.reload()
  await open(page, bytes)
  await journal()
  await target.click()
  await expect(
    general.getByText("Werfafspraken", { exact: true }),
  ).toBeVisible()
  await expect(board.getByText("Werfafspraken", { exact: true })).toHaveCount(1)
})

test("Mobiel journaal houdt de plus, het concept, de actie en de tijdlijn bij het juiste topic", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 780 })
  const { journal } = await start(page)
  const plus = page.locator(".phone-add")
  const rows = page.locator(".pj-open")
  await expect(rows.first()).toContainText("T-000")
  await page.getByText("Laatste bijdrage tonen").click()
  await expect(rows.nth(1).locator(".pj-preview")).toBeVisible()
  await rows.nth(1).click()
  const back = page.getByLabel("Terug naar projectjournaal")
  await expect(page.getByLabel("Foto toevoegen")).toBeVisible()
  await plus.click()
  const field = page.getByLabel("Nieuwe bijdrage aan Tijdelijke toegang")
  await expect(field).toBeFocused()
  await field.fill("Afsluiting nakijken")
  await page.getByLabel("Vorig topic").click()
  await expect(page.locator(".pj-detail textarea").first()).toHaveValue("")
  await page.getByLabel("Volgend topic").click()
  await expect(field).toHaveValue("Afsluiting nakijken")
  await page.getByLabel("Actie kiezen", { exact: true }).click()
  await page.getByLabel("Bijdrage toevoegen").click()
  const check = page.getByLabel("Afvinken · Afsluiting nakijken")
  await expect(check).toBeVisible()
  await check.check({ trial: true })
  await check.click()
  await expect(check).toHaveCount(0)
  await page.locator(".board-undo button").click()
  await expect(check).toBeVisible()
  await back.click()
  await expect(rows.nth(1).locator(".pj-preview")).toContainText(
    "Afsluiting nakijken",
  )
  await page.locator(".pj-tabs").getByText("Tijdlijn").click()
  const filter = page.getByLabel("Tijdlijn filteren")
  await filter.selectOption("action")
  await expect(page.locator('.pj-event:not([data-kind="action"])')).toHaveCount(
    0,
  )
  await page
    .locator(".pj-event button")
    .filter({ hasText: "Afsluiting nakijken" })
    .click()
  await expect(page.locator(".entry-wrap.is-source")).toContainText(
    "Afsluiting nakijken",
  )
  await back.click()
  await expect(filter).toHaveValue("action")
  await filter.selectOption("")
  await plus.click()
  const sheet = page.locator(".phone-create")
  await sheet.getByLabel("Bijdrage aan topic").selectOption({ index: 1 })
  await sheet
    .getByLabel("Nieuwe bijdrage aan Tijdelijke toegang")
    .fill("Controle op de werf")
  await sheet.getByLabel("Bijdrage toevoegen").click()
  await expect(sheet).toContainText("Bijdrage toegevoegd")
  await page.keyboard.press("Escape")
  const added = page
    .locator(".pj-event")
    .filter({ hasText: "Controle op de werf" })
  await expect(added).toContainText("Tijdelijke toegang")
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320)
  await page.locator(".phone-nav").getByText("Mijn werk").click()
  await journal()
  await expect(added).toHaveCount(1)
})
test("Projecten op telefoon behoudt favorieten en opent een nieuwe actie of project in context", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await start(page)
  const projects = page.locator(".phone-nav").getByText("Projecten")
  await projects.click()
  await page.locator(".pp-star").first().click()
  const tabs = page.locator(".pp-tabs")
  await tabs.getByText("Favorieten").click()
  const row = page.locator(".pp-row .mobile-row")
  await expect(row).toHaveCount(1)
  await row.click()
  await expect(page.locator(".pj-open").first()).toBeVisible()
  await page.getByLabel("Terug naar portfolio").click()
  await expect(tabs.getByText("Favorieten")).toHaveAttribute(
    "aria-pressed",
    "true",
  )
  await tabs.getByText("Recent").click()
  await expect(row.first()).toContainText("PRJ-001")
  await row.first().click()
  await page
    .locator(".project-dossier-header__tabs")
    .getByText("Acties")
    .click()
  await page.locator(".phone-add").click()
  const panel = page.locator(".action-panel")
  await expect(panel).toBeVisible()
  await panel.locator("[name=title]").fill("Controle van de werf")
  await panel
    .locator("[name=ownerActorId]")
    .selectOption({ label: "Testcoördinator" })
  await panel.getByText("Actie opslaan").click()
  await expect(page).toHaveURL(/projects\/[^/]+\/actions/)
  await expect(
    page.getByText("Controle van de werf", { exact: true }).first(),
  ).toBeVisible()
  await projects.click()
  await page.locator(".phone-add").click()
  await expect(page).toHaveURL(/projects\/new/)
})
test("Lang indrukken selecteert en naar links vegen opent de projecteigenschappen", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await start(page)
  await page.locator(".phone-nav").getByText("Projecten").click()
  const row = page.locator(".pp-row .mobile-row").first()
  await row.click({ delay: 620 })
  await expect(page.getByLabel("PRJ-001 selecteren")).toBeChecked()
  await page.locator(".pp-tabs").getByText("Klaar").click()
  const box = (await row.boundingBox())!
  const x = box.x + box.width - 10,
    y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x - 100, y, { steps: 5 })
  await page.mouse.up()
  await expect(page.locator(".project-inspector")).toBeVisible()
  await expect(page).toHaveURL(/portfolio/)
})
