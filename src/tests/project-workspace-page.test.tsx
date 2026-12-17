import { budgetEnabled } from "../config/features"
import { fireEvent, render, screen, within } from "@testing-library/react"
import { RouterProvider } from "react-router-dom"
import { beforeEach, describe, expect, it } from "vitest"
import { createAppRouter } from "../app/routing"
import { useAppStore } from "../app/state/app-store"
import { createPortfolioTestSession, testIds } from "./test-data"

describe("projectwerkruimte met actieve weergaven", () => {
  beforeEach(() => {
    useAppStore.getState().reset()
    useAppStore.setState({
      session: createPortfolioTestSession(),
      loadedFileName: "portfolio-test.json",
    })
  })

  it("toont het journaal eerst en de actuele stand op Overzicht", async () => {
    window.location.hash = `#/projects/${testIds.projectOne}`
    render(<RouterProvider router={createAppRouter()} />)

    const navigation = await screen.findByRole("navigation", {
      name: "Projectdossierweergave",
    })
    expect(
      within(navigation)
        .getAllByRole("link")
        .map((link) => link.getAttribute("aria-label") ?? link.textContent),
    ).toEqual([
      "Journaal",
      "Acties",
      "Overzicht",
      "Planning",
      ...(budgetEnabled ? ["Budget"] : []),
      "Documenten",
    ])
    fireEvent.click(screen.getByRole("link", { name: "Overzicht" }))
    await screen.findByRole("region", { name: "Actuele stand" })
    expect(
      screen.getByRole("heading", { name: /Actieve topics/ }),
    ).toBeInTheDocument()
    expect(screen.getByRole("region", { name: "Actuele stand" })).toBeVisible()
    expect(
      screen.getByText("Dossierdetails").closest("details"),
    ).not.toHaveAttribute("open")
  })

  it("houdt gesloten topics bereikbaar zonder open topics en filtert hun inhoud", async () => {
    const session = createPortfolioTestSession()
    for (const topic of session.state.records.topics)
      topic.status = "Afgesloten"
    session.state.records.actions = []
    const { normalizeDomainState } = await import("../application/services")
    useAppStore.setState({
      session: {
        ...session,
        state: normalizeDomainState(session.state.records),
      },
    })
    window.location.hash = `#/projects/${testIds.projectOne}/journal`
    render(<RouterProvider router={createAppRouter()} />)
    fireEvent.click(await screen.findByText("2 gesloten topics"))
    expect(
      screen.getByRole("button", { name: /T-001.*Toegang spoed/ }),
    ).toBeVisible()
    fireEvent.click(screen.getByLabelText("Zoeken en filteren"))
    fireEvent.change(screen.getByLabelText("Journaal filteren"), {
      target: { value: "niet-bestaand-topic" },
    })
    expect(screen.getByText("Geen topics gevonden")).toBeVisible()
  })

  it("voegt een actie inline toe en opent contextuele topiceigenschappen", async () => {
    window.location.hash = `#/projects/${testIds.projectOne}/journal`
    render(<RouterProvider router={createAppRouter()} />)

    const composer = await screen.findByLabelText(
      "Nieuwe bijdrage aan Toegang spoed",
    )
    const shell = composer.closest(".journal-composer") as HTMLElement
    fireEvent.click(
      within(shell).getByRole("button", { name: "Soort bijdrage" }),
    )
    fireEvent.click(within(shell).getByRole("menuitem", { name: "Actie" }))
    fireEvent.change(composer, {
      target: { value: "Controleer branddoorgang" },
    })
    fireEvent.keyDown(composer, { key: "Enter" })

    expect(
      await screen.findByText("Controleer branddoorgang"),
    ).toBeInTheDocument()
    expect(useAppStore.getState().dirty).toBe(true)

    fireEvent.click(
      screen.getByRole("button", { name: /T-001.*Toegang spoed/ }),
    )
    expect(
      screen.getByRole("complementary", { name: "Topiceigenschappen" }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole("heading", { name: "Beslissing nodig" }),
    ).toBeInTheDocument()
    expect(screen.getByRole("combobox", { name: "Status" })).toHaveValue("Open")
  })

  it("maakt slashcommando's vindbaar tijdens typen", async () => {
    window.location.hash = `#/projects/${testIds.projectOne}/journal`
    render(<RouterProvider router={createAppRouter()} />)
    const composer = await screen.findByLabelText(
      "Nieuwe bijdrage aan Toegang spoed",
    )
    fireEvent.change(composer, { target: { value: "/a" } })
    expect(
      screen.getByRole("listbox", { name: "Journaalcommando's" }),
    ).toHaveTextContent("/actie")
    expect(
      screen.getByRole("listbox", { name: "Journaalcommando's" }),
    ).toHaveTextContent("/agendeer")
  })

  it("lijst projectacties zonder topic op en opent de gedeelde actie-editor", async () => {
    window.location.hash = `#/projects/${testIds.projectOne}/journal`
    render(<RouterProvider router={createAppRouter()} />)

    const section = await screen.findByRole("region", {
      name: "Algemene projectopvolging",
    })
    expect(
      within(section).getByText("Achterstallige actie"),
    ).toBeInTheDocument()

    fireEvent.click(
      within(section).getByRole("button", { name: "Achterstallige actie" }),
    )
    const panel = screen.getByRole("dialog", { name: "Actie bewerken" })
    expect(within(panel).getByLabelText("Titel")).toHaveValue(
      "Achterstallige actie",
    )
    expect(within(panel).getByLabelText("Prioriteit")).toBeInTheDocument()
    expect(within(panel).getByLabelText("Status")).toBeInTheDocument()
  })

  it("kiest actieve actoren voor vermeldingen en biedt Markdown-opmaak en voorbeeld", async () => {
    window.location.hash = `#/projects/${testIds.projectOne}/journal`
    render(<RouterProvider router={createAppRouter()} />)
    const composer = await screen.findByLabelText(
      "Nieuwe bijdrage aan Toegang spoed",
    )
    const shell = composer.closest(".journal-composer") as HTMLElement

    fireEvent.click(
      within(shell).getByRole("button", { name: "Persoon vermelden" }),
    )
    const actors = within(shell).getByRole("listbox", {
      name: "Actoren vermelden",
    })
    fireEvent.click(within(actors).getByRole("button", { name: /Anna/ }))
    fireEvent.click(
      within(shell).getByRole("button", { name: "Tag toevoegen" }),
    )
    expect(composer).toHaveValue("@Anna Coördinator #")
    expect(
      within(shell).getByRole("button", { name: "Link invoegen" }),
    ).toBeInTheDocument()
    fireEvent.click(
      within(shell).getByRole("button", { name: "Bijlagelink toevoegen" }),
    )
    expect(composer).toHaveValue("@Anna Coördinator # [bijlage](https://)")
    fireEvent.change(composer, { target: { value: "**Belangrijk**" } })
    fireEvent.click(within(shell).getByRole("button", { name: "Voorbeeld" }))
    expect(within(shell).getByLabelText("Markdownvoorbeeld")).toHaveTextContent(
      "Belangrijk",
    )
    fireEvent.click(within(shell).getByRole("button", { name: "Schrijven" }))
    fireEvent.click(within(shell).getByRole("button", { name: "Opmaak tonen" }))
    expect(
      within(shell).getByLabelText("Nieuwe bijdrage aan Toegang spoed"),
    ).toHaveTextContent("Belangrijk")
  })
})
