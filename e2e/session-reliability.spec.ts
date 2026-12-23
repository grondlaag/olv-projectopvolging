import { expect, test, type Page } from "@playwright/test"
import { readFile } from "node:fs/promises"
import { chooseJson } from "./choose-json"

const composer = (page: Page) =>
  page.getByRole("textbox", { name: /Nieuwe bijdrage/ }).first()
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true })
async function start(page: Page, title = "Proefproject") {
  await page.goto("/#/dashboard")
  await button(page, "Nieuw").click()
  await page.getByLabel("Je naam").fill("Testpersoon")
  await page.getByLabel("Projectnaam").fill(title)
  await page.getByLabel("Projectnaam").press("Enter")
  await composer(page).waitFor()
}
async function submit(page: Page, note: string) {
  await composer(page).fill(note)
  await composer(page).press("Enter")
  await page
    .locator(".journal-entry")
    .getByText(note, { exact: true })
    .first()
    .waitFor()
}
async function reload(page: Page) {
  await page.reload()
  await button(page, "Herstellen").click()
  await button(page, "Sessie herstellen").click()
  await composer(page).waitFor()
}
async function download(page: Page) {
  const event = page.waitForEvent("download")
  if (await button(page, "JSON opslaan").isVisible())
    await button(page, "JSON opslaan").click()
  else {
    await button(page, "Bestandsmenu").click()
    await page.getByRole("button", { name: /JSON downloaden/ }).click()
  }
  return readFile(await (await event).path(), "utf8")
}

test("twintig keer onmiddellijk herladen na bevestiging bewaart elke update precies één keer", async ({
  page,
}) => {
  test.setTimeout(120000)
  page.on("dialog", (d) => d.accept())
  await start(page)
  const notes = Array.from({ length: 20 }, (_, i) => "Herstelproef " + (i + 1))
  for (const note of notes) {
    await submit(page, note)
    await reload(page)
    await expect(
      page.locator(".journal-entry").getByText(note, { exact: true }),
    ).toHaveCount(1)
    await expect(composer(page)).toHaveValue("")
  }
  const { records } = JSON.parse(await download(page))
  expect(
    records.updates.map((record: { text: string }) => record.text).sort(),
  ).toEqual(notes.sort())
})

test("een kladactie blijft lokaal met type en deadline, tot één verzending", async ({
  page,
}) => {
  page.on("dialog", (d) => d.accept())
  await page.setViewportSize({ width: 390, height: 844 })
  await start(page)
  const note = "Nog af te stemmen met de aannemer"
  await composer(page).focus()
  await button(page, "Soort bijdrage").first().click()
  await page.getByRole("menuitem", { name: "Actie", exact: true }).click()
  await page.getByLabel("Tegen", { exact: true }).fill("2027-01-15")
  await composer(page).fill(note)
  await reload(page)
  await expect(composer(page)).toHaveValue(note)
  await expect(page.locator(".composer-draft")).toContainText("Klad · lokaal")
  await expect(page.getByLabel("Tegen", { exact: true })).toHaveValue(
    "2027-01-15",
  )
  expect(await download(page)).not.toContain(note)
  await button(page, "Bestandsmenu").click()
  await expect(page.locator("#file-menu")).toContainText(
    /Laatste JSON-download · .*\d\d:\d\d/,
  )
  await expect(page.locator("#file-menu")).toContainText("1 kladversie")
  await page.keyboard.press("Escape")
  await composer(page).press("Enter")
  await expect(composer(page)).toHaveValue("")
  await reload(page)
  await expect(composer(page)).toHaveValue("")
  await expect(page.locator(".composer-draft")).toHaveCount(0)
  expect(JSON.parse(await download(page)).records.actions).toEqual([
    expect.objectContaining({ title: note, deadline: "2027-01-15" }),
  ])
})

