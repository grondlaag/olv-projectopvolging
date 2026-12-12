import { test, expect } from "@playwright/test"
import { readFile } from "node:fs/promises"

test("foto, invoegpositie, vastzetten en verplaatsen blijven bewaard", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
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
  const base = JSON.parse(
    await readFile("src/tests/fixtures/json/small-valid.json", "utf8"),
  )
  const hash = "/projects/" + base.records.projects[0].id
  await page.goto("/#/dashboard")
  async function load(buffer: Buffer) {
    if (await page.getByLabel("Bestandsmenu").isVisible())
      await page.getByLabel("Bestandsmenu").click()
    await page.getByRole("button", { name: "JSON openen", exact: true }).click()
    const dialog = page.getByRole("dialog", { name: "JSON-gegevensbestand" })
    await dialog.locator("input[type=file]").setInputFiles({
      name: "demo.json",
      mimeType: "application/json",
      buffer,
    })
    await dialog.getByRole("button", { name: "Bestand openen" }).click()
    await expect(dialog).toBeHidden()
    await page.evaluate((h) => {
      location.hash = h
    }, hash)
    await expect(page.locator(".journal-board")).toBeVisible()
  }
  await load(Buffer.from(JSON.stringify(base)))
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
  await page
    .getByRole("button", { name: "Nieuw topic vóór Tijdelijke toegang" })
    .click()
  await page.getByLabel("Titel nieuw topic").fill("Buitendeuren")
  await page.getByLabel("Titel nieuw topic").press("Enter")
  await expect(topics.nth(1)).toContainText("Buitendeuren")
  await page.getByLabel("Vastzetten Tijdelijke toegang").click()
  await expect(topics.nth(1)).toContainText("Tijdelijke toegang")
  await general.getByLabel("Detail inkom verplaatsen").click()
  await page
    .getByLabel("Verplaatsen naar")
    .selectOption({ label: "Buitendeuren" })
  await expect(topics.nth(2).locator(".photo-link img")).toBeVisible()
  await page.getByRole("button", { name: "Ongedaan maken" }).click()
  await expect(general.locator(".photo-link img")).toBeVisible()
  await page.setViewportSize({ width: 1400, height: 1000 })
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
})
