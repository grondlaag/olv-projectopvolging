import { act, fireEvent, screen, waitFor, within } from "@testing-library/react"
import { beforeEach, describe, expect, it } from "vitest"
import { createAppRouter, renderRouter, click } from "./test-router"
import { useAppStore } from "../app/state/app-store"
import { createPortfolioTestSession, testIds } from "./test-data"

describe("actie-invoer en globale opvolging", () => {
  beforeEach(() => {
    useAppStore.getState().reset()
    useAppStore.setState({
      session: createPortfolioTestSession(),
      loadedFileName: "portfolio-test.json",
    })
  })

  it("maakt een journaalactie en volgt die zonder dubbel record globaal op", async () => {
    window.location.hash = `#/projects/${testIds.projectOne}/journal`
    const router = createAppRouter()
    await renderRouter(router)

    const composer = await screen.findByLabelText(
      "Nieuwe bijdrage aan Toegang spoed",
    )
    const composerShell = composer.closest(".journal-composer") as HTMLElement
    await click(
      within(composerShell).getByRole("button", { name: "Soort bijdrage" }),
    )
    await click(within(composerShell).getByRole("menuitem", { name: "Actie" }))
    fireEvent.change(composer, {
      target: { value: "Controleer medische toegang" },
    })
    fireEvent.keyDown(composer, { key: "Enter" })

    const editButton = await screen.findByRole("button", {
      name: /Inhoud van Controleer medische toegang bewerken/,
    })
    await click(editButton.closest(".journal-entry") as HTMLElement)
    const panel = screen.getByRole("dialog", { name: "Actie bewerken" })
    fireEvent.change(within(panel).getByLabelText("Eigenaar"), {
      target: { value: testIds.actorTwo },
    })
    fireEvent.change(within(panel).getByLabelText(/^Deadline/), {
      target: { value: "2026-08-30" },
    })
    await click(
      within(panel).getByRole("button", { name: "Wijzigingen opslaan" }),
    )

    await waitFor(() => {
      const matches = useAppStore
        .getState()
        .session!.state.records.actions.filter(
          (action) => action.title === "Controleer medische toegang",
        )
      expect(matches).toHaveLength(1)
      expect(matches[0]).toMatchObject({
        objectType: "Topic",
        objectId: testIds.topicCritical,
        ownerActorId: testIds.actorTwo,
        deadline: "2026-08-30",
      })
    })

    await act(async () => {
      await router.navigate("/actions")
    })
    expect(
      await screen.findByRole("heading", { name: "Acties" }),
    ).toBeInTheDocument()
    fireEvent.change(
      screen.getByLabelText("Status van Controleer medische toegang"),
      {
        target: { value: "Bezig" },
      },
    )
    await waitFor(() => {
      const state = useAppStore.getState().session!.state
      const action = state.records.actions.find(
        (candidate) => candidate.title === "Controleer medische toegang",
      )!
      expect(action.status).toBe("Bezig")
      expect(state.indices.actionHistoryByAction.get(action.id)).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            field: "status",
            previousValue: "Open",
            newValue: "Bezig",
          }),
        ]),
      )
    })
    router.dispose()
  })

  it("opent en sluit een actie rechtstreeks via de URL", async () => {
    const action = useAppStore.getState().session!.state.records.actions[0]!
    window.location.hash = `#/actions?actie=${action.id}`
    const router = createAppRouter()
    await renderRouter(router)

    expect(
      await screen.findByRole("dialog", { name: "Actie bewerken" }),
    ).toBeInTheDocument()
    expect(screen.getByLabelText("Titel")).toHaveValue(action.title)
    await click(screen.getByRole("button", { name: "Actiepaneel sluiten" }))
    await waitFor(() => expect(window.location.hash).toBe("#/actions"))
    router.dispose()
  })
})
