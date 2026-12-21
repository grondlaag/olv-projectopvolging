import { chooseJson } from "./choose-json"
import { readFile } from "node:fs/promises"
import { expect, test } from "@playwright/test"

test("Mijn werk filtert persoonlijke deadlines en agendeert één actie zonder de rest van het topic", async ({
  page,
}, info) => {
  await page.clock.setFixedTime(new Date("2026-12-14T11:00:00Z"))
  const data = JSON.parse(
    await readFile("src/tests/fixtures/json/small-valid.json", "utf8"),
  )
  const r = data.records
  const topic = r.topics[0]
  const me = r.actors[0].id
  const id = (n: number) =>
    "71000000-0000-4000-8000-" + String(n).padStart(12, "0")
  r.actions = [
    "2026-12-13",
    "2026-12-14",
    "2026-12-20",
    "2026-12-21",
    null,
  ].map((deadline, i) => ({
    id: id(i),
    objectType: "Topic",
    objectId: topic.id,
    code: "ACT-00" + (i + 1),
    title: [
      "Bestek nalezen",
      "Offertes vergelijken",
      "Verslag controleren",
      "Uitvoering plannen",
      "Afspraak vastleggen",
    ][i],
    ownerActorId: me,
    priority: "Normaal",
    status: i === 1 ? "Wacht op beslissing" : "Open",
    audit: topic.audit,
    ...(deadline ? { deadline } : {}),
  }))
  r.meetings = r.projects.map((p: { id: string }, i: number) => ({
    id: id(10 + i),
    scopeType: "Project",
    scopeId: p.id,
    title: i ? "Ander project" : "Bouwteam",
    type: "Projectoverleg",
    number: "OV-00" + (i + 1),
    date: "2026-12-15",
    status: "Concept",
    audit: topic.audit,
  }))
  await page.goto("/#/dashboard")
  const chooser1 = await chooseJson(page)
  const dialog = page.getByRole("dialog", { name: "JSON-gegevensbestand" })
  await chooser1.setFiles({
    name: "dag.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(data)),
  })
  await expect(dialog.getByText("Geen blokkerende fouten")).toBeVisible()
  await dialog
    .getByLabel("Werken als")
    .selectOption({ label: "Testcoördinator" })
  await dialog.getByRole("button", { name: "Bestand openen" }).click()
  const work = page.getByRole("region", { name: "Mijn open acties" })
  const check = async (width: number) => {
    await page.setViewportSize({ width, height: 820 })
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width)
    await page.screenshot({ path: info.outputPath("day-" + width + ".png") })
  }
  await expect(work.locator("li")).toHaveCount(5)
  await check(1440)
  const pick = (n: number) => work.getByLabel("Dagkeuze · ACT-00" + n)
  for (const n of [5, 4, 3]) await pick(n).click()
  await expect(pick(2)).toBeDisabled()
  await work.getByRole("button", { name: /Dagkeuze 3\/3/ }).click()
  await expect(work.locator("li")).toHaveCount(3)
  await expect(work).toContainText("Afspraak vastleggen")
  await pick(3).click()
  await expect(work.locator("li")).toHaveCount(2)
  await work.getByRole("button", { name: "Alles 5" }).click()
  await expect(pick(2)).toBeEnabled()
  await check(320)
  for (const [key, title] of [
    ["Achterstallig", "Bestek nalezen"],
    ["Later deze week", "Verslag controleren"],
    ["Zonder deadline", "Afspraak vastleggen"],
    ["Wacht op beslissing", "Offertes vergelijken"],
    ["Vandaag", "Offertes vergelijken"],
  ]) {
    await work.getByRole("button", { name: "Filters", exact: true }).click()
    await page
      .getByRole("dialog", { name: "Filters" })
      .getByRole("button", { name: key + " 1" })
      .click()
    await expect(work.locator("li")).toHaveCount(1)
    await expect(work.locator("li")).toContainText(title)
  }
  await work.getByRole("button", { name: "Filters", exact: true }).click()
  await work.getByRole("link", { name: "Actieregister" }).click()
  await expect(page.locator(".phone-title")).toHaveCount(1)
  await page.getByLabel("Details van Offertes vergelijken").click()
  await page.getByRole("button", { name: "Agenderen" }).click()
  const panel = page.getByRole("dialog", { name: "Bespreken op overleg" })
  await expect(panel.getByRole("radio")).toHaveCount(1)
  await panel.getByRole("radio", { name: /Bouwteam/ }).check()
  await panel
    .getByLabel("Reden of gewenste bespreking")
    .fill("Keuze bevestigen")
  await panel.getByRole("button", { name: "Op agenda plaatsen" }).click()
  await expect(panel).toBeHidden()
  await page.goBack()
  await expect(
    work.getByRole("button", { name: /Dagkeuze 2\/3/ }),
  ).toBeVisible()
  await expect(work.locator("li")).toHaveCount(1)
  await work.getByLabel("Details van Offertes vergelijken").click()
  await page
    .getByRole("dialog", { name: "Actie", exact: true })
    .getByRole("button", { name: "Agenderen" })
    .click()
  await expect(panel.getByText("Reeds ingepland")).toBeVisible()
  await expect(panel.getByRole("radio")).toHaveCount(0)
  await panel.getByLabel("Overlegpaneel sluiten").click()
  await page.getByRole("button", { name: "Voorbereiden · Bouwteam" }).click()
  const prep = page.getByRole("region", { name: "Voorbereiding Bouwteam" })
  await expect(prep).toContainText("Keuze bevestigen")
  await expect(prep).not.toContainText("Bestek nalezen")
  await check(390)
  await prep.getByRole("link", { name: /Agenda bewerken/ }).click()
  await expect(page.locator(".meeting-agenda--grouped")).not.toContainText(
    "Offertes vergelijken",
  )
  await expect(page.locator(".agenda-follow-up")).toContainText(
    "Keuze bevestigen",
  )
  await expect(page.locator(".agenda-follow-up")).toContainText(
    "Offertes vergelijken",
  )
  await page.goto(
    new URL("#/meetings/" + id(10) + "?modus=process", page.url()).href,
  )
  await expect(page.locator(".meeting-open-actions")).toContainText(
    "Offertes vergelijken",
  )
  await expect(page.locator(".meeting-open-actions")).toContainText(
    "Wacht op beslissing",
  )
})
