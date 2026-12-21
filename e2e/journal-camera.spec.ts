import { chooseJson } from "./choose-json"
import { test, expect, type Page } from "@playwright/test"
import { readFile } from "node:fs/promises"

test("foto, invoegpositie, vastzetten en verplaatsen blijven bewaard", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await simulateCamera(page)
  const base = JSON.parse(
    await readFile("src/tests/fixtures/json/small-valid.json", "utf8"),
  )
  const hash = "/projects/" + base.records.projects[0].id
  await page.goto("/#/dashboard")
  async function load(buffer: Buffer) {
    if (await page.getByLabel("Bestandsmenu").isVisible())
      await page.getByLabel("Bestandsmenu").click()
    const chooser1 = await chooseJson(page)
    const dialog = page.getByRole("dialog", { name: "JSON-gegevensbestand" })
    await chooser1.setFiles({
      name: "demo.json",
      mimeType: "application/json",
      buffer,
    })
    await dialog
      .getByLabel("Werken als")
      .selectOption({ label: "Testcoördinator" })
    await dialog.getByRole("button", { name: "Bestand openen" }).click()
    await expect(dialog).toBeHidden()
    await page.evaluate((h) => {
      location.hash = h
    }, hash)
    await expect(page.locator(".journal-board")).toBeVisible()
  }
  await load(Buffer.from(JSON.stringify(base)))
  const index = page.locator(".pj-open")
  const back = page.getByLabel("Terug naar projectjournaal")
  await index.first().click()
  const topics = page.locator(".journal-topic")
  const general = topics.first()
  const input = general.locator("textarea").first()
  await input.fill("Detail inkom")
  await general.getByLabel("Foto toevoegen").click()
  await page.getByRole("button", { name: "Camera starten" }).click()
  await page.getByRole("button", { name: "Foto maken" }).click()
  await expect(general.getByAltText("Gekozen foto")).toBeVisible()
  await expect(page.locator("body")).toHaveAttribute("data-stopped", "yes")
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390)
  await input.press("Control+Enter")
  await expect(general.locator(".photo-link img")).toBeVisible()
  await back.click()
  await page.getByRole("button", { name: /Ordenen/ }).click()
  await page
    .getByRole("button", { name: "Nieuw topic vóór Tijdelijke toegang" })
    .click()
  await page.getByLabel("Titel nieuw topic").fill("Buitendeuren")
  await page.getByLabel("Titel nieuw topic").press("Enter")
  await expect(index.nth(1)).toContainText("Buitendeuren")
  await page.getByRole("button", { name: "Klaar", exact: true }).click()
  await page.getByLabel("Vastzetten Tijdelijke toegang").click()
  await expect(index.nth(1)).toContainText("Tijdelijke toegang")
  await index.first().click()
  await general.getByLabel("Detail inkom verplaatsen").click()
  await page
    .getByLabel("Verplaatsen naar")
    .selectOption({ label: "Buitendeuren" })
  await expect(general.locator(".photo-link img")).toBeHidden()
  await back.click()
  await index.nth(2).click()
  await expect(general.locator(".photo-link img")).toBeVisible()
  await page.getByRole("button", { name: "Ongedaan maken" }).click()
  await back.click()
  await index.first().click()
  await expect(general.locator(".photo-link img")).toBeVisible()
  await page.setViewportSize({ width: 1400, height: 1000 })
  const head = topics.nth(1).locator(".topic-line-head")
  await page.mouse.move(1, 1)
  const keys = [".topic-status", ".journal-calendar", ".pin-key", ".drag-key"]
  for (const key of keys)
    await expect(head.locator(key)).toHaveCSS("opacity", "1")
  await general
    .getByLabel("Detail inkom verplaatsen")
    .dragTo(topics.nth(2).locator("header"))
  await expect(topics.nth(2).locator(".photo-link img")).toBeVisible()
  const download = page.waitForEvent("download")
  await page.keyboard.press("Control+s")
  const bytes = await readFile(await (await download).path())
  const records = JSON.parse(bytes.toString()).records
  const photo = records.evidence.find(
    (e: { type: string }) => e.type === "JournalPhoto",
  )
  expect(photo.description).toMatch(/^data:image\/jpeg;base64,/)
  expect(
    records.updates.find((u: { id: string }) => u.id === photo.objectId).text,
  ).toBe("Detail inkom")
  await load(bytes)
  await expect(
    topics.nth(1).getByLabel("Losmaken Tijdelijke toegang"),
  ).toBeVisible()
  await expect(topics.nth(2).locator(".photo-link img")).toBeVisible()
  await page.getByLabel("Losmaken Tijdelijke toegang").click()
  await page.mouse.move(1, 1)
  await expect(head.locator(".pin-key")).toHaveCSS("opacity", "1")
  const grip = page.getByLabel("Buitendeuren verplaatsen", { exact: true })
  await grip.dragTo(head)
  await expect(topics.nth(1)).toContainText("Buitendeuren")
  await grip.dragTo(topics.nth(2).locator(".topic-line-head"))
  await expect(topics.nth(2)).toContainText("Buitendeuren")
  await grip.dragTo(page.getByLabel("Nieuw topic vóór Tijdelijke toegang"))
  await expect(topics.nth(1)).toContainText("Buitendeuren")
  const reordered = page.waitForEvent("download")
  await page.keyboard.press("Control+s")
  await load(await readFile(await (await reordered).path()))
  await expect(topics.nth(1)).toContainText("Buitendeuren")
  await expect(topics.nth(1).locator(".photo-link img")).toBeVisible()
  await expect(topics.nth(2)).toContainText("Tijdelijke toegang")
})

