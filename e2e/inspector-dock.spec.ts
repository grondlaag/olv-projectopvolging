import { readFile } from "node:fs/promises"
import { randomUUID } from "node:crypto"
import { expect, test } from "@playwright/test"
import { chooseJson } from "./choose-json"

test("Eigenschappen volgen de selectie met behoud van werkruimte", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1400, height: 840 })
  await page.goto("/#/portfolio")
  const chooser = await chooseJson(page)
  await chooser.setFiles("src/tests/fixtures/json/small-valid.json")
  await page.getByRole("button", { name: "Bestand openen" }).click()
  await page.getByRole("link", { name: "Portfolio", exact: true }).click()
  await page.locator(".code-link").first().click()
  const bar = page.locator(".dock-controls")
  const panel = page.locator(".project-inspector")
  await expect(panel).toBeVisible()
  await bar.getByRole("separator").press("ArrowLeft")
  await expect(page.locator(".app-shell__body")).toHaveCSS(
    "margin-right",
    "360px",
  )
  const title = panel.locator('[name="title"]')
  const original = await title.inputValue()
  await title.fill("Proef")
  await title.press("Tab")
  await expect(panel.getByText("Wijziging ongedaan maken")).toBeVisible()
  await panel.getByText("Wijziging ongedaan maken").click()
  await expect(title).toHaveValue(original)
  await bar.getByText("Vastzetten").click()
  await panel.getByRole("button", { name: "Paneel sluiten" }).click()
  await expect(page.locator(".dock-empty")).toBeVisible()
  await bar.getByText("Losmaken").click()
  await expect(bar).toBeHidden()
  await page.getByLabel("PRJ-001 selecteren", { exact: true }).check()
  await page.getByLabel("PRJ-002 selecteren", { exact: true }).check()
  const selected = page.locator(".selection-panel")
  await expect(selected).toContainText("2 geselecteerd")
  await page.setViewportSize({ width: 390, height: 800 })
  await expect(selected).toBeVisible()
  await bar.getByText("Groter").click()
  await bar.getByLabel("Eigenschappen inklappen").click()
  await expect(selected).toBeHidden()
  await page.getByLabel("Eigenschappen tonen").click()
  await selected.getByText("Selectie opheffen").click()
  await expect(bar).toBeHidden()
})

test("vastgezet paneel op elke werkruimte, Nieuw blijft bereikbaar en Escape sluit alleen het menu", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1100, height: 740 })
  await page.goto("/#/dashboard")
  const chooser = await chooseJson(page)
  await chooser.setFiles("src/tests/fixtures/json/small-valid.json")
  await page.getByRole("button", { name: "Bestand openen" }).click()
  const toggle = page.locator(".dock-toggle")
  await toggle.click()
  const bar = page.locator(".dock-controls")
  await bar.getByText("Vastzetten").click()
  for (const path of [
    "portfolio",
    "actions",
    "planning",
    "settings",
    "dashboard",
    "meetings",
  ]) {
    await page.evaluate((path) => {
      location.hash = "#/" + path
    }, path)
    await expect(page).toHaveURL(new RegExp("#/" + path))
    await expect(page.locator(".dock-empty")).toBeVisible()
    await expect(toggle).toHaveAttribute("aria-expanded", "true")
  }
  for (const width of [320, 390, 768, 1100]) {
    await page.setViewportSize({ width, height: 740 })
    const title = page.getByRole("heading", {
      name: "Overleg",
      level: 1,
      exact: true,
    })
    await expect(title).toBeVisible()
    await expect
      .poll(() => title.evaluate((h) => h.clientWidth >= h.scrollWidth))
      .toBe(true)
    await expect(toggle).toBeVisible()
  }
  await page.getByRole("button", { name: "Nieuw", exact: true }).click()
  const menu = page.getByRole("menuitem", { name: /Nieuw overlegmoment/ })
  await expect(menu).toBeVisible()
  expect(
    await menu.evaluate((el) => {
      const box = el.getBoundingClientRect()
      return el.contains(
        document.elementFromPoint(box.right - 6, box.y + box.height / 2),
      )
    }),
  ).toBe(true)
  await page.keyboard.press("Escape")
  await expect(menu).toBeHidden()
  await expect(bar).toBeVisible()
  await bar.getByText("Groter").click()
  await expect(page.locator(".app-shell")).toHaveAttribute("data-dock", "full")
  await bar.getByText("Kleiner").click()
  await toggle.click()
  await expect(bar).toBeHidden()
  const nav = page.locator(".main-navigation")
  if ((await nav.getAttribute("data-collapsed")) === "false")
    await nav.locator(".main-navigation__toggle").click()
  const rail = page.locator(".dock-rail")
  await expect(rail).toHaveCSS("width", "40px")
  await expect(nav).toHaveCSS("width", "40px")
  await expect(page.locator(".app-shell__body")).toHaveCSS(
    "margin-right",
    "40px",
  )
  const left = await nav.locator(".main-navigation__toggle svg").boundingBox()
  const right = await rail.locator("svg").boundingBox()
  expect(Math.abs(left!.y - right!.y)).toBeLessThanOrEqual(1)
})
test("mobiel paneel bewaart invoer bij inklappen en wisselt terug na nieuwe actor", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 775 })
  await page.goto("/#/portfolio")
  const chooser = await chooseJson(page)
  await chooser.setFiles("src/tests/fixtures/json/small-valid.json")
  await page.getByRole("button", { name: "Bestand openen" }).click()
  await page.evaluate(() => {
    location.hash =
      "#/portfolio?record=project:50000000-0000-4000-8000-000000000001"
  })
  const project = page.locator(".project-inspector")
  await expect(project).toBeVisible()
  await expect(page.locator(".app-shell")).toHaveAttribute("data-dock", "full")
  const title = project.locator("input[name=title]")
  await title.fill("Lopende invoer")
  await page.locator(".dock-toggle").click()
  await expect(project).toBeHidden()
  await page.locator(".dock-toggle").click()
  await expect(title).toHaveValue("Lopende invoer")
  await project.getByRole("button", { name: /Nieuwe actor/ }).click()
  await expect(page.locator(".project-inline-panel")).toBeVisible()
  await expect(project).toBeHidden()
  await page.getByLabel("Actorpaneel sluiten").click()
  await page.setViewportSize({ width: 1280, height: 720 })
  await expect(page.locator(".app-shell")).toHaveAttribute("data-dock", "open")
  await page.setViewportSize({ width: 1, height: 1 })
  await expect(page.locator(".app-shell")).toHaveAttribute("data-dock", "open")
  await page.setViewportSize({ width: 390, height: 775 })
  await expect(page.locator(".app-shell")).toHaveAttribute(
    "data-dock",
    "closed",
  )
  await page.locator(".dock-toggle").click()
  await expect(title).toHaveValue("Lopende invoer")
})

