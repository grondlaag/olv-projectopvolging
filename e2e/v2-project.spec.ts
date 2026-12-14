import { test, expect } from "@playwright/test"

test("v2 · van alleen een naam naar journaal en later details", async ({
  page,
}, info) => {
  await page.goto((process.env.VITE_BASE_PATH ?? "/") + "v2.html")
  const name = page.getByLabel("Projectnaam")
  await expect(name).toBeFocused()
  await expect(page.getByLabel("Projectcode")).not.toBeVisible()
  await expect(page.getByRole("textbox")).toHaveCount(1)
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 820 })
    expect(
      await page
        .getByRole("button", { name: "Aanmaken" })
        .evaluate((b) => b.scrollWidth <= b.clientWidth),
    ).toBe(true)
    await page.screenshot({ path: info.outputPath("start-" + width + ".png") })
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width)
  }
  await name.fill("Therapiehuis")
  await name.press("Enter")
  const update = page.getByLabel("Update")
  await expect(update).toBeFocused()
  await expect(
    page.getByRole("heading", { name: "001 Therapiehuis" }),
  ).toBeVisible()
  await update.fill("Eerste overleg")
  await update.press("Enter")
  await expect(page.getByRole("article")).toContainText("Eerste overleg")
  await page.getByText("Wijzig", { exact: true }).click()
  await update.fill("Geplande opmeting")
  await update.press("Enter")
  await expect(page.getByRole("article")).toContainText("Geplande opmeting")
  await page.getByRole("button", { name: "Bewerken" }).click()
  await page.getByLabel("Projectcode").fill("th-01")
  await page.getByLabel("Hoofdstuk").fill("Gebouwen")
  await page.getByLabel("Locatie").fill("Campus Noord")
  await page.getByRole("button", { name: "Bewaren" }).click()
  await expect(
    page.getByRole("heading", { name: "TH-01 Therapiehuis" }),
  ).toBeVisible()
  await page.reload()
  await page.getByRole("button", { name: /TH-01/ }).click()
  await expect(page.getByRole("article")).toHaveCount(1)
  await expect(page.getByRole("article")).toContainText("Geplande opmeting")
  await expect(page.getByText("Gebouwen · Campus Noord")).toBeVisible()
  await page.getByText("← Projecten").click()
  await page.getByRole("button", { name: "＋ Project" }).click()
  await name.fill("Tweede project")
  await page.getByText("Meer opties").click()
  await page.getByLabel("Projectcode").fill("TH-01")
  await page.getByRole("button", { name: "Aanmaken" }).click()
  await expect(page.getByRole("alert")).toContainText("al in gebruik")
  await expect(name).toHaveValue("Tweede project")
  await name.press("Escape")
  await expect(page.getByText("Tweede project")).toHaveCount(0)
})

test("v2 · twee tabbladen overschrijven elkaar niet", async ({
  page,
  context,
}) => {
  const other = await context.newPage()
  for (const tab of [page, other]) {
    await tab.goto((process.env.VITE_BASE_PATH ?? "/") + "v2.html")
    await expect(tab.getByLabel("Projectnaam")).toBeVisible()
  }
  await page.getByLabel("Projectnaam").fill("Eerste")
  await page.getByLabel("Projectnaam").press("Enter")
  await expect(page.getByLabel("Update")).toBeVisible()
  await other.getByLabel("Projectnaam").fill("Tweede")
  await other.getByLabel("Projectnaam").press("Enter")
  await expect(other.getByRole("alert")).toContainText("ander tabblad")
  await expect(other.getByLabel("Projectnaam")).toHaveValue("Tweede")
  await other.reload()
  await expect(other.getByText("Eerste")).toBeVisible()
})