test("tweede tabblad kan geen lokale of hernoemde JSON-versie overschrijven en neemt de nieuwste versie over", async ({
  page,
  context,
}) => {
  await start(page)
  const file = await download(page)
  const second = await context.newPage()
  await second.goto(page.url())
  const chooser = await chooseJson(second)
  await chooser.setFiles({
    name: "hernoemd.json",
    mimeType: "application/json",
    buffer: Buffer.from(file),
  })
  const dialog = second.getByRole("dialog", { name: "JSON-gegevensbestand" })
  await dialog.getByRole("button", { name: "Bestand openen" }).click()
  await expect(dialog).toContainText("open in een ander tabblad")
  await button(second, "Annuleren").click()
  await button(second, "Herstellen").click()
  await button(second, "Sessie herstellen").click()
  await expect(second.getByRole("alert")).toContainText(
    "open in een ander tabblad",
  )
  await expect(composer(second)).toHaveCount(0)
  const last = "Toegevoegd na het openen van de tweede tab"
  await submit(page, last)
  await composer(page).fill("Mijn laatste klad")
  await expect(page.locator(".composer-draft")).toHaveText("Klad · lokaal")
  await page.close()
  await button(second, "Bewerking overnemen").click()
  await expect(second.getByText(last, { exact: true })).toBeVisible()
  await expect(composer(second)).toHaveValue("Mijn laatste klad")
  await submit(second, "Overgenomen")
  await reload(second)
  await expect(second.getByText(last, { exact: true })).toBeVisible()
  await expect(second.getByText("Overgenomen", { exact: true })).toBeVisible()
})

test("verschillende gegevenssets met dezelfde naam blijven apart herstelbaar", async ({
  page,
  context,
}) => {
  await start(page, "Eerste")
  await submit(page, "Schilderwerk")
  const second = await context.newPage()
  await start(second, "Tweede")
  await submit(second, "Dakwerken")
  await composer(page).fill("Klad van de eerste")
  await expect(page.locator(".composer-draft")).toHaveText("Klad · lokaal")
  await second.close()
  await page.reload()
  await button(page, "Herstellen").click()
  const select = page.getByLabel("Lokaal bestand")
  await expect(select.locator("option")).toHaveCount(2)
  await expect(select.locator("option:checked")).toContainText("Eerste")
  await select.selectOption({ index: 0 })
  await expect(select.locator("option:checked")).toContainText("Tweede")
  await select.selectOption({ index: 1 })
  await button(page, "Sessie herstellen").click()
  await expect(page.getByText("Schilderwerk", { exact: true })).toBeVisible()
  await expect(composer(page)).toHaveValue("Klad van de eerste")
  expect(await download(page)).not.toContain("Dakwerken")
})

test("opslagfout blijft zichtbaar na JSON-download en verdwijnt na geslaagde herhaling", async ({
  page,
}) => {
  await start(page)
  await expect(page.locator("[data-local]")).toHaveAttribute(
    "data-local",
    "saved",
  )
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (...args) {
      if (!sessionStorage.getItem("quota-released"))
        throw new DOMException("Vol", "QuotaExceededError")
      return original.apply(this, args)
    }
  })
  const note = "Blijft beschikbaar voor download"
  await submit(page, note)
  const alert = page.locator(".session-recovery")
  await expect(alert).toContainText("Lokaal bewaren mislukt")
  expect(await download(page)).toContain(note)
  await expect(alert).toBeVisible()
  await page.evaluate(() => sessionStorage.setItem("quota-released", "yes"))
  await button(page, "Opnieuw proberen").click()
  await expect(alert).toHaveCount(0)
  await expect(page.locator("[data-local]")).toHaveAttribute(
    "data-local",
    "saved",
  )
  await reload(page)
  await expect(page.getByText(note, { exact: true })).toBeVisible()
})

test("zonder tabbladbeveiliging blijft een handmatige export beschikbaar en ontstaat geen onbeschermde herstelkopie", async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "locks", { value: undefined }),
  )
  await start(page)
  await expect(page.locator(".session-recovery")).toContainText(
    "Lokaal bewaren staat uit",
  )
  await submit(page, "Handmatig bewaren")
  expect(await download(page)).toContain("Handmatig bewaren")
  await page.reload()
  await expect(button(page, "Herstellen")).toBeDisabled()
})

test("een lokaal klad blijft buiten het geëxporteerde bestand van een schoon browserprofiel", async ({
  page,
  browser,
}) => {
  await start(page)
  const url = page.url()
  await submit(page, "Bevestigde bijdrage")
  await composer(page).fill("Onafgewerkte bijdrage")
  const data = await download(page)
  const other = await browser.newContext()
  try {
    const clean = await other.newPage()
    await clean.goto(url)
    const chooser = await chooseJson(clean)
    await chooser.setFiles({
      name: "overdracht.json",
      mimeType: "application/json",
      buffer: Buffer.from(data),
    })
    await button(clean, "Bestand openen").click()
    await expect(
      clean.getByRole("dialog", { name: "JSON-gegevensbestand" }),
    ).toBeHidden()
    await clean.goto(url)
    await expect(
      clean.getByText("Bevestigde bijdrage", { exact: true }),
    ).toBeVisible()
    await expect(composer(clean)).toHaveValue("")
    await expect(clean.locator(".composer-draft")).toHaveCount(0)
  } finally {
    await other.close()
  }
  await reload(page)
  await expect(composer(page)).toHaveValue("Onafgewerkte bijdrage")
  await button(page, "Bestandsmenu").click()
  await expect(page.locator("#file-menu")).toContainText(
    "Laatste JSON-download",
  )
})

