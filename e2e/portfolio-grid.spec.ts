import { expect, test } from "@playwright/test"
import { readFile } from "node:fs/promises"
import { randomUUID } from "node:crypto"

test("120 projecten in één bewerkbaar portfolio", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const data = JSON.parse(
    await readFile("src/tests/fixtures/json/small-valid.json", "utf8"),
  )
  const r = data.records
  const base = r.projects[0],
    cluster = r.clusters[0]
  const names = [
    "Renovatie patiëntenkamers",
    "Vernieuwing sanitair",
    "Inrichting comfortruimte",
    "Buitenschrijnwerk",
    "Zonwering leefruimte",
    "Aanpassing onthaal",
    "Herinrichting therapiezaal",
    "Toegangscontrole",
    "Dakterras dagcentrum",
    "Nieuwe verpleegpost",
    "Schilderwerken",
    "Akoestiek gesprekslokalen",
  ]
  const areas = [
    "Opname en verblijf",
    "Dagbehandeling",
    "Ambulante zorg",
    "Zorgondersteuning",
    "Buitenruimte",
    "Technische installaties",
    "Energie",
    "Administratie",
    "Logistiek",
    "Onderhoud",
  ]
  const people = ["L. Van Damme", "S. Janssen", "M. De Smet"]
  r.actors[0].displayName = people[0]
  for (const name of people.slice(1))
    r.actors.push({
      ...r.actors[0],
      displayName: name,
      id: randomUUID(),
      email: name[0] + "@example.test",
    })
  const actors = r.actors.slice(-2).concat(r.actors[0])
  cluster.title = areas[0]
  for (let i = 1; i < areas.length; i++)
    r.clusters.push({
      ...cluster,
      id: randomUUID(),
      code: "CL-" + String(i + 1).padStart(2, "0"),
      title: areas[i],
      order: i + 1,
    })
  const statuses = [
    "Studie",
    "Voorbereiding",
    "Uitvoering",
    "Aanbesteding",
    "Oplevering",
    "On hold",
  ]
  for (let i = 0; i < 120; i++) {
    const status = statuses[(i * 5 + 2) % 6]
    const project = {
      ...base,
      id: r.projects[i]?.id ?? randomUUID(),
      clusterId: r.clusters[Math.floor(i / 12)].id,
      code: "P-" + String(i + 1).padStart(3, "0"),
      title:
        names[i % 12] +
        " · " +
        ["A", "B", "C", "D", "E", "F", "G", "H", "J", "K"][Math.floor(i / 12)],
      coordinatorActorId: actors[i % 3].id,
      site: ["Noord", "Zuid", "Centrum"][i % 3],
      status,
      phase: status,
      progressPercent: [15, 30, 65, 40, 95, 10][statuses.indexOf(status)],
      plannedEndDate:
        "2027-" + String(((i * 5) % 12) + 1).padStart(2, "0") + "-15",
    }
    r.projects[i] = project
  }
  const action = {
    audit: base.audit,
    title: "Opvolging",
    priority: "Hoog",
    ownerActorId: actors[0].id,
  }
  for (let i = 0; i < 64; i++)
    r.actions.push({
      ...action,
      id: randomUUID(),
      code: "TA-" + i,
      objectType: "Project",
      objectId: r.projects[(i * 7) % 120].id,
      status: "Open",
      deadline: i % 4 === 0 ? "2026-01-20" : "2099-01-20",
    })
  await page.goto("/#/dashboard")
  await page.getByRole("button", { name: "JSON openen", exact: true }).click()
  await page.locator("input[type=file]").setInputFiles({
    name: "demo.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(data)),
  })
  await page.getByRole("button", { name: "Bestand openen" }).click()
  await page.getByRole("link", { name: "Portfolio", exact: true }).click()
  const rows = page.locator(".portfolio-row--project")
  await expect(rows).toHaveCount(120)
  await page.screenshot({ path: "test-results/portfolio-120.png" })
  await page.getByLabel("Kolommen", { exact: true }).click()
  await page.screenshot({ path: "test-results/columns.png" })
  await page.getByLabel("Zoek kolom").fill("Site")
  await page.getByLabel("Kolom Site", { exact: true }).uncheck()
  await expect(page.locator("th[data-col=site]")).toHaveCount(0)
  await page.getByText("Herstel standaard").click()
  await page.keyboard.press("Escape")
  expect((await rows.first().boundingBox())!.y).toBeLessThan(126)
  await expect(rows.nth(26)).toBeInViewport({ ratio: 0.99 })
  const header = page.locator("thead th").first()
  const top = (await header.boundingBox())!.y
  expect(top).toBeLessThan(49)
  await rows.last().scrollIntoViewIfNeeded()
  expect((await header.boundingBox())!.y).toBe(top)
  await page.locator(".sheet-scroll").evaluate((el) => (el.scrollTop = 0))
  const site = rows.first().locator('[data-col="site"]')
  await page.locator("th[data-col=site]").click({ button: "right" })
  await page.getByText("Kolom vastzetten", { exact: true }).click()
  await expect(page.locator("thead th").nth(3)).toHaveAttribute(
    "data-col",
    "site",
  )
  await page.locator("th[data-col=site]").click({ button: "right" })
  await page.getByText("Kolom losmaken", { exact: true }).click()
  await page.keyboard.press("Control+k")
  await expect(page.locator("#global-search")).toBeFocused()
  await page.keyboard.press("Escape")
  await page.getByRole("button", { name: "Filters", exact: true }).click()
  await page.screenshot({ path: "test-results/filter-new.png" })
  await page.keyboard.press("Escape")
  await page.getByLabel("Weergave instellen").click()
  await page.screenshot({ path: "test-results/settings-new.png" })
  await page.keyboard.press("Escape")
  await site.click()
  await page.keyboard.press("F2")
  await site.locator("input").fill("Proef")
  await page.keyboard.press("Enter")
  await expect(site).toHaveText("Proef")
  await page.keyboard.press("Control+z")
  await expect(site).toHaveText("Noord")
  await site.click()
  page.once("dialog", (dialog) => void dialog.accept())
  await site.evaluate((el) => {
    const data = new DataTransfer()
    data.setData("text/plain", "Proef\nWest")
    el.dispatchEvent(
      new ClipboardEvent("paste", {
        clipboardData: data,
        bubbles: true,
        cancelable: true,
      }),
    )
  })
  await expect(rows.nth(1).locator('[data-col="site"]')).toHaveText("West")
  await page.getByLabel("Ongedaan maken", { exact: true }).click()
  await expect(site).toHaveText("Noord")
  const mode = page.getByLabel("Portfolio weergaven")
  await mode.click()
  await page.getByRole("button", { name: "Kanban", exact: true }).click()
  const card = page.locator(".board article").filter({ hasText: "P-001" })
  const target = page.locator(".board h2").filter({ hasText: "Voorbereiding" })
  await card.dragTo(target)
  await expect(page.getByLabel("Verplaats P-001")).toHaveValue("Voorbereiding")
  await page.getByLabel("Ongedaan maken", { exact: true }).click()
  await expect(page.getByLabel("Verplaats P-001")).toHaveValue("Uitvoering")
  await mode.click()
  await page.getByRole("button", { name: "Structuur", exact: true }).click()
  await page
    .locator('th[data-col="site"] button')
    .first()
    .dragTo(page.locator('th[data-col="status"]'))
  await expect(page.locator("thead th").nth(3)).toHaveAttribute(
    "data-col",
    "site",
  )
  await mode.click()
  await page.getByRole("button", { name: "Niveau 1 · Hoofdstukken" }).click()
  await expect(rows).toHaveCount(0)
  await mode.click()
  await page.getByRole("button", { name: "Niveau 4 · Onderwerpen" }).click()
  await expect(page.locator(".topic-line").first()).toBeVisible()
  await mode.click()
  await page.getByRole("button", { name: "Niveau 3 · Projecten" }).click()
  await page.getByRole("button", { name: "Kolom toevoegen" }).click()
  await page.getByLabel("Kolomnaam").fill("Budgetreferentie")
  await page.getByRole("button", { name: "Toevoegen", exact: true }).click()
  await expect(page.locator("thead")).toContainText("Budgetreferentie")
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.locator(".mobile-row")).toHaveCount(120)
  await page.screenshot({ path: "test-results/portfolio-phone.png" })
  const mobile = page.locator(".mobile-row")
  expect((await mobile.first().boundingBox())!.y).toBeLessThan(160)
  await expect(mobile.nth(11)).toBeInViewport({ ratio: 0.99 })
  await page.getByLabel("Kolommen", { exact: true }).click()
  await page.getByLabel("Kolom Site", { exact: true }).check()
  await expect(mobile.first()).toContainText("Noord")
  await page.keyboard.press("Escape")
  await page.locator(".context-search").click()
  await page.getByLabel("Zoekterm").fill("P-001")
  await expect(mobile).toHaveCount(1)
  await mobile.first().click()
  await expect(page.getByRole("link", { name: /^Journaal/ })).toHaveAttribute(
    "aria-current",
    "page",
  )
  await page.getByLabel("Terug naar portfolio").click()
  await expect(mobile).toHaveCount(1)
  await expect(page.getByLabel("Zoekterm")).toHaveValue("P-001")
  await page.getByLabel("Zoekterm").press("Escape")
  await expect(mobile).toHaveCount(120)
  await mode.click()
  await page.getByRole("button", { name: "Bouwoverleg", exact: true }).click()
  await page.setViewportSize({ width: 1440, height: 900 })
  await expect(page.locator("thead")).toContainText("Fase")
  await mode.click()
  await page.getByRole("button", { name: "Standaard", exact: true }).click()
  await expect(page.locator("thead")).toContainText("Budgetreferentie")
  const download = page.waitForEvent("download")
  await page.keyboard.press("Control+s")
  await download
  expect((await header.boundingBox())!.y).toBe(top)
  await page.setViewportSize({ width: 390, height: 844 })
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390)
})
