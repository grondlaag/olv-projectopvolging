// @vitest-environment node
import { describe, it, expect } from "vitest"
import {
  compareDomainStates,
  validateDomainIntegrity,
} from "../application/services"
import {
  archivedProjectChoices,
  projectFields,
  moveProjectField,
  projectFieldError,
  portfolioFieldLabels,
  setProjectChoices,
  setProjectFieldFlags,
} from "../application/services/project-fields"
import {
  customization,
  deleteCustomField,
  fieldUsage,
  savePortfolioView,
  saveCustomValues,
  saveField,
} from "../application/services/customization-service"
import { editPortfolio } from "../application/services/portfolio-edit"
import { JsonDataFileGateway } from "../infrastructure/json"
import type { UUID, CustomFieldDefinition } from "../domain"
import { createPortfolioTestSession, testIds } from "./test-data"
import { projectFieldLayoutSchema } from "../validation/customization"

const own = (name: string): CustomFieldDefinition => ({
  name,
  entity: "projects",
  id: crypto.randomUUID() as UUID,
  order: 0,
  archived: false,
  showInDetail: true,
  required: false,
  type: "text",
  options: [],
  description: "",
  availableInPortfolio: true,
})
const id = testIds.projectOne
describe("Instelbare projectvelden", () => {
  it("behoudt de oorspronkelijke velden zonder configuratie en beschermt kernvelden", () => {
    const { state } = createPortfolioTestSession()
    expect(projectFields(state.records)).toHaveLength(12)
    expect(
      projectFields(state.records).every(
        (f) => !f.required && f.showInDetail && f.availableInPortfolio,
      ),
    ).toBe(true)
    expect(customization(state.records).projectFields).toBeUndefined()
    const rule = {
      key: "site",
      showInDetail: true,
      required: true,
      availableInPortfolio: false,
      strict: false,
    }
    for (const rules of [
      [{ ...rule, key: "title" }],
      [{ ...rule, showInDetail: false }],
      [{ ...rule, key: "size", strict: true }],
      [rule, rule],
    ]) {
      expect(
        projectFieldLayoutSchema.safeParse({ order: [], rules }).success,
      ).toBe(false)
    }
    expect(
      projectFieldLayoutSchema.safeParse({ order: ["site", "site"], rules: [] })
        .success,
    ).toBe(false)
    expect(() =>
      moveProjectField(state, crypto.randomUUID() as UUID, "site"),
    ).toThrow()
  })
  it("laat fiche en portfolio onafhankelijk werken en valideert alleen bewerkte cellen bij plakken", () => {
    const { state } = createPortfolioTestSession()
    const first = setProjectFieldFlags(state, "department", { required: true })
    const second = setProjectFieldFlags(first, "coordinatorActorId", {
      availableInPortfolio: false,
    })
    const third = setProjectFieldFlags(second, "site", { showInDetail: false })
    const columns = portfolioFieldLabels(projectFields(third.records))
    expect(columns.has("site")).toBe(true)
    expect(columns.has("coordinator")).toBe(false)
    expect(() =>
      setProjectFieldFlags(third, "department", { showInDetail: false }),
    ).toThrow(/zichtbaar/)
    expect(() =>
      editPortfolio(third, [{ id, column: "department", value: " " }]),
    ).toThrow(/verplicht/)
    expect(() =>
      editPortfolio(third, [{ id, column: "site", value: "West" }], "fiche"),
    ).toThrow(/beschikbaar/)
    expect(() =>
      editPortfolio(third, [{ id, column: "coordinator", value: "" }]),
    ).toThrow(/beschikbaar/)
    expect(
      editPortfolio(third, [
        { id, column: "site", value: "West" },
      ]).indices.projectById.get(id)?.site,
    ).toBe("West")
    const mandatory = own("Bestelcode"),
      editable = own("Interne code")
    const next = saveField(
      saveField(third, { ...mandatory, required: true }),
      editable,
    )
    expect(() =>
      editPortfolio(next, [
        { id, column: "custom:" + mandatory.id, value: "" },
      ]),
    ).toThrow(/verplicht/)
    expect(
      editPortfolio(next, [
        { id, column: "custom:" + editable.id, value: "004" },
      ]).indices.projectById.get(id)?.customFields?.[editable.id],
    ).toBe("004")
  })
  it("bewaart de volgorde, gedeelde instellingen, bestaande projectwaarden en inactieve opties in JSON", async () => {
    const gateway = new JsonDataFileGateway()
    const { state } = await gateway.importText(
      gateway.export(createPortfolioTestSession().state).text,
      "in.json",
    )
    const field = own("Dossiernummer")
    let next = saveField(state, field)
    next = saveCustomValues(next, "projects", id, { [field.id]: "007" })
    next = setProjectFieldFlags(next, field.id, { showInDetail: false })
    next = moveProjectField(next, field.id, "description")
    next = setProjectFieldFlags(next, "phase", { availableInPortfolio: false })
    next = setProjectChoices(next, "site", ["West", "Oost"], true)
    const west = next.records.choiceLists.find((c) => c.label === "West")!
    next = setProjectChoices(next, "site", ["Oost"], true)
    expect(archivedProjectChoices(next.records, "site")).toContain("West")
    expect(next.indices.projectById.get(id)?.site).toBe(
      state.indices.projectById.get(id)?.site,
    )
    const reopened = await gateway.importText(
      gateway.export(next).text,
      "uit.json",
    )
    expect(reopened.hasBlockingIssues).toBe(false)
    expect(compareDomainStates(next, reopened.state).equal).toBe(true)
    expect(
      reopened.state.indices.projectById.get(id)?.customFields?.[field.id],
    ).toBe("007")
    const fields = projectFields(reopened.state.records)
    expect(fields[0]).toMatchObject({ key: field.id, showInDetail: false })
    expect(fields.find((f) => f.key === "phase")?.availableInPortfolio).toBe(
      false,
    )
    const again = setProjectChoices(
      reopened.state,
      "site",
      ["Oost", "West"],
      true,
    )
    expect(
      again.records.choiceLists.find((c) => c.label === "West"),
    ).toMatchObject({ id: west.id, active: true, valueKey: west.valueKey })
    expect(
      projectFields(again.records).find((f) => f.key === "site")?.options,
    ).toEqual(["Oost", "West"])
  })
  it("weigert ongeldige lijsten en plakt een reeks volledig of helemaal niet", () => {
    const { state } = createPortfolioTestSession()
    expect(() => setProjectChoices(state, "phase", [""], true)).toThrow(/keuze/)
    expect(() =>
      setProjectChoices(state, "phase", ["Test", " test "], true),
    ).toThrow(/één keer/)
    const next = setProjectChoices(state, "phase", ["West", "Oost"], true)
    const f = projectFields(next.records).find((f) => f.key === "phase")!
    expect(projectFieldError(f, "Oud", "Oud")).toBeUndefined()
    expect(projectFieldError(f, "Oud", "West")).toBeTruthy()
    expect(() =>
      editPortfolio(next, [
        { id, column: "phase", value: "West" },
        { id: testIds.projectTwo, column: "phase", value: "fout" },
      ]),
    ).toThrow(/Fase/)
    expect(next.records.projects).toEqual(state.records.projects)
    const open = setProjectChoices(next, "phase", ["West"], false)
    expect(
      editPortfolio(open, [
        { id, column: "phase", value: "Anders" },
      ]).indices.projectById.get(id)?.phase,
    ).toBe("Anders")
    const settings = customization(next.records)
    settings.projectFields!.order.push(crypto.randomUUID() as UUID)
    expect(
      validateDomainIntegrity(next.records).some(
        (i) => i.code === "customization.projectFields.invalid",
      ),
    ).toBe(true)
  })
})