test("lokaal verwijderen vereist toestemming, is geblokkeerd bij een actieve schrijver en raakt de andere set niet", async ({
  page,
  context,
}) => {
  await start(page, "Behouden")
  const second = await context.newPage()
  await start(second, "Verwijderen")
  await submit(second, "Laatste wijziging")
  await expect(second.locator("[data-local]")).toHaveAttribute(
    "data-local",
    "saved",
  )
  const recovery = await context.newPage()
  await recovery.goto(second.url())
  await button(recovery, "Herstellen").click()
  const choice = recovery.getByLabel("Lokaal bestand")
  const deletingId = await choice
    .locator("option")
    .filter({ hasText: "Verwijderen" })
    .getAttribute("value")
  await choice.selectOption(deletingId!)
  const remove = button(recovery, "Lokale kopie verwijderen")
  recovery.once("dialog", (d) => d.accept())
  await remove.click()
  await expect(recovery.getByRole("alert")).toContainText(
    "open in een ander tabblad",
  )
  // A preview is not permission to discard changes made afterwards.
  await submit(second, "Nieuwere wijziging na herstelvoorbeeld")
  await expect(second.locator("[data-local]")).toHaveAttribute(
    "data-local",
    "saved",
  )
  await second.close()
  recovery.once("dialog", (d) => d.accept())
  await remove.click()
  await expect(recovery.getByRole("alert")).toContainText("intussen gewijzigd")
  await button(recovery, "Terug").click()
  await button(recovery, "Herstellen").click()
  recovery.once("dialog", (d) => d.dismiss())
  await remove.click()
  await expect(
    recovery.getByLabel("Lokaal bestand").locator("option"),
  ).toHaveCount(2)
  recovery.once("dialog", (d) => d.accept())
  await remove.click()
  await expect(recovery.getByLabel("Lokaal bestand")).toHaveCount(0)
  await page.close()
  await button(recovery, "Sessie herstellen").click()
  const file = await download(recovery)
  expect(file).toContain("Behouden")
  expect(file).not.toContain("Laatste wijziging")
})

test("eerste schrijfactie naast een oude herstelkopie bewaart beide gegevenssets", async ({
  page,
  context,
}) => {
  await start(page, "Oude indeling")
  const note = "Afspraak uit de vorige versie"
  await submit(page, note)
  await expect(page.locator("[data-local]")).toHaveAttribute(
    "data-local",
    "saved",
  )
  const journalUrl = page.url()
  const id = JSON.parse(await download(page)).dataSetId
  await expect(page.locator("[data-local]")).toHaveAttribute(
    "data-local",
    "saved",
  )
  // Recreate the historical single-snapshot format in this isolated browser.
  await page.evaluate(
    (id: string) =>
      new Promise<void>((resolve, reject) => {
        const req = indexedDB.open("olv-projectopvolging")
        req.onerror = () => reject(req.error)
        req.onsuccess = () => {
          const db = req.result
          const tx = db.transaction("session-snapshots", "readwrite")
          tx.oncomplete = () => {
            db.close()
            resolve()
          }
          tx.onabort = () => reject(tx.error)
          const store = tx.objectStore("session-snapshots")
          const snapshot = store.get("session:" + id)
          snapshot.onsuccess = () => {
            store.clear()
            store.put(snapshot.result, "active")
          }
        }
      }),
    id,
  )
  await page.close()
  const other = await context.newPage()
  await start(other, "Nieuwe indeling")
  await expect(other.locator("[data-local]")).toHaveAttribute(
    "data-local",
    "saved",
  )
  await other.reload()
  await button(other, "Herstellen").click()
  const select = other.getByLabel("Lokaal bestand")
  await expect(select.locator("option")).toHaveCount(2)
  await select.selectOption(id)
  await button(other, "Sessie herstellen").click()
  await other.getByRole("navigation", { name: "Hoofdnavigatie" }).waitFor()
  await other.goto(journalUrl)
  await expect(
    other.locator(".journal-entry").getByText(note, { exact: true }),
  ).toBeVisible()
})
