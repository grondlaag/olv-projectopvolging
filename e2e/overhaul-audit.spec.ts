import { expect, test } from "@playwright/test"
import { mkdir, readFile, writeFile } from "node:fs/promises"
import { buildPerformanceFixture } from "../scripts/performance-fixture"
import { normalizeDomainState } from "../src/application/services/domain-state"
import { JsonDataFileGateway } from "../src/infrastructure/json/json-data-file-gateway"
import { chooseJson } from "./choose-json"

test("grote lokale import blijft responsief en bewaart een actie inclusief herstel", async ({
  page,
}, info) => {
  test.setTimeout(180_000)
  const records = buildPerformanceFixture(true)
  const text = new JsonDataFileGateway().export(
    normalizeDomainState(records),
  ).text
  await mkdir(info.outputDir, { recursive: true })
  const file = info.outputPath("synthetic-performance.json")
  await writeFile(file, text, "utf8")
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/#/dashboard")
  const chooser = await chooseJson(page)
  const worker = page.waitForEvent("worker")
  const started = Date.now()
  await chooser.setFiles(file)
  await worker
  // Timers execute while parsing/validation runs in the local worker.
  const responsive = await page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        const start = performance.now()
        setTimeout(() => resolve(performance.now() - start), 0)
      }),
  )
  expect(responsive).toBeLessThan(1000)
  const dialog = page.getByRole("dialog", { name: "JSON-gegevensbestand" })
  await expect(dialog.getByText("Geen blokkerende fouten")).toBeVisible({
    timeout: 90_000,
  })
  const importMs = Date.now() - started
  await dialog.getByLabel("Werken als").selectOption(records.actors[0]!.id)
  await dialog.getByRole("button", { name: "Bestand openen" }).click()
  await expect(dialog).toBeHidden()
  await page.goto(new URL("#/actions?scope=mine", page.url()).href)
  const title = records.actions[0]!.title
  await page.locator("#phone-action-" + records.actions[0]!.id).click()
  const priority = page.getByLabel("Prioriteit van " + title, { exact: true })
  const mutationStart = Date.now()
  await priority.selectOption("Laag")
  await expect(priority).toHaveValue("Laag")
  await expect(page.locator("[data-local]")).toHaveAttribute(
    "data-local",
    "saved",
    { timeout: 30_000 },
  )
  const mutationAndStorageMs = Date.now() - mutationStart
  await page.reload()
  await page.getByRole("button", { name: "Herstellen", exact: true }).click()
  await page
    .getByRole("button", { name: "Sessie herstellen", exact: true })
    .click()
  await page.locator("#phone-action-" + records.actions[0]!.id).click()
  await expect(priority).toHaveValue("Laag")
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390)
  await page.screenshot({ path: info.outputPath("large-phone.png") })
  await info.attach("performance.json", {
    body: JSON.stringify({
      megabytes: Buffer.byteLength(text) / 1048576,
      importMs,
      responsiveTimerMs: responsive,
      mutationAndStorageMs,
    }),
    contentType: "application/json",
  })
})

test("herstelt een echte IndexedDB-sessie van schema 1.3 met klad en exporteert schema 1.4", async ({
  page,
}) => {
  const data = JSON.parse(
    await readFile("src/tests/fixtures/json/small-valid.json", "utf8"),
  )
  await page.goto("/#/dashboard")
  const chooser = await chooseJson(page)
  await chooser.setFiles({
    name: "synthetic-legacy.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(data)),
  })
  const dialog = page.getByRole("dialog", { name: "JSON-gegevensbestand" })
  await expect(dialog.getByText("Geen blokkerende fouten")).toBeVisible()
  await dialog.getByRole("button", { name: "Bestand openen" }).click()
  await expect(page.locator("[data-local]")).toHaveAttribute(
    "data-local",
    "saved",
  )
  await page.goto(
    new URL("#/projects/" + data.records.projects[0].id, page.url()).href,
  )
  const input = page.getByRole("textbox", { name: /Nieuwe bijdrage/ }).first()
  await input.fill("Bewaard klad uit 1.3")
  await expect(page.locator("[data-local]")).toHaveAttribute(
    "data-local",
    "saved",
  )
  await page.evaluate(
    (id) =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open("olv-projectopvolging")
        request.onerror = () => reject(request.error)
        request.onsuccess = () => {
          const db = request.result
          const tx = db.transaction("session-snapshots", "readwrite")
          const store = tx.objectStore("session-snapshots")
          const get = store.get("session:" + id)
          get.onsuccess = () => {
            const snapshot = get.result
            snapshot.schemaVersion = snapshot.records.config[0].schemaVersion =
              "1.3.0"
            snapshot.dirty = true
            store.put(snapshot, "session:" + id)
          }
          tx.oncomplete = () => {
            db.close()
            resolve()
          }
          tx.onabort = () => {
            db.close()
            reject(tx.error)
          }
        }
      }),
    data.dataSetId,
  )
  await page.reload()
  await page.getByRole("button", { name: "Herstellen", exact: true }).click()
  await page
    .getByRole("button", { name: "Sessie herstellen", exact: true })
    .click()
  await expect(input).toHaveValue("Bewaard klad uit 1.3")
  const download = page.waitForEvent("download")
  await page.getByRole("button", { name: "JSON opslaan", exact: true }).click()
  const exported = JSON.parse(
    await readFile(await (await download).path(), "utf8"),
  )
  expect(exported.schemaVersion).toBe("1.4.0")
  expect(exported.records.config[0].schemaVersion).toBe("1.4.0")
  expect(exported.records.actions).toEqual(data.records.actions)
  expect(exported.records.budgets).toEqual(data.records.budgets)
})
