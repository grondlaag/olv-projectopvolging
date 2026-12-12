import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { RouterProvider } from "react-router-dom"
import { beforeEach, describe, expect, it } from "vitest"
import { createAppRouter } from "../app/routing"
import { useAppStore } from "../app/state/app-store"
import { createPortfolioTestSession, testIds } from "./test-data"

describe("portfolio- en projectnavigatie", () => {
  beforeEach(() => {
    useAppStore.getState().reset()
    useAppStore.setState({ session: createPortfolioTestSession() })
  })

  it("opent een project met één klik op de typed projectregel", async () => {
    window.location.hash = "#/portfolio?weergave=all"
    const router = createAppRouter()
    render(<RouterProvider router={router} />)

    fireEvent.click(
      await screen.findByRole("button", {
        name: "PRJ-001 Renovatie verpleegafdeling eigenschappen openen",
      }),
    )

    expect(window.location.hash).toContain("#/portfolio?")
    expect(window.location.hash).toContain(
      `record=project%3A${testIds.projectOne}`,
    )
    expect(
      await screen.findByRole("dialog", {
        name: "Projecteigenschappen",
      }),
    ).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText("Titel"), {
      target: { value: "Renovatie verpleegafdeling compact" },
    })
    fireEvent.click(screen.getByRole("button", { name: "Wijzigingen opslaan" }))
    expect(
      screen.getByRole("dialog", { name: "Projecteigenschappen" }),
    ).toBeInTheDocument()
    await waitFor(() =>
      expect(
        useAppStore
          .getState()
          .session?.state.indices.projectById.get(testIds.projectOne)?.title,
      ).toBe("Renovatie verpleegafdeling compact"),
    )
    fireEvent.click(screen.getByRole("link", { name: "Open volledig dossier" }))
    expect(window.location.hash).toBe(`#/projects/${testIds.projectOne}`)
    router.dispose()
  })

  it("opent een geldige project-hashroute rechtstreeks", async () => {
    window.location.hash = `#/projects/${testIds.projectThree}`
    const router = createAppRouter()
    render(<RouterProvider router={router} />)

    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Beleidsproject energie",
      }),
    ).toBeInTheDocument()
    expect(screen.getByRole("link", { name: /^Journaal/ })).toHaveAttribute(
      "aria-current",
      "page",
    )
    router.dispose()
  })
})
