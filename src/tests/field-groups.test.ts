// @vitest-environment node
import { buildGlobalSearchResults } from "../application/queries/global-search-query"
import { expect, it } from "vitest"
import {
  compareDomainStates,
  SettingsManagementService,
  validateDomainIntegrity,
} from "../application/services"
import {
  actorOptions,
  actorTypeLabel,
  actorTypeForCell,
  newActorOption,
  saveActorOptions,
} from "../application/services/actor-types"
import {
  fieldGroups,
  moveFieldGroup,
  assignGroup,
  dissolveFieldGroup,
  saveFieldGroup,
} from "../application/services/field-groups"
import {
  fieldsFor,
  saveCustomValues,
  savePortfolioView,
  customization,
  saveField,
} from "../application/services/customization-service"
import { pasteFields } from "../application/services/custom-field-table"
import {
  renameProjectChoice,
  setProjectChoices,
} from "../application/services/project-fields"
import { JsonDataFileGateway } from "../infrastructure/json"
import { createPortfolioTestSession, testIds } from "./test-data"
import type { UUID } from "../domain"
const gateway = new JsonDataFileGateway()
const service = new SettingsManagementService()
const uuid = () => crypto.randomUUID() as UUID

it("behoudt typesleutels en herkent de nieuwe naam in Excel en JSON", async () => {
  const { state } = createPortfolioTestSession()
  const old = actorOptions(state.records)
  const option = newActorOption("Expert")
  const renamed = saveActorOptions(state, [
    ...old.map((t) => (t.key === "Intern" ? { ...t, label: "Collega" } : t)),
    option,
  ])
  expect(actorTypeLabel(renamed.records, renamed.records.actors[0]!.type)).toBe(
    "Collega",
  )
  expect(actorTypeForCell(renamed.records, "  EXPERT")).toBe(option.key)
  const next = service.createActor(renamed, {
    displayName: "Test",
    organization: "Team",
    active: true,
    type: option.key,
  }).state
  const reopened = await gateway.importText(
    gateway.export(next).text,
    "types.json",
  )
  expect(reopened.hasBlockingIssues).toBe(false)
  expect(buildGlobalSearchResults(reopened.state, "expert")).toContainEqual(
    expect.objectContaining({ type: "Actor", title: "Test" }),
  )
  expect(
    actorTypeLabel(
      reopened.state.records,
      reopened.state.records.actors.at(-1)!.type,
    ),
  ).toBe("Expert")
  expect(actorTypeLabel(state.records, "Intern")).toBe("Intern")
  expect(() => saveActorOptions(next, old)).toThrow()
  expect(() =>
    saveActorOptions(state, [...old, newActorOption("intern")]),
  ).toThrow()
  expect(() => actorTypeForCell(renamed.records, "Intern")).toThrow()
  expect(() =>
    service.createActor(next, {
      displayName: "Test",
      active: true,
      type: uuid(),
    }),
  ).toThrow()
  const bad = {
    ...state.records,
    actors: [{ ...state.records.actors[0]!, type: uuid() }],
  }
  expect(
    validateDomainIntegrity(bad).some(
      (issue) => issue.code === "actor.type.missing",
    ),
  ).toBe(true)
})
it("ordent, hernoemt en ontbindt veldgroepen zonder waarden te verliezen", async () => {
  let { state } = createPortfolioTestSession()
  state = saveFieldGroup(state, "actors", "Contact")
  state = saveFieldGroup(state, "actors", "Adres")
  const contact = fieldGroups(state.records, "actors")[0]!,
    address = fieldGroups(state.records, "actors")[1]!
  state = pasteFields(
    state,
    "actors",
    "Nummer\tTekst\nWebsite\tTekst",
    contact.id,
  )
  state = pasteFields(state, "actors", "Straat\tTekst", address.id)
  state = pasteFields(state, "actors", "Referentie")
  const number = fieldsFor(state.records, "actors")[0]!
  state = saveCustomValues(state, "actors", testIds.actorOne, {
    [number.id]: "0001",
  })
  state = moveFieldGroup(state, address.id, contact.id)
  state = saveFieldGroup(state, "actors", "Bereikbaarheid", contact.id)
  const reopened = await gateway.importText(
    gateway.export(state).text,
    "velden.json",
  )
  expect(reopened.hasBlockingIssues).toBe(false)
  expect(compareDomainStates(reopened.state, state).equal).toBe(true)
  expect(
    fieldsFor(reopened.state.records, "actors").map((f) => f.name),
  ).toEqual(["Straat", "Nummer", "Website", "Referentie"])
  state = dissolveFieldGroup(reopened.state, contact.id)
  expect(
    fieldsFor(state.records, "actors").find((f) => f.id === number.id)?.groupId,
  ).toBeUndefined()
  expect(state.records.actors[0]?.customFields?.[number.id]).toBe("0001")
  expect(validateDomainIntegrity(state.records)).toEqual(
    validateDomainIntegrity(createPortfolioTestSession().state.records),
  )
})
it("weigert ongeldige veldgroepen en bewaakt de grenzen tussen objecten", () => {
  const { state } = createPortfolioTestSession()
  const grouped = saveFieldGroup(
    saveFieldGroup(state, "actions", "Tijd"),
    "projects",
    "Tijd",
  )
  const action = fieldGroups(grouped.records, "actions")[0]!,
    project = fieldGroups(grouped.records, "projects")[0]!
  expect(() => saveFieldGroup(grouped, "actions", " tijd ")).toThrow()
  expect(() => moveFieldGroup(grouped, action.id, project.id)).toThrow()
  expect(() =>
    pasteFields(grouped, "projects", "Referentie", action.id),
  ).toThrow()
  const pasted = pasteFields(grouped, "projects", "Referentie", project.id)
  const field = fieldsFor(pasted.records, "projects")[0]!
  expect(() => saveField(pasted, assignGroup(field, uuid()))).toThrow()
  customization(pasted.records).fields[0]!.groupId = action.id
  expect(
    validateDomainIntegrity(pasted.records).some(
      (i) => i.code === "customization.group.missing",
    ),
  ).toBe(true)
})
it("hernoemt een systeemkeuze op exact overeenkomende fiches en weergaven", async () => {
  const { state } = createPortfolioTestSession()
  const list = setProjectChoices(
    state,
    "site",
    ["Campus Noord", "Campus West"],
    true,
  )
  const original = list.records.choiceLists.find(
    (c) => c.label === "Campus Noord",
  )!
  original.system = true
  const saved = savePortfolioView(list, {
    id: uuid(),
    name: "Oost",
    columns: ["project", "site"],
    filters: { site: "Campus Noord" },
    customFilters: {},
    sortBy: "title",
    sortDirection: "asc",
    grouping: "none",
  })
  const changed = renameProjectChoice(
    saved,
    "site",
    "Campus Noord",
    "Westpoort",
  )
  expect(
    changed.records.choiceLists.find((c) => c.id === original.id),
  ).toMatchObject({
    valueKey: original.valueKey,
    label: "Westpoort",
    system: true,
  })
  expect(changed.indices.projectById.get(testIds.projectOne)?.site).toBe(
    "Westpoort",
  )
  expect(saved.indices.projectById.get(testIds.projectOne)?.site).toBe(
    "Campus Noord",
  )
  expect(customization(changed.records).portfolioViews[0]?.filters.site).toBe(
    "Westpoort",
  )
  expect(() =>
    renameProjectChoice(changed, "site", "Westpoort", "campus WEST"),
  ).toThrow()
  expect(
    (await gateway.importText(gateway.export(changed).text, "projecten.json"))
      .hasBlockingIssues,
  ).toBe(false)
})
it("actualiseert alleen open concepten na het hernoemen van een overlegtype", () => {
  const { state } = createPortfolioTestSession()
  const result = service.createChoice(state, {
    listKey: "meeting-type",
    label: "Team",
    valueKey: "team",
    active: true,
  })
  result.record.system = true
  const base = {
    id: uuid(),
    type: "Team",
    title: "Overleg",
    scopeType: "Portfolio" as const,
    date: state.records.projects[0]!.startDate!,
    status: "Concept" as const,
    audit: result.record.audit,
  }
  result.state.records.meetings.push(
    base,
    { ...base, id: uuid(), status: "Definitief" },
    { ...base, id: uuid(), endedAt: "2026-01-01T10:00:00.000Z" },
  )
  const { state: next } = service.updateChoice(result.state, result.record.id, {
    ...result.record,
    label: "Kernteam",
  })
  expect(next.records.meetings.map((m) => m.type)).toEqual([
    "Kernteam",
    "Team",
    "Team",
  ])
  expect(result.state.records.meetings[0]?.type).toBe("Team")
  expect(() =>
    service.updateChoice(result.state, result.record.id, {
      ...result.record,
      active: false,
    }),
  ).toThrow()
})
