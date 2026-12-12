import { readFile } from "node:fs/promises"
import { expect, test } from "@playwright/test"

test("lange namen en bewerkpanelen blijven bereikbaar op smalle schermen", async ({
  page,
}) => {
  test.setTimeout(120_000)
  const source = JSON.parse(
    await readFile("src/tests/fixtures/json/small-valid.json", "utf8"),
  )
  const project = source.records.projects[0]
  const actor = source.records.actors[0]
  project.title =
    "Renovatie verpleegafdeling met tijdelijke toegang en gefaseerde ingebruikname"
  actor.displayName =
    "Coördinator multidisciplinaire infrastructuur en zorgcontinuïteit"
  await page.goto("/#/dashboard")
  await page.getByRole("button", { name: "JSON openen", exact: true }).click()
  const importer = page.getByRole("dialog", { name: "JSON-gegevensbestand" })
  await importer.locator('input[type="file"]').setInputFiles({
    name: "synthetic-overlap.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(source)),
  })
  await importer.getByRole("button", { name: "Bestand openen" }).click()

  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 740 })
    const headerOverlaps = await page
      .locator(".app-header")
      .evaluate((header) => {
        const brand = header
          .querySelector(".app-header__mark, .olv-file")!
          .getBoundingClientRect()
        const actions = header
          .querySelector(".app-header__session")!
          .getBoundingClientRect()
        return brand.right > actions.left + 1
      })
    expect(headerOverlaps, `appkop op ${width}px`).toBe(false)
    for (const record of [
      `project:${project.id}`,
      `actor:${actor.id}`,
      `file:${project.id}`,
    ]) {
      await page.evaluate((hash) => {
        window.location.hash = hash
      }, `#/portfolio?record=${record}`)
      const panel = page.getByRole("dialog")
      await expect(panel).toBeVisible()
      const collisions = await panel.evaluate((element) => {
        const panelBox = element.getBoundingClientRect()
        const problems: string[] = []
        const header = element.querySelector(".project-inspector__header")!
        const children = Array.from(header.children).map((child) =>
          child.getBoundingClientRect(),
        )
        if (
          children.length === 2 &&
          children[0]!.right > children[1]!.left + 1 &&
          children[0]!.left < children[1]!.right - 1 &&
          children[0]!.bottom > children[1]!.top + 1 &&
          children[0]!.top < children[1]!.bottom - 1
        )
          problems.push("paneltitel overlapt sluitknop")
        for (const field of element.querySelectorAll(
          "input, select, textarea, button",
        )) {
          const box = field.getBoundingClientRect()
          if (
            box.width &&
            (box.left < panelBox.left - 1 || box.right > panelBox.right + 1)
          )
            problems.push(`${field.tagName}: buiten paneel`)
        }
        if (panelBox.left < -1 || panelBox.right > window.innerWidth + 1)
          problems.push("paneel buiten scherm")
        return problems
      })
      expect(collisions, `${record} op ${width}px`).toEqual([])
      await page.screenshot({
        path: `test-results/overlap-${width}-${record.split(":")[0]}.png`,
      })
      if (record.startsWith("project:")) {
        const field = panel.getByLabel("Documenten-URL")
        await field.scrollIntoViewIfNeeded()
        await field.click()
        await expect(field).toBeFocused()
        await page.screenshot({
          path: `test-results/overlap-${width}-project-footer.png`,
        })
      }
      await panel
        .getByRole("button", { name: /^(Paneel sluiten|Sluiten)$/ })
        .click()
      await expect(panel).toHaveCount(0)
    }
  }
})
