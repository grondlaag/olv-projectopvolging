import type { Page } from "@playwright/test"

export async function chooseJson(page: Page) {
  const [chooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    page.getByRole("button", { name: "JSON openen", exact: true }).click(),
  ])
  return chooser
}
