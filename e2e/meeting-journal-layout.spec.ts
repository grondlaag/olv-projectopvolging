import { chooseJson } from "./choose-json"
import { readFile } from "node:fs/promises"
import { expect, test } from "@playwright/test"

test("vrije agenda, doorlopend journaal en nieuw-markering blijven responsive", async ({
  page,
}) => {
  test.setTimeout(120_000)
  const data = JSON.parse(
    await readFile("src/tests/fixtures/json/small-valid.json", "utf8"),
  )
  const records = data.records
  const audit = records.projects[0].audit
  const id = (n: number) =>
    `ab000000-0000-4000-8000-${String(n).padStart(12, "0")}`
  records.chapters.push({
    ...records.chapters[0],
    id: id(1),
    code: "H9",
    title: "Technische infrastructuur",
    order: 9,
  })
  records.projects[1].chapterId = id(1)
  delete records.projects[1].clusterId
  records.clusters.push({
    ...records.clusters[0],
    id: id(3),
    chapterId: id(1),
    code: "C9",
    title: "Technische cluster",
  })
  const topics = [
    "Toegang en zorgcontinuïteit",
    "Technische afstemming",
    "Fasering en ingebruikname",
  ].map((title, index) => ({
    ...records.topics[0],
    id: id(10 + index),
    code: `T-${20 + index}`,
    title,
    projectId: records.projects[index === 1 ? 1 : 0].id,
    currentUpdateId: undefined,
  }))
  topics[1].parentType = "Cluster"
  topics[1].clusterId = id(3)
  delete topics[1].projectId
  records.topics.push(...topics)
  records.actions.push({
    id: id(60),
    audit,
    objectType: "Project",
    objectId: records.projects[1].id,
    code: "ACT-060",
    title: "Open actie buiten de agenda",
    ownerActorId: records.actors[0].id,
    status: "Open",
    priority: "Normaal",
  })
  const meetingId = id(2)
  records.meetings.push({
    id: meetingId,
    type: "Portfolio-overleg",
    scopeType: "Portfolio",
    title:
      "Overleg zorgcontinuïteit en technische infrastructuur tijdens de gefaseerde renovatie",
    date: "2026-09-08",
    status: "Concept",
    chairActorId: records.actors[0].id,
    audit,
  })
  records.agendaItems.push(
    ...topics.map((topic, index) => ({
      id: id(30 + index),
      meetingId,
      order: index + 1,
      title: topic.title,
      discussionStatus: "Te bespreken",
      objectType: "Topic",
      objectId: topic.id,
      audit,
    })),
  )
  records.updates.push({
    audit,
    type: "Update",
    date: "2026-01-15",
    authorActorId: records.actors[0].id,
    id: id(50),
    objectType: "Topic",
    objectId: topics[0].id,
    text: "Bestaande historiek vóór het overleg",
    meetingId: undefined,
  })
  await page.goto("/#/dashboard")
  const chooser1 = await chooseJson(page)
  const importer = page.getByRole("dialog", { name: "JSON-gegevensbestand" })
  await chooser1.setFiles({
    name: "synthetic-meeting.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(data)),
  })
  await expect(importer.getByText("Geen blokkerende fouten")).toBeVisible()
  await importer
    .getByLabel("Werken als")
    .selectOption({ label: "Testcoördinator" })
  await importer.getByRole("button", { name: "Bestand openen" }).click()
  await page.evaluate((hash) => {
    window.location.hash = hash
  }, `#/meetings/${meetingId}`)
  await expect(page.locator(".meeting-agenda-groups > details")).toHaveCount(3)
  await page
    .getByRole("button", { name: `${topics[2].title} verslepen` })
    .dragTo(page.locator(`[data-agenda-id="${id(31)}"]`))
  expect(
    await page
      .locator(".meeting-agenda-groups li")
      .evaluateAll((items) =>
        items.map((item) => item.getAttribute("data-agenda-id")),
      ),
  ).toEqual([id(30), id(32), id(31)])
  await expect(page.locator(".meeting-agenda-groups > details")).toHaveCount(2)
  const agendaPdf = page.waitForEvent("download")
  await page.getByRole("button", { name: "Agenda PDF", exact: true }).click()
  await (await agendaPdf).saveAs("test-results/meeting-agenda-layout.pdf")
  await page.getByRole("button", { name: /^Overleg \d/ }).click()
  await expect(
    page.getByRole("navigation", { name: "Agenda tijdens overleg" }),
  ).not.toBeVisible()
  await page.getByText("Te bespreken punten (3)", { exact: true }).click()
  await expect(
    page.getByRole("navigation", { name: "Agenda tijdens overleg" }),
  ).toBeVisible()
  await page.getByText("Te bespreken punten (3)", { exact: true }).click()
  await expect(
    page.getByText("Bestaande historiek vóór het overleg"),
  ).toBeVisible()
  for (const topic of topics)
    await expect(
      page.getByLabel(`Nieuwe bijdrage aan ${topic.title}`),
    ).toBeVisible()
  const composer = page.getByLabel(`Nieuwe bijdrage aan ${topics[0].title}`)
  const clusterComposer = page.getByLabel(
    `Nieuwe bijdrage aan ${topics[1].title}`,
  )
  await clusterComposer.fill("Nieuwe bijdrage aan clustertopic")
  await clusterComposer.press("Enter")
  await expect(
    page.getByText("Nieuwe bijdrage aan clustertopic", { exact: true }),
  ).toBeVisible()
  await composer.fill("Nieuw besproken tijdens dit overleg")
  await composer.press("Enter")
  await composer.fill("/actie Nieuwe actie voor de verantwoordelijke")
  await composer.press("Enter")
  const actions = page.getByRole("region", {
    name: "Openstaande acties",
    exact: true,
  })
  await expect(
    actions.getByText(/Nieuwe actie voor de verantwoordelijke/),
  ).toBeVisible()
  await expect(actions.getByText(/Open actie buiten de agenda/)).toHaveCount(0)
  await expect(
    actions.getByLabel("Verantwoordelijke", { exact: true }),
  ).toHaveValue("")
  await expect(
    page.locator(".meeting-entry-new .markdown-content").first(),
  ).toHaveCSS("font-weight", "700")
  await page
    .getByRole("button", {
      name: `+ Nieuw topic in ${records.projects[0].title}`,
      exact: true,
    })
    .first()
    .click()
  const topicPanel = page.getByRole("dialog", { name: "Nieuw topic" })
  await topicPanel
    .getByLabel("Titel", { exact: true })
    .fill("Nieuw onderwerp tijdens vergadering")
  await topicPanel
    .getByLabel("Context (optioneel)", { exact: true })
    .fill("Tijdens het overleg vastgesteld aandachtspunt.")
  await topicPanel.getByRole("button", { name: "Topic opslaan" }).click()
  await expect(
    page.getByText("Nieuw topic in dit overleg", { exact: true }),
  ).toBeVisible()
  for (const width of [1440, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 })
    for (const mode of ["prepare", "process", "report"]) {
      if (mode === "report") {
        if (width <= 600)
          await page.locator(".mc-nav").getByText("Meer").click()
        await page
          .getByRole("button", { name: "Conceptverslag opbouwen" })
          .click()
        await expect(
          page
            .locator(".meeting-report-stream .meeting-entry-new")
            .filter({ hasText: "Nieuw besproken tijdens dit overleg" }),
        ).toBeVisible()
      } else
        await page
          .getByRole("button", {
            name: mode === "prepare" ? /^Agenda \d/ : /^Overleg \d/,
          })
          .click()
      if (mode === "prepare") {
        if (width === 1440) {
          const pdf = page.waitForEvent("download")
          await page
            .getByRole("button", { name: "Agenda PDF", exact: true })
            .click()
          await (await pdf).saveAs("test-results/meeting-agenda-follow-up.pdf")
        }
        const follow = page.getByRole("region", { name: "Acties opvolgen" })
        await expect(
          page.locator(".meeting-agenda ~ .agenda-follow-up"),
        ).toHaveCount(1)
        await expect(
          follow.getByText(/Nieuwe actie voor de verantwoordelijke/),
        ).toHaveCount(1)
        await expect(follow).not.toContainText("Open actie buiten de agenda")
        await follow.getByRole("button", { name: "Selectie aanpassen" }).click()
        await expect(
          follow.getByRole("checkbox", {
            name: /Nieuwe actie voor de verantwoordelijke/,
          }),
        ).toBeChecked()
        await follow.getByRole("button", { name: "Klaar" }).click()
      }
      await page.evaluate(() => {
        window.scrollTo(0, 0)
        ;(document.activeElement as HTMLElement)?.blur()
      })
      await page.screenshot({
        path: `test-results/meeting-${mode}-${width}.png`,
        fullPage: true,
      })
      if (mode === "process")
        await page
          .locator(".meeting-open-actions")
          .screenshot({ path: `test-results/meeting-actions-${width}.png` })
      const overflow = await page.evaluate(() => ({
        fits: document.documentElement.scrollWidth <= innerWidth + 1,
        elements: [...document.querySelectorAll("body *")]
          .filter(
            (element) => element.getBoundingClientRect().right > innerWidth + 1,
          )
          .map((element) => `${element.tagName}.${element.className}`)
          .slice(-20),
      }))
      expect(
        overflow.fits,
        `${mode} ${width}px: ${overflow.elements.join(", ")}`,
      ).toBe(true)
    }
  }
  await expect(page.locator(".meeting-report-stream")).not.toContainText(
    "Bestaande historiek vóór het overleg",
  )
  await expect(page.locator(".meeting-report-stream")).not.toContainText(
    "Open actie buiten de agenda",
  )
  await page.getByRole("button", { name: /^Overleg \d/ }).click()
  await composer.fill("Laatste inhoudelijke correctie")
  await composer.press("Enter")
  await page.getByRole("button", { name: /^Verslag \d/ }).click()
  await page.getByLabel("Overlegacties").click()
  await expect(
    page.getByRole("button", { name: "Definitief maken" }),
  ).toBeDisabled()
  await page.keyboard.press("Escape")
  await expect(page.getByRole("button", { name: "Verslag PDF" })).toHaveCount(0)
  await page.getByRole("button", { name: "Concept actualiseren" }).click()
  await expect(page.locator(".meeting-report-stream")).toContainText(
    "Laatste inhoudelijke correctie",
  )
  const reportPdf = page.waitForEvent("download")
  await page.getByRole("button", { name: "Verslag PDF", exact: true }).click()
  await (await reportPdf).saveAs("test-results/meeting-report-layout.pdf")
})
