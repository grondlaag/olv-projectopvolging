import { test, expect } from "@playwright/test"
test("v2 · van Mijn werk naar planning, overleg, journaal en definitief verslag", async ({
  page,
}, info) => {
  await page.goto((process.env.VITE_BASE_PATH ?? "/") + "v2.html")
  const btn = (name: string) => page.getByRole("button", { name, exact: true })
  const tab = async (name: string) => {
    if (
      ["Planning", "Personen"].includes(name) &&
      (await btn("Meer").isVisible())
    )
      await btn("Meer").click()
    await page
      .getByRole("navigation")
      .getByRole("button", { name, exact: true })
      .click()
  }
  await page.getByLabel("Projectnaam").fill("Therapiehuis")
  await btn("Aanmaken").click()
  await expect(page.getByLabel("Update")).toBeVisible()
  await tab("Mijn werk")
  await page.getByLabel("Nieuwe bijdrage").fill("Controle deuren")
  await btn("Project en topic").click()
  await page.getByLabel("Zoek project of topic").fill("therap")
  await page.getByLabel("Zoek project of topic").press("Enter")
  await btn("Toevoegen").click()
  await expect(btn("Controle deuren")).toBeVisible()
  await tab("Planning")
  await page.locator(".period summary").click()
  await page.getByLabel("Start", { exact: true }).fill("2027-01-03")
  await page.getByLabel("Einde", { exact: true }).fill("2027-01-08")
  await btn("Bewaren").click()
  await expect(page.locator(".period summary")).toContainText("08/01/2027")
  await btn("Deadline").click()
  await page.getByLabel("Deadline kiezen").fill("2027-01-05")
  await btn("Toepassen").click()
  await expect(btn("Deadline · 2027-01-05")).toBeVisible()
  await tab("Personen")
  await page.getByLabel("Naam", { exact: true }).fill("Testpersoon")
  await btn("Toevoegen").click()
  await expect(page.getByText("Testpersoon", { exact: false })).toBeVisible()
  await tab("Overleg")
  await page.getByLabel("Naam overleg").fill("Bouwteam")
  await btn("Aanmaken").click()
  await page.getByLabel("Nieuwe bijdrage").fill("Opmeting besproken")
  await btn("Toevoegen").click()
  await expect(page.locator(".work-row")).toHaveCount(1)
  await tab("Acties")
  await btn("Eigenaar · Ik").click()
  await btn("Testpersoon").click()
  await expect(btn("Eigenaar · Testpersoon")).toBeVisible()
  await btn("Agenderen · Controle deuren").click()
  await page.getByRole("button", { name: /^Bouwteam/ }).click()
  await expect(page.locator(".schedule .trigger")).toContainText("✓")
  await tab("Overleg")
  await page.getByRole("button", { name: /^Bouwteam/ }).click()
  await btn("Controle deuren").click()
  await page.getByLabel("Tekst wijzigen").fill("Deuren nakijken")
  await btn("Bewaar").click()
  await expect(btn("Deuren nakijken")).toBeVisible()
  await page.locator(".source").last().click()
  await expect(page.getByRole("article")).toContainText("Deuren nakijken")
  await expect(btn("Agenderen · Deuren nakijken")).toContainText("✓")
  await btn("← Overleg").click()
  await btn("Definitief maken").click()
  await btn("Verslag vastleggen").click()
  const report = page.locator(".minutes > pre:not(.print-only)")
  await expect(report).toContainText("Testpersoon")
  await expect(report).toContainText("05/01/2027")
  const snapshot = await report.innerText()
  expect(snapshot.indexOf("Opmeting besproken")).toBeLessThan(
    snapshot.indexOf("Deuren nakijken"),
  )
  await tab("Acties")
  await btn("Status · Open").click()
  await page.getByRole("button", { name: /✓ Afgerond/ }).click()
  await expect(btn("Afgerond 1")).toBeVisible()
  await page.reload()
  await tab("Overleg")
  await page.getByRole("button", { name: /^Bouwteam/ }).click()
  await expect(report).toHaveText(snapshot)
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 820 })
    for (const screen of [
      "Mijn werk",
      "Projecten",
      "Acties",
      "Planning",
      "Overleg",
      "Personen",
    ]) {
      await tab(screen)
      if (screen === "Acties") await btn("Afgerond 1").click()
      await page.screenshot({ path: info.outputPath(screen + width + ".png") })
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
        screen,
      ).toBeLessThanOrEqual(width)
    }
  }
})