test("lang journaal volgt rij, herselectie en T-000 zonder een open vraag te verliezen", async ({
  page,
}) => {
  const data = JSON.parse(
    await readFile("src/tests/fixtures/json/small-valid.json", "utf8"),
  )
  const r = data.records
  const topic = r.topics[0]
  for (let n = 0; n <= 60; n++)
    r.updates.push({
      audit: topic.audit,
      id: randomUUID(),
      type: "Update",
      date: "2026-01-15",
      authorActorId: r.actors[0].id,
      objectType: n ? "Topic" : "Project",
      objectId: n ? topic.id : topic.projectId,
      text: "Bijdrage nummer " + n,
    })
  await page.setViewportSize({ width: 1320, height: 660 })
  await page.goto("/#/dashboard")
  const chooser = await chooseJson(page)
  await chooser.setFiles({
    name: "journaal.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(data)),
  })
  await page.getByLabel("Werken als").selectOption({ label: "Testcoördinator" })
  await page.getByRole("button", { name: "Bestand openen" }).click()
  await page.evaluate((id) => {
    location.hash = "#/projects/" + id + "/journal"
  }, topic.projectId)
  const panel = page.locator(".journal-properties")
  const entries = page.locator(".journal-entry")
  await expect(entries).toHaveCount(61)
  const last = entries.last()
  const next = entries.nth(57)
  const text = panel.getByRole("textbox", { name: "Inhoud", exact: true })
  await last.click()
  await expect(last).toBeInViewport()
  await expect(last).toHaveAttribute("aria-pressed", "true")
  await expect(panel).toBeHidden()
  await page.getByLabel("Eigenschappen tonen").click()
  await expect(text).toHaveValue((await last.getAttribute("aria-label"))!)
  await expect(
    panel.locator(".side-panel__header strong, .side-panel__header button"),
  ).toHaveCount(0)
  const top = (await panel.boundingBox())!.y
  await page.getByLabel("Eigenschappen inklappen").click()
  await expect(page.locator(".dock-rail")).toBeVisible()
  await expect(page.locator(".app-header .dock-toggle")).toHaveCount(0)
  await expect(panel).toBeHidden()
  await last.click()
  for (let n = 0; n < 10; n++) {
    const row = entries.nth(59 - n)
    await row.click()
    await expect(row).toHaveAttribute("aria-pressed", "true")
    await expect(panel).toBeHidden()
  }
  await last.locator(".markdown-content").dblclick()
  const editor = last.getByLabel("Inhoud bewerken", { exact: true })
  await expect(editor).toBeFocused()
  await editor.press("Escape")
  await last.press("F2")
  await expect(editor).toBeFocused()
  await editor.press("Escape")
  await expect(panel).toBeHidden()
  await page.getByLabel("Eigenschappen tonen").click()
  await expect(text).toHaveValue((await last.getAttribute("aria-label"))!)
  await next.press("Space")
  await expect(text).toHaveValue((await next.getAttribute("aria-label"))!)
  await expect(next).toHaveAttribute("aria-pressed", "true")
  expect((await panel.boundingBox())!.y).toBe(top)
  const header = page
    .locator(".journal-topic__header")
    .filter({ hasText: topic.title })
  await header.click()
  const question = panel.getByLabel("Nieuwe beslissingsvraag")
  await question.fill("Akkoord met dit voorstel?")
  await page.getByLabel("Eigenschappen inklappen").click()
  await last.click()
  const warning = page.getByRole("alertdialog")
  await expect(warning).toHaveCount(1)
  await warning.getByText("Verder bewerken").click()
  await header.click()
  await page.getByLabel("Eigenschappen tonen").click()
  await expect(question).toHaveValue("Akkoord met dit voorstel?")
  const general = page.getByRole("button", {
    name: "Bijdrage nummer 0",
    exact: true,
  })
  await general.click()
  await warning.getByText("Invoer verwerpen").click()
  await expect(panel).toContainText("T-000")
  await expect(text).toHaveValue("Bijdrage nummer 0")
  await text.fill("Algemene bijdrage")
  await text.press("Control+Enter")
  await expect(
    page.getByRole("button", { name: "Algemene bijdrage", exact: true }),
  ).toBeVisible()
  await last.click()
  await expect(text).toHaveValue((await last.getAttribute("aria-label"))!)
})

