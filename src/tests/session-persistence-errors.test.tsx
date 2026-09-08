import { render, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { AppProviders } from "../app/providers/app-providers"
import { useAppStore } from "../app/state/app-store"
import { createDataSessionSnapshot } from "../application/services"
import { createPortfolioTestSession } from "./test-data"

const repository = vi.hoisted(() => ({
  load: vi.fn(),
  save: vi.fn(),
  clear: vi.fn(),
}))
vi.mock("../app/providers/session-persistence", () => ({
  sessionSnapshotRepository: repository,
}))

describe("zichtbare fouten bij lokaal herstel", () => {
  beforeEach(() => {
    repository.load.mockReset().mockResolvedValue(undefined)
    repository.save.mockReset().mockResolvedValue(undefined)
    repository.clear.mockReset().mockResolvedValue(undefined)
  })

  it("meldt leesfouten zonder een onbehandelde promise", async () => {
    repository.load.mockRejectedValue(new Error("denied"))
    render(
      <AppProviders>
        <p>Werkruimte</p>
      </AppProviders>,
    )
    await waitFor(() =>
      expect(useAppStore.getState().persistenceError).toContain(
        "kon niet worden gelezen",
      ),
    )
  })

  it("bewaart een onleesbaar snapshot voor expliciet herstel", async () => {
    const snapshot = createDataSessionSnapshot(
      createPortfolioTestSession(),
      true,
    )
    snapshot.schemaVersion = "99.0.0"
    repository.load.mockResolvedValue(snapshot)
    render(
      <AppProviders>
        <p>Werkruimte</p>
      </AppProviders>,
    )
    await waitFor(() =>
      expect(useAppStore.getState().persistenceError).toContain(
        "onbekende schemaversie",
      ),
    )
    expect(repository.clear).not.toHaveBeenCalled()
    expect(useAppStore.getState().session).toBeUndefined()
  })

  it("laat dirty state en records intact wanneer lokaal bewaren mislukt", async () => {
    const session = createPortfolioTestSession()
    useAppStore.setState({ session, dirty: true })
    repository.save.mockRejectedValue(new Error("quota"))
    render(
      <AppProviders>
        <p>Werkruimte</p>
      </AppProviders>,
    )
    await waitFor(() =>
      expect(useAppStore.getState().persistenceError).toContain(
        "Download nu een JSON-back-up",
      ),
    )
    expect(useAppStore.getState().dirty).toBe(true)
    expect(useAppStore.getState().session).toBe(session)
  })
})
