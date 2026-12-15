import {
  objectCatalog,
  objectKeys,
  relatedObjects,
} from "../application/services/object-catalog"
import { describe, expect, it } from "vitest"
import {
  compareDomainStates,
  createDataSessionSnapshot,
  restoreDataSession,
  validateDomainIntegrity,
} from "../application/services"
import {
  customization,
  fieldsFor,
  saveField,
  saveCustomValues,
  savePortfolioView,
  selectPortfolioView,
  deletePortfolioView,
  validateCustomValues,
} from "../application/services/customization-service"
import {
  customFieldEntities,
  type CustomFieldDefinition,
  type CustomFieldType,
  type PortfolioView,
  type UUID,
} from "../domain"
import { JsonDataFileGateway } from "../infrastructure/json"
import { createPortfolioTestSession, testIds } from "./test-data"
import { buildPortfolioRows, groupPortfolioRows } from "../application/queries"
import { sortAndFilterRows } from "../application/queries/custom-portfolio-query"

function field(type: CustomFieldType = "text"): CustomFieldDefinition {
  return {
    id: crypto.randomUUID() as UUID,
    entity: "projects",
    name: "Begrotingscode",
    type,
    description: "Administratieve referentie",
    required: false,
    showInDetail: true,
    availableInPortfolio: true,
    options: type === "choice" ? ["A", "B"] : [],
    order: 0,
    archived: false,
  }
}
function view(f: CustomFieldDefinition): PortfolioView {
  return {
    id: crypto.randomUUID() as UUID,
    name: "Begroting",
    columns: ["project", `custom:${f.id}`, "site"],
    filters: { site: "OLV", scope: "all" },
    customFilters: { [f.id]: "001" },
    sortBy: `custom:${f.id}`,
    sortDirection: "desc",
    grouping: "none",
  }
}
describe("Eigen velden en draagbare weergaven", () => {
  it("opent, wijzigt en heropent JSON met alle veldtypes, weergave en voorloopnullen", async () => {
    const gateway = new JsonDataFileGateway()
    const opened = await gateway.importText(
      gateway.export(createPortfolioTestSession().state).text,
      "synthetisch.json",
    )
    let state = opened.state
    const definitions = [
      field(),
      field("number"),
      field("date"),
      field("boolean"),
      field("choice"),
    ].map((f, i) => ({ ...f, name: i === 0 ? f.name : `Veld ${i}` }))
    for (const f of definitions) state = saveField(state, f)
    const values = Object.fromEntries(
      definitions.map((f, i) => [
        f.id,
        ["001-AB", 12.5, "2026-09-11", false, "B"][i]!,
      ]),
    )
    state = saveCustomValues(state, "projects", testIds.projectOne, values)
    state = savePortfolioView(state, view(definitions[0]!))
    const reopened = await gateway.importText(
      gateway.export(state).text,
      "gewijzigd.json",
    )
    expect(reopened.hasBlockingIssues).toBe(false)
    expect(compareDomainStates(state, reopened.state).equal).toBe(true)
    const restored = restoreDataSession(
      createDataSessionSnapshot(reopened, true),
    )
    expect(compareDomainStates(state, restored.state).equal).toBe(true)
    expect(
      reopened.state.indices.projectById.get(testIds.projectOne)?.customFields,
    ).toEqual(values)
    expect(customization(reopened.state.records).selectedPortfolioViewId).toBe(
      customization(state.records).portfolioViews[0]!.id,
    )
  })
  it("bewaart veld-ID en waarden bij hernoemen en archiveren, en beschermt gebruikte types en opties", () => {
    const f = field("choice")
    let state = saveField(createPortfolioTestSession().state, f)
    state = saveCustomValues(state, "projects", testIds.projectOne, {
      [f.id]: "B",
    })
    expect(() => saveField(state, { ...f, type: "number" })).toThrow(/type/)
    expect(() => saveField(state, { ...f, options: ["A"] })).toThrow(
      /bestaande waarden/,
    )
    state = saveField(state, { ...f, name: "Kostenplaats", archived: true })
    state = saveCustomValues(state, "projects", testIds.projectOne, {
      [f.id]: "A",
    })
    expect(
      state.indices.projectById.get(testIds.projectOne)?.customFields?.[f.id],
    ).toBe("B")
    expect(customization(state.records).fields[0]).toMatchObject({
      id: f.id,
      name: "Kostenplaats",
      archived: true,
    })
    expect(() => saveField(state, { ...f, entity: "topics" })).toThrow(
      /entiteit/,
    )
  })
  it("verplichte velden blokkeren invoer maar verhinderen het openen van bestaande dossiers niet", () => {
    const f = { ...field("boolean"), required: true }
    const state = saveField(createPortfolioTestSession().state, f)
    expect(validateDomainIntegrity(state.records)).toEqual([])
    expect(() =>
      saveCustomValues(state, "projects", testIds.projectOne, {}),
    ).toThrow(/verplicht/)
    expect(() =>
      saveCustomValues(state, "projects", testIds.projectOne, {
        [f.id]: false,
      }),
    ).not.toThrow()
    expect(
      validateCustomValues([{ ...f, type: "number" }], { [f.id]: 0 }, true),
    ).toEqual([])
    expect(
      validateCustomValues([{ ...f, type: "date" }], { [f.id]: "2026-02-30" }),
    ).not.toEqual([])
  })
  it("weigert corrupte waarden, relaties, duplicaten en kolommen bij import", async () => {
    const gateway = new JsonDataFileGateway()
    const f = field()
    const state = savePortfolioView(
      saveField(createPortfolioTestSession().state, f),
      view(f),
    )
    for (const corrupt of [
      (s: typeof state) => {
        s.records.projects[0]!.customFields = { [f.id]: true }
      },
      (s: typeof state) => {
        s.records.topics[0]!.customFields = { [f.id]: "verkeerde entiteit" }
      },
      (s: typeof state) => {
        customization(s.records).fields.push(f)
      },
      (s: typeof state) => {
        customization(s.records).portfolioViews[0]!.columns = ["onbekend"]
      },
      (s: typeof state) => {
        customization(s.records).selectedPortfolioViewId =
          crypto.randomUUID() as UUID
      },
    ]) {
      const envelope = JSON.parse(gateway.export(state).text)
      corrupt({ ...state, records: envelope.records })
      const result = await gateway.importText(
        JSON.stringify(envelope),
        "ongeldig.json",
      )
      expect(result.hasBlockingIssues).toBe(true)
    }
  })
  it.each(customFieldEntities)(
    "ondersteunt velddefinities voor %s",
    (entity) => {
      const f = { ...field(), entity }
      const state = saveField(createPortfolioTestSession().state, f)
      expect(customization(state.records).fields).toContainEqual(f)
    },
  )
  it("sorteert numeriek, filtert eigen waarden en behoudt sortering binnen groepen", () => {
    const f = field("number")
    let state = saveField(createPortfolioTestSession().state, f)
    const ids = state.records.projects.slice(0, 2).map((p) => p.id)
    state = saveCustomValues(state, "projects", ids[0]!, { [f.id]: 20 })
    state = saveCustomValues(state, "projects", ids[1]!, { [f.id]: 3 })
    const rows = buildPortfolioRows(state, "2026-09-11")
    const sorted = sortAndFilterRows(
      rows,
      { ...view(f), customFilters: {}, sortDirection: "asc" },
      [f],
    )
    expect(sorted.slice(0, 2).map((r) => r.project.id)).toEqual([
      ids[1],
      ids[0],
    ])
    const groups = groupPortfolioRows(sorted, true)
    for (const chapter of groups)
      for (const cluster of chapter.clusters)
        expect(cluster.projects).toEqual(
          sorted.filter((r) => cluster.projects.includes(r)),
        )
    expect(
      sortAndFilterRows(rows, { ...view(f), customFilters: { [f.id]: "20" } }, [
        f,
      ]).map((r) => r.project.id),
    ).toEqual([ids[0]])
  })
  it("selecteert en verwijdert weergaven zonder veldwaarden te wijzigen", () => {
    const f = field()
    const v = view(f)
    let state = savePortfolioView(
      saveField(createPortfolioTestSession().state, f),
      v,
    )
    state = selectPortfolioView(state)
    expect(customization(state.records).selectedPortfolioViewId).toBeUndefined()
    state = selectPortfolioView(state, v.id)
    state = deletePortfolioView(state, v.id)
    expect(customization(state.records).portfolioViews).toEqual([])
    expect(customization(state.records).fields).toEqual([f])
  })
  it("bewaart actiehistoriek bij wijzigingen aan eigen waarden", () => {
    const f = { ...field(), entity: "actions" as const }
    let state = saveField(createPortfolioTestSession().state, f)
    const action = state.records.actions[0]!
    const originalHistory = [...state.records.actionHistory]
    state = saveCustomValues(state, "actions", action.id, { [f.id]: "A" })
    state = saveCustomValues(state, "actions", action.id, { [f.id]: "B" })
    expect(
      state.records.actionHistory.slice(0, originalHistory.length),
    ).toEqual(originalHistory)
    expect(state.records.actionHistory.at(-1)).toMatchObject({
      actionId: action.id,
      field: `custom:${f.id}`,
      previousValue: "A",
      newValue: "B",
    })
    expect(validateDomainIntegrity(state.records)).toEqual([])
  })
  it("weigert een weergave met een verbroken filterrelatie", () => {
    const f = field()
    const state = saveField(createPortfolioTestSession().state, f)
    expect(() =>
      savePortfolioView(state, {
        ...view(f),
        filters: { chapterId: crypto.randomUUID() },
      }),
    ).toThrow(/onbekend hoofdstuk/)
  })
  it("migreert schema 1.2 verliesloos en laat de oorspronkelijke invoer intact", async () => {
    const gateway = new JsonDataFileGateway()
    const envelope = JSON.parse(
      gateway.export(createPortfolioTestSession().state).text,
    )
    envelope.schemaVersion = "1.2.0"
    envelope.records.config[0].schemaVersion = "1.2.0"
    const text = JSON.stringify(envelope)
    const opened = await gateway.importText(text, "oud.json")
    expect(opened.hasBlockingIssues).toBe(false)
    expect(opened.schemaVersion).toBe("1.3.0")
    expect(opened.state.records.projects).toEqual(envelope.records.projects)
    expect(envelope.schemaVersion).toBe("1.2.0")
  })
})