it("verwijdert alleen het bedoelde veld, inclusief volgorde, filters, sortering en de laatste kolom", () => {
  const initial = createPortfolioTestSession().state
  const field = own("Referentie")
  const id = field.id
  const project = initial.records.projects[0]!
  let state = moveProjectField(saveField(initial, field), id, "description")
  state = saveCustomValues(state, "projects", project.id, { [id]: "001" })
  state = savePortfolioView(state, {
    id: crypto.randomUUID() as UUID,
    name: "Test",
    columns: ["custom:" + id],
    sortBy: "custom:" + id,
    sortDirection: "asc",
    filters: {},
    customFilters: { [id]: "001" },
    grouping: "none",
  })
  expect(fieldUsage(state.records, field)).toBe(1)
  const next = deleteCustomField(state, id)
  const settings = customization(next.records)
  expect(settings.fields).not.toContainEqual(field)
  expect(settings.projectFields?.order).not.toContain(id)
  expect(settings.portfolioViews[0]).toMatchObject({
    columns: ["project"],
    sortBy: "project",
    customFilters: {},
  })
  expect(
    next.indices.projectById.get(project.id)?.customFields?.[id],
  ).toBeUndefined()
  expect(state.indices.projectById.get(project.id)?.customFields?.[id]).toBe(
    "001",
  )
  expect(validateDomainIntegrity(next.records)).toEqual(
    validateDomainIntegrity(initial.records),
  )
  expect(() => deleteCustomField(next, id)).toThrow()
})
