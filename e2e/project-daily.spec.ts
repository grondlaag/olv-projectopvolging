import { chooseJson } from "./choose-json"
import { expect, test } from "@playwright/test"
import { readFile } from "node:fs/promises"
import { randomUUID } from "node:crypto"

test("van gefilterd portfolio naar project en terug met behoud van acties en beslissingen", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const file = JSON.parse(
    await readFile("src/tests/fixtures/json/small-valid.json", "utf8"),
  )
  const r = file.records,
    base = r.projects[0],
    actor = r.actors[0]
  actor.displayName = "L. Van Damme"
  r.actors.push(
    ...["S. Janssen", "M. De Smet"].map((displayName, i) => ({
      ...actor,
      id: randomUUID(),
      displayName,
      email: "team" + i + "@example.test",
    })),
  )
  r.clusters[0].title = "Zorginfrastructuur"
  const subject = r.topics[0]
  subject.title = "Toegankelijkheid"
  const names = ["Technieken", "Buitenschrijnwerk", "Inrichting"]
  names.forEach((title, i) =>
    r.topics.push({
      ...subject,
      id: randomUUID(),
      code: "T-00" + (i + 2),
      title,
      order: i + 2,
    }),
  )
  for (let i = 1; i <= 64; i++)
    r.projects[i - 1] = {
      ...base,
      code: "P-" + String(i).padStart(3, "0"),
      id: i === 43 ? base.id : randomUUID(),
      title: i === 43 ? "Renovatie dagcentrum" : "Campuswerken " + i,
      site: i % 2 ? "Noord" : "Zuid",
      phase: "Werfopvolging",
      progressPercent: 45,
    }
  const tasks = [
    "Levertermijn automatische deuren bevestigen",
    "Detail inkom afstemmen",
    "Kleurstaal vloerbekleding beoordelen",
    "Planning elektriciteit opvragen",
    "Definitief plan onthaal bezorgen",
    "Technische fiches controleren",
    "Uitvoeringsvolgorde afstemmen",
    "Stalen raamprofielen opvragen",
    "Meubellijst actualiseren",
    "Toegangscontrole testen",
  ]
  tasks.forEach((title, i) =>
    r.actions.push({
      id: randomUUID(),
      audit: base.audit,
      title,
      code: "A-" + (100 + i),
      status: ["Bezig", "Open", "Wacht op derde"][i % 3],
      priority: i % 4 ? "Normaal" : "Hoog",
      objectType: i % 3 ? "Topic" : "Project",
      objectId: i % 3 ? r.topics[i % 4].id : base.id,
      ownerActorId: r.actors[i % 3].id,
      ...(i < 7
        ? { deadline: i === 0 ? "2026-01-01" : "2027-01-" + (10 + i) }
        : {}),
    }),
  )
  await page.goto("/#/dashboard")
  const chooser1 = await chooseJson(page)
  await chooser1.setFiles({
    name: "demo.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(file)),
  })
  await page.getByLabel("Werken als").selectOption({ label: actor.displayName })
  await page.getByRole("button", { name: "Bestand openen" }).click()
  await page.getByRole("link", { name: "Portfolio", exact: true }).click()
  await page.getByLabel("Zoekterm").fill("Noord")
  await expect(page.locator(".code-link")).toHaveCount(32)
  const list = page.locator(".sheet-scroll")
  await list.evaluate((el) => (el.scrollTop = 88))
  const top = await list.evaluate((el) => el.scrollTop)
  expect(top).toBeGreaterThan(0)
  await page.locator(".code-link").filter({ hasText: "P-043" }).click()
  await page.getByText("Open volledig dossier").click()
  await page.getByLabel("Volgend project").click()
  await expect(page.locator("h1").first()).toHaveText("Campuswerken 45")
  await page.keyboard.press("Alt+ArrowLeft")
  await expect(page.locator("h1").first()).toHaveText("Renovatie dagcentrum")
  const entry = page.getByRole("form", { name: "Projectinvoer" })
  async function add(type: string, content: string) {
    await page
      .getByRole("button", { name: "＋ Nieuwe bijdrage", exact: true })
      .click()
    await entry.getByLabel("Type invoer").selectOption(type)
    await entry.getByLabel("Inhoud").fill(content)
  }
  async function save() {
    await entry.getByLabel("Inhoud").press("Control+Enter")
    await expect(entry).toHaveCount(0)
  }
  const baseTopic = page.locator(".journal-topic").first()
  const input = baseTopic.locator(".journal-composer textarea")
  await input.fill(
    "Binnenafwerking gestart. De toegang tot het dagcentrum blijft tijdens de werken open.",
  )
  await baseTopic.getByLabel("Actuele stand bijwerken").check()
  await input.press("Control+Enter")
  await input.fill("Goedkeuring alternatieve vloerafwerking")
  await baseTopic.getByLabel("Soort bijdrage").click()
  await baseTopic.getByRole("menuitem", { name: "Beslissing nodig" }).click()
  await baseTopic.getByLabel("Gevraagd aan").selectOption({ index: 2 })
  await input.press("Control+Enter")
  await input.blur()
  await expect(page.locator(".journal-message")).toHaveCount(0)
  await expect(page.getByRole("link", { name: /^Journaal/ })).toHaveAttribute(
    "aria-current",
    "page",
  )
  await expect(page.locator(".entry-options [role=status]")).toHaveCount(0)
  await page.mouse.move(1, 1)
  await page.screenshot({ path: "test-results/journal.png" })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: "test-results/journal-mobile.png" })
  const first = page.locator(".pj-open").first()
  await expect(first).toBeInViewport()
  await expect(first).toContainText("T-000")
  await expect(page.locator(".dossier-meta")).toBeHidden()
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390)
  const topic = page.locator(".journal-topic").first()
  await expect(topic).toHaveCount(0)
  await first.click()
  await expect(topic).toBeInViewport()
  await page.getByLabel("Terug naar projectjournaal").click()
  await expect(topic.locator(".journal-composer")).toBeHidden()
  await first.click()
  await expect(topic.locator(".journal-composer")).toBeVisible()
  await page.getByLabel("Terug naar projectjournaal").click()
  await page.getByLabel("Meer projectweergaven").selectOption("documents")
  await page.getByRole("link", { name: /^Journaal/ }).click()
  await first.click()
  await input.focus()
  await expect(baseTopic.getByLabel("Foto toevoegen")).toBeVisible()
  await input.press("Escape")
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.getByRole("link", { name: "Overzicht", exact: true }).click()
  const rows = page.locator(".register-scroll tbody tr")
  await expect(rows).toHaveCount(10)
  await expect(rows.nth(9)).toBeInViewport({ ratio: 0.99 })
  await page.mouse.move(1, 1)
  await expect(page.locator(".entry-options [role=status]")).toHaveCount(0)
  await page.screenshot({ path: "test-results/dossier.png" })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: "test-results/dossier-mobile.png" })
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390)
  await page.setViewportSize({ width: 1440, height: 900 })
  const progress = page.locator(".dossier-meta input[type=number]")
  await progress.fill("52")
  await progress.press("Enter")
  await page.getByRole("button", { name: "Beslissen", exact: true }).click()
  await entry.getByLabel("Inhoud").fill("Staal goedgekeurd")
  await save()
  await expect(
    page.getByRole("button", { name: "Beslissen", exact: true }),
  ).toHaveCount(0)
  await add("Actie", "Inkom controleren")
  await save()
  await expect(rows).toHaveCount(11)
  await page.getByLabel("Status van Inkom controleren").selectOption("Bezig")
  await page
    .getByLabel("Eigenaar van Inkom controleren")
    .selectOption({ index: 1 })
  await page.getByLabel("Deadline van Inkom controleren").fill("2027-02-02")
  await page.getByLabel("Deadline van Inkom controleren").press("Enter")
  await add("Beslissing", "Materiaal bevestigd")
  await save()
  await add("Actie", "Ramen opmeten")
  await entry
    .getByLabel("Onderwerp")
    .selectOption({ label: "Buitenschrijnwerk" })
  await save()
  await add("Document", "Inplantingsplan")
  await entry
    .getByLabel("Bestandsverwijzing")
    .fill("https://example.test/plan.pdf")
  await save()
  await page.getByLabel("Meer projectweergaven").selectOption("documents")
  await expect(page.getByText("Inplantingsplan")).toBeVisible()
  await page.getByLabel("Terug naar portfolio").click()
  await expect(page.getByLabel("Zoekterm")).toHaveValue("Noord")
  await expect(list).toHaveJSProperty("scrollTop", top)
  const download = page.waitForEvent("download")
  await page.keyboard.press("Control+s")
  const buffer = await readFile(await (await download).path())
  const records = JSON.parse(buffer.toString()).records
  expect(
    records.actions.find(
      (a: { title: string }) => a.title === "Inkom controleren",
    ),
  ).toMatchObject({
    objectType: "Project",
    objectId: base.id,
    status: "Bezig",
    ownerActorId: r.actors[1].id,
    deadline: "2027-02-02",
  })
  expect(records.actions.at(-1)).toMatchObject({
    objectType: "Topic",
    objectId: r.topics[2].id,
  })
  expect(records.actionHistory.length).toBeGreaterThanOrEqual(3)
  expect(
    records.updates.filter((u: { type: string }) => u.type === "Beslissing"),
  ).toHaveLength(2)
  await page.getByLabel("Bestandsmenu").click()
  const chooser2 = await chooseJson(page)
  await chooser2.setFiles({
    name: "export.json",
    mimeType: "application/json",
    buffer,
  })
  await page.getByRole("button", { name: "Bestand openen" }).click()
  await expect(
    page.getByRole("dialog", { name: "JSON-gegevensbestand" }),
  ).toBeHidden()
  await page.evaluate(
    (id) => (location.hash = "/projects/" + id + "/dashboard"),
    base.id,
  )
  await expect(progress).toHaveValue("52")
  await expect(page.getByLabel("Status van Inkom controleren")).toHaveValue(
    "Bezig",
  )
})
