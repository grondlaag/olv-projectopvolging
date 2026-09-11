import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import { RouterProvider } from "react-router-dom"
import { beforeEach, describe, expect, it } from "vitest"
import { createAppRouter } from "../app/routing"
import { useAppStore } from "../app/state/app-store"
import { compareDomainStates } from "../application/services"
import { JsonDataFileGateway } from "../infrastructure/json"
import { createPortfolioTestSession, testIds } from "./test-data"

describe("dagelijkse projectopvolging", () => {
  beforeEach(() => {
    useAppStore.getState().reset()
    useAppStore.setState({ session: createPortfolioTestSession() })
  })

  it("toont drie werkblokken en opent het projectdossier rechtstreeks", async () => {
    window.location.hash = "#/dashboard"
    const router = createAppRouter()
    render(<RouterProvider router={router} />)
    expect(
      await screen.findByRole("heading", { level: 1, name: "Mijn werk" }),
    ).toBeVisible()
    expect(
      screen.getByRole("region", { name: "Mijn open acties" }),
    ).toBeVisible()
    expect(
      screen.getByRole("region", { name: "Komende overlegmomenten" }),
    ).toBeVisible()
    const attention = screen.getByRole("region", {
      name: "Projecten die aandacht vragen",
    })
    expect(screen.queryByText(/Businessregel vereist/)).not.toBeInTheDocument()
    fireEvent.click(
      within(attention).getByRole("link", {
        name: /Renovatie verpleegafdeling/,
      }),
    )
    expect(
      await screen.findByRole("region", { name: "Actuele stand" }),
    ).toBeVisible()
    expect(window.location.hash).toBe(`#/projects/${testIds.projectOne}`)
    router.dispose()
  })

  it("bewaart opeenvolgende statusmomenten, beschermt conceptinvoer en overleeft JSON-heropening", async () => {
    window.location.hash = `#/projects/${testIds.projectOne}`
    const router = createAppRouter()
    render(<RouterProvider router={router} />)
    const before = structuredClone(
      useAppStore.getState().session!.state.records.updates,
    )
    const section = await screen.findByRole("region", { name: "Actuele stand" })
    for (const text of ["Voorontwerp besproken", "Uitvoering kan starten"]) {
      fireEvent.click(
        within(section).getByRole("button", {
          name: /Stand (vastleggen|bijwerken)/,
        }),
      )
      fireEvent.change(within(section).getByLabelText("Nieuwe actuele stand"), {
        target: { value: text },
      })
      fireEvent.change(within(section).getByLabelText("Auteur"), {
        target: { value: testIds.actorOne },
      })
      fireEvent.click(
        within(section).getByRole("button", { name: "Stand vastleggen" }),
      )
      expect(within(section).getByText(text)).toBeVisible()
    }
    expect(useAppStore.getState().session!.state.records.updates).toHaveLength(
      before.length + 2,
    )
    for (const update of before)
      expect(
        useAppStore.getState().session!.state.records.updates,
      ).toContainEqual(update)
    fireEvent.click(
      within(section).getByRole("button", { name: "Stand bijwerken" }),
    )
    fireEvent.change(within(section).getByLabelText("Nieuwe actuele stand"), {
      target: { value: "Niet bewaren" },
    })
    fireEvent.click(within(section).getByRole("button", { name: "Annuleren" }))
    const guard = screen.getByRole("alertdialog")
    fireEvent.click(
      within(guard).getByRole("button", { name: "Verder bewerken" }),
    )
    expect(within(section).getByLabelText("Nieuwe actuele stand")).toHaveValue(
      "Niet bewaren",
    )
    fireEvent.click(within(section).getByRole("button", { name: "Annuleren" }))
    fireEvent.click(screen.getByRole("button", { name: "Invoer verwerpen" }))
    const state = useAppStore.getState().session!.state
    const gateway = new JsonDataFileGateway()
    const exported = gateway.export(state)
    const reopened = await gateway.importText(exported.text, exported.fileName)
    expect(reopened.hasBlockingIssues).toBe(false)
    expect(compareDomainStates(state, reopened.state).equal).toBe(true)
    expect(
      reopened.state.indices.updateById.get(
        reopened.state.indices.projectById.get(testIds.projectOne)!
          .currentUpdateId!,
      )?.text,
    ).toBe("Uitvoering kan starten")
    router.dispose()
  })

  it("gebruikt inline actorbeheer in de inspector en beschermt ook wijzigingen na een eerdere save", async () => {
    window.location.hash = `#/portfolio?record=project:${testIds.projectOne}&weergave=all`
    const router = createAppRouter()
    render(<RouterProvider router={router} />)
    const panel = await screen.findByRole("dialog", {
      name: "Projecteigenschappen",
    })
    fireEvent.change(within(panel).getByLabelText("Titel"), {
      target: { value: "Bewaarde projecttitel" },
    })
    fireEvent.click(
      within(panel).getByRole("button", { name: "+ Nieuwe actor" }),
    )
    const actor = screen.getByRole("dialog", { name: "Nieuwe actor" })
    fireEvent.change(within(actor).getByLabelText("Naam"), {
      target: { value: "Nieuwe verantwoordelijke" },
    })
    fireEvent.click(
      within(actor).getByRole("button", { name: "Actor opslaan" }),
    )
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Nieuwe actor" }),
      ).not.toBeInTheDocument(),
    )
    expect(within(panel).getByLabelText("Titel")).toHaveValue(
      "Bewaarde projecttitel",
    )
    expect(
      within(panel).getByLabelText(/Projectcoördinator/),
    ).toHaveDisplayValue("Nieuwe verantwoordelijke")
    fireEvent.click(
      within(panel).getByRole("button", { name: "Wijzigingen opslaan" }),
    )
    await waitFor(() =>
      expect(
        within(panel).getByRole("button", { name: "Wijzigingen opslaan" }),
      ).toBeDisabled(),
    )
    fireEvent.change(within(panel).getByLabelText("Titel"), {
      target: { value: "Niet bewaarde titel" },
    })
    fireEvent.click(
      within(panel).getByRole("button", { name: "Paneel sluiten" }),
    )
    expect(await screen.findByRole("alertdialog")).toBeVisible()
    fireEvent.click(screen.getByRole("button", { name: "Invoer verwerpen" }))
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Projecteigenschappen" }),
      ).not.toBeInTheDocument(),
    )
    expect(
      useAppStore
        .getState()
        .session!.state.indices.projectById.get(testIds.projectOne)?.title,
    ).toBe("Bewaarde projecttitel")
    expect(window.location.hash).toContain("weergave=all")
    router.dispose()
  })
})
