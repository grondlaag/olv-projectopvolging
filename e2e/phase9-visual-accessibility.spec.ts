import { chooseJson } from "./choose-json"
import { budgetEnabled } from "../src/config/features"
import { resolve } from "node:path"
import { expect, test, type Page } from "@playwright/test"

async function assertAccessibleSurface(page: Page) {
  await expect(
    page.locator("main h1, .dossier-bar h1, .module-heading h1").first(),
  ).toBeVisible()
  const unnamedButtons = await page
    .locator("button:visible")
    .evaluateAll(
      (buttons) =>
        buttons.filter(
          (button) =>
            !button.textContent?.trim() &&
            !button.getAttribute("aria-label") &&
            !button.getAttribute("title"),
        ).length,
    )
  const unlabelledFields = await page
    .locator(
      'input:visible:not([type="hidden"]), select:visible, textarea:visible',
    )
    .evaluateAll(
      (fields) =>
        fields.filter(
          (field) =>
            !(field as HTMLInputElement).labels?.length &&
            !field.getAttribute("aria-label") &&
            !field.getAttribute("aria-labelledby"),
        ).length,
    )
  const hasDocumentOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 1,
  )
  const overflowSources = hasDocumentOverflow
    ? await page.locator("body *").evaluateAll((elements) =>
        elements
          .map((element) => ({
            element: `${element.tagName.toLocaleLowerCase()}${element.className ? `.${String(element.className).replaceAll(" ", ".")}` : ""}`,
            right: Math.round(element.getBoundingClientRect().right),
            width: Math.round(element.getBoundingClientRect().width),
          }))
          .filter((item) => item.right > window.innerWidth + 1)
          .slice(0, 8),
      )
    : []
  expect(unnamedButtons).toBe(0)
  expect(unlabelledFields).toBe(0)
  expect(hasDocumentOverflow, JSON.stringify(overflowSources)).toBe(false)
  if (
    (await page.locator(".project-dossier-header").count()) &&
    page.viewportSize()!.width <= 640
  )
    await expect(page.getByLabel("Bestandsmenu")).toBeVisible()
  else
    await expect(
      page.getByRole("button", { name: "JSON opslaan" }),
    ).toBeVisible()
}

async function navigateWithinApp(page: Page, route: string) {
  const hash = new URL(route, "http://local").hash
  await page.evaluate((nextHash) => {
    window.location.hash = nextHash
  }, hash)
  await expect(page).toHaveURL(new RegExp(`${hash.replaceAll("/", "\\/")}$`))
}

test("fase 9 productiepreview blijft rustig, responsive en toetsenbordbruikbaar", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1920, height: 1080 })
  await page.goto("/#/dashboard")
  const chooser1 = await chooseJson(page)
  const importDialog = page.getByRole("dialog", {
    name: "JSON-gegevensbestand",
  })
  await chooser1.setFiles(
    resolve(process.cwd(), "src/tests/fixtures/json/small-valid.json"),
  )
  await expect(importDialog.getByText("Geen blokkerende fouten")).toBeVisible()
  await expect
    .poll(() =>
      importDialog.evaluate((dialog) =>
        dialog.contains(document.activeElement),
      ),
    )
    .toBe(true)
  await importDialog.getByRole("button", { name: "Bestand openen" }).click()
  await assertAccessibleSurface(page)
  await page.screenshot({
    path: "test-results/phase9-visual-1920-dashboard.png",
    fullPage: true,
  })

  const skipLink = page.getByRole("button", { name: "Ga naar inhoud" })
  await skipLink.focus()
  await expect(skipLink).toBeFocused()
  await page.keyboard.press("Enter")
  await expect(page.locator("#main-content")).toBeFocused()

  await page.keyboard.press("Control+K")
  const globalSearch = page.getByRole("combobox", { name: "Globaal zoeken" })
  await expect(globalSearch).toBeFocused()
  await globalSearch.fill("PRJ-001")
  await expect(page.getByRole("listbox")).toBeVisible()
  await globalSearch.press("Enter")
  await expect(
    page.getByRole("heading", { name: "Synthetisch renovatieproject" }),
  ).toBeVisible()
  const projectRoute = `/${new URL(page.url()).hash}`
  const topicRoute = `${projectRoute}/topics/60000000-0000-4000-8000-000000000001`

  const surfaces = [
    {
      width: 1440,
      name: "portfolio",
      route: "/#/portfolio",
      heading: "Portfolio",
    },
    {
      width: 1280,
      name: "project",
      route: projectRoute,
      heading: "Synthetisch renovatieproject",
    },
    {
      width: 1024,
      name: "journal",
      route: topicRoute,
      heading: "Synthetisch renovatieproject",
    },
    {
      width: 768,
      name: "actions",
      route: "/#/actions",
      heading: "Acties",
    },
    {
      width: 1280,
      name: "planning",
      route: "/#/planning",
      heading: "Planning",
    },
    ...(budgetEnabled
      ? [
          {
            width: 1024,
            name: "budget",
            route: "/#/budget",
            heading: "Budget",
          },
        ]
      : []),
    {
      width: 768,
      name: "meetings",
      route: "/#/meetings",
      heading: "Overleg",
    },
  ] as const

  for (const surface of surfaces) {
    await page.setViewportSize({ width: surface.width, height: 1000 })
    await navigateWithinApp(page, surface.route)
    await expect(
      page.getByRole("heading", {
        level: "level" in surface ? surface.level : 1,
        name: surface.heading,
      }),
    ).toBeVisible()
    if (
      ["portfolio", "actions", "planning", "budget", "meetings"].includes(
        surface.name,
      )
    ) {
      if (surface.name === "portfolio") {
        await expect(page.locator(".kpi-strip")).toHaveCount(0)
        await expect(page.locator(".sheet-foot")).toContainText("projecten")
      } else if (surface.name === "meetings") {
        await expect(page.locator(".kpi-strip")).toHaveCount(0)
        await expect(
          page.getByRole("button", { name: "+ Ad hoc" }),
        ).toBeVisible()
        await expect(
          page.getByRole("button", { name: "Nieuw", exact: true }),
        ).toBeVisible()
      } else await expect(page.locator(".kpi-strip")).toBeVisible()
      if (surface.name === "portfolio") {
        await expect(
          page.getByRole("button", { name: "Filters", exact: true }),
        ).toBeVisible()
      } else {
        const filterRegion = page.getByRole("region", { name: "Filters" })
        await expect(filterRegion).toBeVisible()
        await expect(filterRegion.locator("details")).not.toHaveAttribute(
          "open",
          "",
        )
      }
    }
    await assertAccessibleSurface(page)
    await page.screenshot({
      path: `test-results/phase9-visual-${surface.width}-${surface.name}.png`,
      fullPage: true,
    })
  }

  await page.setViewportSize({ width: 1024, height: 1000 })
  await navigateWithinApp(page, topicRoute)
  const topic = page.locator(".journal-topic").filter({
    hasText: "Tijdelijke toegang",
  })
  await expect(
    topic.getByLabel("Nieuwe bijdrage aan Tijdelijke toegang"),
  ).toBeVisible()
  await expect(topic.getByLabel("Soort bijdrage")).toBeVisible()
})
