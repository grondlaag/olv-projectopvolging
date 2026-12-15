import { act, fireEvent, render, screen } from "@testing-library/react"
import { RouterProvider } from "react-router-dom"
import { describe, expect, it } from "vitest"
import { createAppRouter } from "../app/routing"

describe("hashrouting en applicatieshell", () => {
  it("toont alleen het startscherm op routes zonder actieve gegevensset", async () => {
    window.location.hash = "#/portfolio"
    const router = createAppRouter()
    render(<RouterProvider router={router} />)

    expect(
      await screen.findByRole("button", { name: "Herstellen" }),
    ).toBeInTheDocument()
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument()
    expect(screen.queryByText("Snel bereikbaar")).not.toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: "Sessie herstellen" }),
    ).not.toBeInTheDocument()
    fireEvent.keyDown(window, { key: "k", ctrlKey: true })
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument()

    await act(async () => router.navigate("/dashboard"))
    fireEvent.click(screen.getByRole("button", { name: "Nieuw" }))
    expect(
      await screen.findByRole("button", {
        name: "Leeg starten in Instellingen",
      }),
    ).toBeVisible()
    router.dispose()
  })
})