test("bestandsvelden blijven onder elkaar bij een smalle fiche en op telefoon", async ({
  page,
}) => {
  await page.goto("/#/portfolio")
  const chooser = await chooseJson(page)
  await chooser.setFiles("src/tests/fixtures/json/small-valid.json")
  await page.getByRole("button", { name: "Bestand openen" }).click()
  await page.evaluate(() => {
    location.hash =
      "#/portfolio?record=file:50000000-0000-4000-8000-000000000001"
  })
  const form = page.locator(".evidence-form")
  await expect(form).toBeVisible()
  await page.getByRole("separator", { name: "Paneelbreedte" }).press("Home")
  await form.getByLabel("Titel of bestandsnaam").fill("Conceptschets")
  await form
    .getByLabel("Externe link of bestandspad")
    .fill("https://example.invalid/tekening.pdf")
  await form.getByLabel("Datum").fill("2026-01-19")
  const notes = "Een zeer lange toelichting. ".repeat(45)
  await form.getByLabel("Notities").fill(notes)
  for (const width of [1280, 390, 320]) {
    await page.setViewportSize({ width, height: 710 })
    if (width === 390) await page.getByLabel("Eigenschappen tonen").click()
    await expect(form).toBeVisible()
    const fields = await form
      .locator("label > input,label > textarea")
      .evaluateAll((els) =>
        els.map((el) => {
          const { x, right, top, bottom } = el.getBoundingClientRect()
          return { x, right, top, bottom }
        }),
      )
    expect(fields).toHaveLength(5)
    fields.forEach((f, i) => {
      expect(f.x).toBeGreaterThanOrEqual(0)
      expect(f.right).toBeLessThanOrEqual(width)
      if (i) expect(f.top).toBeGreaterThan(fields[i - 1]!.bottom)
    })
    expect(fields[4]!.bottom - fields[4]!.top).toBeGreaterThan(65)
  }
  await form.getByText("Verwijzing opslaan").click()
  await page.getByText("Nieuwe versie of correctie").click()
  await expect(form.getByLabel("Datum")).toHaveValue("2026-01-19")
  await expect(form.getByLabel("Notities")).toHaveValue(notes)
})

test("Een geopend paneel volgt de projectcel zonder de focus te verplaatsen", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1400, height: 840 })
  await page.goto("/#/portfolio")
  const chooser = await chooseJson(page)
  await chooser.setFiles("src/tests/fixtures/json/small-valid.json")
  await page.getByRole("button", { name: "Bestand openen" }).click()
  await page.getByRole("link", { name: "Portfolio", exact: true }).click()
  const rows = page.locator(".portfolio-row--project")
  const cell = rows.first().locator("td[data-col=site]")
  const next = rows.nth(1).locator("td[data-col=site]")
  const panel = page.locator(".project-inspector")
  const title = panel.locator("[name=title]")
  await cell.click()
  await expect(panel).toBeHidden()
  await page.locator(".dock-toggle").click()
  await expect(title).toHaveValue("Synthetisch renovatieproject")
  await cell.click()
  await page.keyboard.press("ArrowDown")
  await expect(title).toHaveValue("Synthetisch beleidsproject")
  await expect(next).toBeFocused()
  await page.locator(".dock-toggle").click()
  await cell.click()
  await expect(panel).toBeHidden()
  await page.locator(".dock-toggle").click()
  await expect(title).toHaveValue("Synthetisch renovatieproject")
  await next.click()
  await expect(title).toHaveValue("Synthetisch beleidsproject")
})