describe("Objecten en velden", () => {
  it("deelt groepsvelden over alle niveaus zonder bestaande definities te verbreden", async () => {
    const gateway = new JsonDataFileGateway()
    const { state: initial } = await gateway.importText(
      gateway.export(createPortfolioTestSession().state).text,
      "groepen.json",
    )
    const shared = {
      ...field(),
      entity: "groups" as const,
      availableInPortfolio: false,
      name: "Werkgebied",
    }
    const original = {
      ...field(),
      entity: "chapters" as const,
      availableInPortfolio: false,
      name: "Kennummer",
    }
    let state = saveField(saveField(initial, original), shared)
    const chapter = state.records.chapters[0]!
    const cluster = state.records.clusters[0]!
    expect(fieldsFor(state.records, "chapters")).toEqual([original, shared])
    expect(fieldsFor(state.records, "clusters")).toEqual([shared])
    expect(fieldsFor(state.records, "groups")).toEqual([original, shared])
    expect(() => saveField(state, { ...shared, name: "KENNUMMER" })).toThrow(
      /veldnaam/,
    )
    state = saveCustomValues(state, "clusters", cluster.id, {
      [shared.id]: "West",
    })
    expect(() => saveField(state, { ...shared, type: "number" })).toThrow(
      /type/,
    )
    state = saveCustomValues(state, "chapters", chapter.id, {
      [shared.id]: "Oost",
      [original.id]: "012",
    })
    state = saveField(state, { ...shared, archived: true })
    const reopened = await gateway.importText(
      gateway.export(state).text,
      "groepen-gewijzigd.json",
    )
    expect(reopened.hasBlockingIssues).toBe(false)
    expect(compareDomainStates(state, reopened.state).equal).toBe(true)
    expect(
      reopened.state.indices.chapterById.get(chapter.id)?.customFields?.[
        shared.id
      ],
    ).toBe("Oost")
    expect(
      reopened.state.indices.clusterById.get(cluster.id)?.customFields?.[
        shared.id
      ],
    ).toBe("West")
  })
  it("toont ieder veld eenmaal en gebruikt eenduidige namen voor nieuwe velden", () => {
    expect(objectKeys).toHaveLength(18)
    expect(objectCatalog.projects.core.map(([k]) => k)).toEqual([
      "title",
      "code",
      "chapterId",
      "status",
    ])
    for (const key of objectKeys) {
      const o = objectCatalog[key]
      const keys = [...o.core.map(([k]) => k), ...Object.keys(o.extra)]
      expect(new Set(keys).size).toBe(keys.length)
      expect(relatedObjects[key]).not.toContain(key)
    }
    const state = createPortfolioTestSession().state
    for (const name of ["Projectnaam", "groep", "Geplande einddatum"]) {
      expect(() => saveField(state, { ...field(), name })).toThrow(/veldnaam/)
    }
  })
})
