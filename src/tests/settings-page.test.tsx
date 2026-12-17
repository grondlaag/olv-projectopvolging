import {
  act,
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
import { JsonDataFileGateway } from "../infrastructure/json"

describe("volwaardige instellingenpagina", () => {
  beforeEach(() => {
    useAppStore.getState().reset()
    const session = new JsonDataFileGateway().createNewSession()
    useAppStore.setState({
      session: { ...session, origin: "import" },
      loadedFileName: "instellingen-test.json",
      dirty: false,
    })
    window.location.hash = "#/settings"
  })

  it("start leeg, verwerkt Excel als één wijziging en bewaart de voorkeuren", async () => {
    const gateway = new JsonDataFileGateway()
    const records = () => useAppStore.getState().session!.state.records
    expect(records().actors).toHaveLength(0)
    expect(records().choiceLists).toHaveLength(0)
    render(<RouterProvider router={createAppRouter()} />)
    fireEvent.click(
      await screen.findByRole("tab", { name: "Algemeen" }, { timeout: 5000 }),
    )
    const entry = await screen.findByLabelText(
      "Nieuwe actornaam",
      {},
      { timeout: 5000 },
    )
    expect(entry).toHaveAttribute("autocomplete", "off")
    const paste = (v: string) =>
      fireEvent.paste(entry, { clipboardData: { getData: () => v } })
    paste("Test A\nTest B\t\t\tinvalid")
    expect(records().actors).toHaveLength(0)
    paste("Test A\tTeam A\nTest B\tTeam B")
    expect(records().actors).toHaveLength(2)
    expect(screen.queryByRole("columnheader", { name: "Ik" })).toBeNull()
    fireEvent.click(screen.getByRole("tab", { name: "Mijn werk" }))
    fireEvent.change(screen.getByLabelText("Huidige actor"), {
      target: { value: records().actors[1]!.id },
    })
    fireEvent.click(screen.getByRole("tab", { name: "Planning" }))
    fireEvent.change(screen.getByLabelText("Planning openen per"), {
      target: { value: "year" },
    })
    fireEvent.click(screen.getByRole("tab", { name: "Portfolio" }))
    fireEvent.click(screen.getByRole("tab", { name: "Velden" }))
    fireEvent.click(screen.getByLabelText("Keuzes voor Site"))
    const site = screen.getByLabelText("Keuzes Site")
    fireEvent.change(site, { target: { value: "Campus" } })
    fireEvent.click(screen.getByRole("button", { name: "Keuzes opslaan" }))
    expect(records().choiceLists[0]?.label).toBe("Campus")
    const file = gateway.export(useAppStore.getState().session!.state)
    const next = await gateway.importText(file.text, file.fileName)
    expect(next.hasBlockingIssues).toBe(false)
    expect(records().config[0]?.currentActorId).toBe(records().actors[1]?.id)
    expect(next.state.records.config[0]?.currentActorId).toBeUndefined()
    expect(next.state.records.config[0]?.planningZoom).toBe("year")
  })
  it("voegt hoofdstuk, cluster, actor en keuzewaarde toe", async () => {
    const router = createAppRouter()
    render(<RouterProvider router={router} />)

    expect(
      await screen.findByRole(
        "heading",
        { name: "Instellingen" },
        { timeout: 5_000 },
      ),
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole("link", { name: "Structuur beheren" }))
    fireEvent.click(await screen.findByText("＋ Groep", {}, { timeout: 5000 }))
    const add = (name: string) => {
      const input = screen.getByLabelText("Groepsnaam")
      fireEvent.change(input, { target: { value: name } })
      fireEvent.submit(input.closest("form")!)
    }
    add("Digitale infrastructuur")
    fireEvent.click(
      screen.getByLabelText("Subgroep onder Digitale infrastructuur"),
    )
    add("Digitale werkplek")
    await act(async () => {
      await router.navigate("/settings")
    })
    await screen.findByRole("tab", { name: "Algemeen" })

    fireEvent.click(screen.getByRole("tab", { name: "Algemeen" }))
    expect(window.location.hash).toContain("tab=actors")
    expect(screen.queryByRole("button", { name: "+ Actor" })).toBeNull()
    const actor = screen.getByLabelText("Nieuwe actornaam")
    fireEvent.change(actor, { target: { value: "Nieuwe beheerder" } })
    fireEvent.keyDown(actor, { key: "Enter" })
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    )

    fireEvent.click(screen.getByRole("tab", { name: "Overleg" }))
    expect(window.location.hash).toContain("tab=choices")
    fireEvent.click(screen.getAllByRole("button", { name: "+ Waarde" })[0]!)
    const dialog = screen.getByRole("dialog", { name: "Nieuwe keuzewaarde" })
    fireEvent.change(within(dialog).getByLabelText("Keuzelijst"), {
      target: { value: "meeting-type" },
    })
    fireEvent.change(within(dialog).getByLabelText("Technische sleutel"), {
      target: { value: "werfoverleg" },
    })
    fireEvent.change(within(dialog).getByLabelText("Label"), {
      target: { value: "Werfoverleg" },
    })
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Waarde toevoegen" }),
    )

    await waitFor(() => {
      const state = useAppStore.getState()
      expect(state.session?.state.records.chapters[1]?.parentGroupId).toBe(
        state.session?.state.records.chapters[0]?.id,
      )
      expect(state.session?.state.records.actors).toHaveLength(1)
      expect(
        state.session?.state.records.choiceLists.some(
          (item) => item.valueKey === "werfoverleg",
        ),
      ).toBe(true)
      expect(state.dirty).toBe(true)
    })
    router.dispose()
  })
})

it("voegt een Excelblok atomair toe binnen het team, ook bij meerdere teams", async () => {
  useAppStore.getState().reset()
  const session = new JsonDataFileGateway().createNewSession()
  useAppStore.setState({
    session: { ...session, origin: "import" },
    loadedFileName: "teams.json",
    dirty: false,
  })
  window.location.hash = "#/settings?tab=actors"
  render(<RouterProvider router={createAppRouter()} />)
  const empty = await screen.findByLabelText("Nieuwe actornaam")
  fireEvent.paste(empty, {
    clipboardData: {
      getData: () => "Test A\tBureau\tRol\t\tIntern\tBouw; Techniek\n",
    },
  })
  const entry = screen.getByLabelText("Nieuwe actornaam · Bouw")
  const records = () => useAppStore.getState().session!.state.records.actors
  fireEvent.paste(entry, {
    clipboardData: { getData: () => "Test B\nTest C\t\t\tgeen-email" },
  })
  expect(records()).toHaveLength(1)
  fireEvent.paste(entry, {
    clipboardData: {
      getData: () => "Test B\nTest C\t\t\t\tIntern\tbouw; Techniek",
    },
  })
  expect(records()).toHaveLength(3)
  expect(records()[1]?.teams).toEqual(["Bouw"])
  expect(records()[2]?.teams).toEqual(["Bouw", "Techniek"])
  expect(screen.getAllByLabelText("Naam · Test C")).toHaveLength(2)
  fireEvent.click(screen.getAllByLabelText("Naam · Test C")[0]!)
  expect(
    screen
      .getAllByLabelText("Naam · Test C")
      .every((el) => el.closest("tr")?.dataset.selected === "true"),
  ).toBe(true)
})
