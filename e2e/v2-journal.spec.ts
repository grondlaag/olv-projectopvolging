import { test, expect } from "@playwright/test"
test("v2 · topics en acties rechtstreeks bewerken", async ({ page }, info) => {
  await page.goto((process.env.VITE_BASE_PATH ?? "/") + "v2.html")
  const btn = (name: string) => page.getByRole("button", { name, exact: true })
  await page.getByLabel("Projectnaam").fill("Therapiehuis")
  await btn("Aanmaken").click()
  await btn("＋ Topic").click()
  await page.getByLabel("Topictitel").fill("Buitenschrijnwerk")
  await page.getByLabel("Topictitel").press("Enter")
  await expect(btn("001 Buitenschrijnwerk")).toBeVisible()
  await expect(page.getByLabel("Update")).toBeFocused()
  await page.getByLabel("Update").fill("Controleer de draairichting")
  await page.getByLabel("Type bijdrage").selectOption("action")
  await btn("Eigenaar · Ik").click()
  await page.getByLabel("Zoek eigenaar").fill("Alex Test")
  await btn("＋ Alex Test toevoegen").click()
  await expect(btn("Eigenaar · Alex Test")).toBeVisible()
  await btn("Toevoegen").click()
  const article = page.getByRole("article")
  await expect(article).toContainText("Controleer de draairichting")
  await btn("Status · Open").click()
  await page.getByRole("button", { name: /Bezig/ }).click()
  await expect(btn("Status · Bezig")).toBeVisible()
  await btn("Prioriteit · Normaal").click()
  await page.getByRole("button", { name: /Hoog/ }).click()
  await expect(btn("Prioriteit · Hoog")).toBeVisible()
  await btn("Deadline").click()
  await page.getByLabel("Deadline kiezen").fill("2027-01-21")
  await btn("Toepassen").click()
  await expect(article).toContainText("21/01/2027")
  await btn("Vastzetten · Buitenschrijnwerk").click()
  await expect(page.locator(".topic").first()).toContainText(
    "Buitenschrijnwerk",
  )
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 800 })
    await btn("Eigenaar · Alex Test").click()
    await page.getByLabel("Zoek eigenaar").fill("ale")
    await expect(btn("Alex Test")).toBeVisible()
    await page.screenshot({ path: info.outputPath("action-" + width + ".png") })
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width)
    await page.getByLabel("Zoek eigenaar").press("Escape")
  }
  await page.getByLabel(/Verplaats ·/).selectOption({ label: "000 · Algemeen" })
  await expect(page.locator(".topic").last().getByRole("article")).toBeVisible()
  await page.setViewportSize({ width: 1200, height: 800 })
  await article.dragTo(btn("001 Buitenschrijnwerk"))
  await expect(
    page.locator(".topic").first().getByRole("article"),
  ).toBeVisible()
  await btn("← Projecten").click()
  await btn("Therapiehuis").click()
  const link = page.locator(".topic-link button").first()
  await expect(link).toContainText("Buitenschrijnwerk")
  const left = await link.evaluate(
    (el) =>
      el.getBoundingClientRect().left +
      parseFloat(getComputedStyle(el).paddingLeft),
  )
  expect(
    Math.abs(left - (await btn("Therapiehuis").boundingBox())!.x),
  ).toBeLessThan(2)
  await btn("Therapiehuis").dblclick()
  await expect(article).toContainText("Alex Test")
  await page.reload()
  await btn("Therapiehuis").click()
  await link.click()
  await expect(btn("001 Buitenschrijnwerk")).toHaveAttribute(
    "aria-pressed",
    "true",
  )
  await expect(btn("Status · Bezig")).toBeVisible()
  await expect(btn("Prioriteit · Hoog")).toBeVisible()
})