async function simulateCamera(page: Page) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: async () => {
          const canvas = document.createElement("canvas")
          canvas.width = 640
          canvas.height = 480
          const pen = canvas.getContext("2d")!
          const media = canvas.captureStream(10)
          const timer = setInterval(() => {
            if (!media.active) {
              clearInterval(timer)
              document.body.dataset.stopped = "yes"
              return
            }
            pen.fillStyle = "#c8dfe2"
            pen.fillRect(0, 0, 640, 480)
            pen.fillStyle = "#506274"
            pen.fillRect(150, 100, 340, 380)
          }, 60)
          return media
        },
      },
    })
  })
}

test("live overleg · algemeen, navigatie, camera en terugkeer naar project", async ({
  page,
}) => {
  await simulateCamera(page)
  const base = JSON.parse(
    await readFile("src/tests/fixtures/json/small-valid.json", "utf8"),
  )
  const r = base.records
  const project = r.projects[0],
    topic = r.topics[0],
    audit = project.audit
  const meetingId = "da500000-0000-4000-8000-000000000001"
  const date = "2026-10-19"
  r.meetings.push({
    id: meetingId,
    scopeType: "Portfolio",
    title: "Bouwoverleg",
    type: "Bouwoverleg",
    date,
    status: "Concept",
    chairActorId: r.actors[0].id,
    audit,
  })
  for (const [index, source] of [project, topic].entries()) {
    r.agendaItems.push({
      id: "da500000-0000-4000-8000-00000000001" + index,
      meetingId,
      objectType: index ? "Topic" : "Project",
      objectId: source.id,
      title: source.title,
      order: index + 1,
      discussionStatus: "Te bespreken",
      audit,
    })
  }
  await page.goto("/#/dashboard")
  async function load(buffer: Buffer) {
    if (await page.getByLabel("Bestandsmenu").isVisible())
      await page.getByLabel("Bestandsmenu").click()
    const chooser2 = await chooseJson(page)
    const dialog = page.getByRole("dialog", { name: "JSON-gegevensbestand" })
    await chooser2.setFiles({
      name: "overleg.json",
      mimeType: "application/json",
      buffer,
    })
    await expect(dialog.getByText("Geen blokkerende fouten")).toBeVisible()
    await dialog
      .getByLabel("Werken als")
      .selectOption({ label: "Testcoördinator" })
    await dialog.getByRole("button", { name: "Bestand openen" }).click()
    await expect(dialog).toBeHidden()
  }
  await load(Buffer.from(JSON.stringify(base)))
  await page.goto(
    new URL("#/meetings/" + meetingId + "?modus=process", page.url()).href,
  )
  await page.setViewportSize({ width: 390, height: 844 })
  const general = page.locator(".general-live")
  const input = general.locator("textarea").first()
  await input.fill("Plaatsbezoek inkom")
  await page.getByRole("button", { name: /^Verslag \d/ }).click()
  await page.getByRole("button", { name: "Verder bewerken" }).click()
  await expect(input).toHaveValue("Plaatsbezoek inkom")
  await general.getByLabel("Foto toevoegen").click()
  await page.getByRole("button", { name: "Camera starten" }).click()
  await page.getByRole("button", { name: "Foto maken" }).click()
  await expect(general.getByAltText("Gekozen foto")).toBeVisible()
  await page.reload()
  await page.getByRole("button", { name: "Herstellen", exact: true }).click()
  await page.getByRole("button", { name: "Sessie herstellen" }).click()
  await expect(input).toHaveValue("Plaatsbezoek inkom")
  await expect(general.getByAltText("Gekozen foto")).toBeVisible()
  await expect(general.locator(".composer-draft")).toHaveText("Klad · lokaal")
  await input.press("Control+Enter")
  await expect(general.locator(".photo-link img")).toBeVisible()
  await general.getByLabel("Soort bijdrage").click()
  await general.getByRole("menuitem", { name: "Actie", exact: true }).click()
  await general.getByLabel("Tegen").fill("2026-10-30")
  await input.fill("Afstemmen met aannemer")
  await input.press("Enter")
  await input.fill("/v Opstelling goedkeuren?")
  await input.press("Enter")
  await expect(
    general.getByText("Opstelling goedkeuren?", { exact: true }),
  ).toBeVisible()
  await expect(page.locator(".meeting-journal-point")).toHaveCount(1)
  await expect(page.locator(".meeting-journal-point").nth(1)).toBeHidden()
  await page.getByLabel("Volgend agendapunt").click()
  await expect(page.locator(".meeting-journal-point")).toBeFocused()
  await page.keyboard.press("Alt+ArrowUp")
  await expect(page.locator(".meeting-journal-point").first()).toBeFocused()
  await expect(general).toBeVisible()
  await input.fill("/b Inkom blijft bereikbaar")
  await input.press("Enter")
  await expect(
    general.getByText("Inkom blijft bereikbaar", { exact: true }),
  ).toBeVisible()
  await general.getByText("Vraag afhandelen").first().click()
  await general.getByPlaceholder("Wat is afgesproken?").fill("Ja, akkoord")
  await general.getByRole("button", { name: "Vraag afronden" }).click()
  await expect(general.getByText("Ja, akkoord", { exact: true })).toBeVisible()
  await page.locator(".mc-nav").getByText("Meer").click()
  await page.getByText("＋ Snel invoegen").click()
  await page.getByRole("button", { name: "Vrij punt", exact: true }).click()
  await page.getByLabel("Onderwerp", { exact: true }).fill("Los aandachtspunt")
  await page.getByRole("button", { name: "Invoegen", exact: true }).click()
  await expect(
    page.getByRole("link", { name: /P-000 · Algemeen/ }),
  ).toHaveAttribute("href", /journal\?topicId=/)
  await expect(page.locator(".mc-focus")).toContainText("P-000")
  await page.locator(".mc-nav").getByText("Meer").click()
  await page.getByRole("button", { name: "Conceptverslag opbouwen" }).click()
  const report = page.locator(".meeting-report-stream")
  await expect(report).toContainText("Inkom blijft bereikbaar")
  await expect(report).toContainText("Opstelling goedkeuren?")
  await expect(report).toContainText("2026-10-30")
  await expect(report.locator("img")).toHaveCount(0)
  await page.setViewportSize({ width: 1400, height: 950 })
  const download = page.waitForEvent("download")
  await page.keyboard.press("Control+s")
  const bytes = await readFile(await (await download).path())
  const saved = JSON.parse(bytes.toString()).records
  expect(
    saved.actions.find(
      (a: { title: string }) => a.title === "Afstemmen met aannemer",
    ),
  ).toMatchObject({
    objectId: project.id,
    objectType: "Project",
    sourceMeetingId: meetingId,
    deadline: "2026-10-30",
  })
  expect(
    saved.updates.find(
      (a: { text: string }) => a.text === "Plaatsbezoek inkom",
    ),
  ).toMatchObject({
    objectId: project.id,
    objectType: "Project",
    date,
    meetingId,
  })
  expect(saved.topics).toHaveLength(r.topics.length + 1)
  await load(bytes)
  await page.goto(new URL("#/projects/" + project.id, page.url()).href)
  const first = page.locator(".journal-board .journal-topic").first()
  await expect(first).toContainText("T-000")
  await expect(first).toContainText("Inkom blijft bereikbaar")
  await expect(first.locator(".photo-link img")).toBeVisible()
})
