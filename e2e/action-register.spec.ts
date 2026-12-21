import { chooseJson } from "./choose-json"
import { readFile } from "node:fs/promises"
import { expect, test, type Page } from "@playwright/test"

async function loadActions(page: Page, count: number) {
  const data = JSON.parse(
    await readFile("src/tests/fixtures/json/small-valid.json", "utf8"),
  )
  const r = data.records
  const me = r.actors[0]
  const second = {
    ...me,
    id: "40000000-0000-4000-8000-000000000022",
    displayName: "Collega",
  }
  r.actors.push(second)
  const topic = r.topics[0]
  r.actions = Array.from({ length: count }, (_, i) => ({
    id: "71000000-0000-4000-8000-" + String(i).padStart(12, "0"),
    objectType: i ? "Topic" : "Project",
    objectId: i ? topic.id : r.projects[0].id,
    code: "ACT-" + String(i + 1).padStart(3, "0"),
    title: "Controle " + String(i + 1).padStart(2, "0"),
    description: "Uitgebreide toelichting. ".repeat(20).trim(),
    ownerActorId: i < count - 2 ? me.id : second.id,
    priority: "Normaal",
    status: "Open",
    audit: topic.audit,
    ...(i === 1 ? { deadline: "2026-01-03" } : {}),
  }))
  await page.goto("/#/dashboard")
  const chooser1 = await chooseJson(page)
  const dialog = page.getByRole("dialog", { name: "JSON-gegevensbestand" })
  await chooser1.setFiles({
    name: "acties.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(data)),
  })
  await expect(dialog.getByText("Geen blokkerende fouten")).toBeVisible()
  await dialog
    .getByLabel("Werken als")
    .selectOption({ label: "Testcoördinator" })
  await dialog.getByRole("button", { name: "Bestand openen" }).click()
  return r
}

test("persoonlijke acties, bron, inline wijzigingen en historiek blijven gekoppeld", async ({
  page,
}, info) => {
  const r = await loadActions(page, 15)
  await expect(page.getByText("8 van 13 open acties")).toBeVisible()
  await page.getByRole("link", { name: "Alle 13 bekijken" }).click()
  const rows = page.locator(".actions-table tbody tr")
  await expect(rows).toHaveCount(13)
  await expect(rows.first()).toContainText("Controle 02")
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 830 })
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width)
    await page.screenshot({
      path: info.outputPath("register-" + width + ".png"),
    })
  }
  const details = (n: string) => page.getByLabel("Details van Controle " + n)
  await expect(page.getByLabel("Deadline van Controle 02")).toBeHidden()
  await details("02").click()
  const date = page.getByLabel("Deadline van Controle 02")
  await date.fill("2027-02-02")
  await date.press("Enter")
  await expect(date).toHaveValue("2027-02-02")
  await page.getByLabel("Prioriteit van Controle 02").selectOption("Hoog")
  await page.getByRole("dialog").getByText("Sluiten").click()
  await details("03").click()
  await page
    .getByLabel("Eigenaar van Controle 03", { exact: true })
    .selectOption({ label: "Collega" })
  await details("04").click()
  await page.getByLabel("Status van Controle 04").selectOption("Afgerond")
  await expect(page.locator(".phone-title")).toHaveCount(11)
  await page.getByRole("button", { name: "Zoek actie of project" }).click()
  await page.getByPlaceholder("Zoek actie of project…").fill("Controle 0")
  for (const title of ["Controle 01", "Controle 02"]) {
    await page.getByLabel("Details van " + title).click()
    const source = page.getByRole("link", { name: "Open bron van " + title })
    await source.click()
    await expect(page.locator(".entry-wrap.is-source")).toContainText(title)
    await page.getByRole("link", { name: "Terug naar acties" }).click()
    await expect(page.getByLabel("Details van " + title)).toBeFocused()
    await expect(page.getByPlaceholder("Zoek actie of project…")).toHaveValue(
      "Controle 0",
    )
  }
  const wait = page.waitForEvent("download")
  await page.getByRole("button", { name: "JSON opslaan" }).click()
  const file = info.outputPath("export.json")
  await (await wait).saveAs(file)
  const result = JSON.parse(await readFile(file, "utf8")).records
  expect(result.actions).toHaveLength(15)
  expect(result.actions[1]).toMatchObject({
    ...r.actions[1],
    audit: expect.anything(),
    deadline: "2027-02-02",
    priority: "Hoog",
  })
  expect(result.actions[2].ownerActorId).toBe(r.actors[1].id)
  expect(result.actions[3].completedAt).toBeTruthy()
  expect(
    result.actionHistory.filter(
      (x: { actionId: string }) => x.actionId === r.actions[1].id,
    ),
  ).toHaveLength(2)
  await page.getByLabel("Bestandsmenu").click()
  const [chooser2] = await Promise.all([
    page.waitForEvent("filechooser"),
    page.getByRole("button", { name: "Ander bestand openen" }).click(),
  ])
  const dialog = page.getByRole("dialog", { name: "JSON-gegevensbestand" })
  await chooser2.setFiles(file)
  await expect(dialog.getByText("Geen blokkerende fouten")).toBeVisible()
  await dialog.getByRole("button", { name: "Bestand openen" }).click()
  await expect(page).toHaveURL(/#\/dashboard/)
  await page.goto(
    new URL("#/projects/" + r.projects[0].id + "/actions", page.url()).href,
  )
  await expect(date).toHaveValue("2027-02-02")
  await expect(page.getByLabel("Prioriteit van Controle 02")).toHaveValue(
    "Hoog",
  )
})

test("groeperingen en bulkselectie gelden alleen voor de geopende pagina", async ({
  page,
}) => {
  await loadActions(page, 54)
  await page.getByRole("link", { name: "Alle 52 bekijken" }).click()
  await page.getByRole("button", { name: "Per datum" }).click()
  await expect(
    page.getByRole("heading", { name: "Zonder datum" }),
  ).toBeVisible()
  await page.getByRole("button", { name: "Per project" }).click()
  await expect(page.getByRole("heading", { name: /PRJ-001/ })).toBeVisible()
  await page.getByRole("button", { name: "Volgende →" }).click()
  await expect(page.locator(".actions-table tbody tr")).toHaveCount(2)
  await page.getByLabel("Selecteer alle zichtbare acties").check()
  const bulk = page.getByRole("region", { name: "Bulkacties" })
  await bulk.getByLabel("Status").selectOption("Bezig")
  await bulk.getByRole("button", { name: "Wijziging toepassen" }).click()
  await expect(page.getByLabel("Status van Controle 52")).toHaveValue("Bezig")
  await page.getByRole("button", { name: "← Vorige" }).click()
  await expect(page.getByLabel("Status van Controle 01")).toHaveValue("Open")
  await expect(page.locator(".actions-table tbody tr")).toHaveCount(50)
})
