import { objectCatalog } from "./object-catalog"
import type {
  CustomFieldDefinition,
  CustomFieldEntity,
  CustomFieldTarget,
  CustomFieldValues,
  DataCustomization,
  DateTime,
  PortfolioView,
  UUID,
} from "../../domain"
import {
  customFieldDefinitionSchema,
  customFieldValuesSchema,
  portfolioViewSchema,
} from "../../validation/customization"
import { localDateSchema } from "../../validation"
import type { DomainCollections, NormalizedDomainState } from "./domain-state"
import { normalizeDomainState } from "./domain-state"

export const fieldTypeLabels = {
  text: "Tekst",
  number: "Getal",
  date: "Datum",
  boolean: "Ja/nee",
  choice: "Keuzelijst",
}
export const portfolioColumns: Record<string, string> = {
  project: "Project",
  code: "Projectcode",
  title: "Titel",
  status: "Status / fase",
  phase: "Fase",
  coordinator: "Coördinator",
  site: "Site",
  location: "Locatie",
  department: "Afdeling",
  startDate: "Startdatum",
  plannedEndDate: "Einddatum",
  actualEndDate: "Werkelijke einddatum",
  progressPercent: "Voortgang",
  size: "Omvang",
  description: "Beschrijving",
  documentsUrl: "Documenten",
  chapter: "Hoofdstuk",
  cluster: "Cluster",
  topics: "Topics",
  actions: "Acties",
  overdue: "Te laat",
}
export const defaultPortfolioColumns = [
  "project",
  "status",
  "coordinator",
  "site",
  "plannedEndDate",
  "progressPercent",
  "topics",
  "actions",
  "overdue",
]
// Keep the original reserved names for validation of previously valid files.
// The catalog also guards new definitions against collisions with newer labels.
export const fixedFields: Record<CustomFieldTarget, string[]> = {
  groups: [
    "Code",
    "Groepscode",
    "Naam",
    "Groepsnaam",
    "Titel",
    "Beschrijving",
    "Bovenliggende groep",
    "Status",
    "Volgorde",
    "Actuele stand",
  ],
  projects: [
    "Projectcode",
    "Titel",
    "Beschrijving",
    "Hoofdstuk",
    "Cluster",
    "Status",
    "Fase",
    "Site",
    "Locatie",
    "Afdeling",
    "Coördinator",
    "Startdatum",
    "Einddatum",
    "Werkelijke einddatum",
    "Voortgang",
    "Omvang",
    "Documenten",
    "Actuele stand",
  ],
  topics: [
    "Code",
    "Titel",
    "Context",
    "Project of cluster",
    "Eigenaar",
    "Prioriteit",
    "Status",
    "Volgorde",
    "Actuele stand",
  ],
  clusters: [
    "Code",
    "Titel",
    "Beschrijving",
    "Hoofdstuk",
    "Status",
    "Volgorde",
    "Actuele stand",
  ],
  chapters: ["Code", "Titel", "Volgorde", "Status"],
  actors: ["Naam", "Type", "E-mail", "Organisatie", "Rol", "Actief"],
  actions: [
    "Code",
    "Titel",
    "Beschrijving",
    "Bron",
    "Eigenaar",
    "Deadline",
    "Status",
    "Prioriteit",
    "Afronddatum",
  ],
  meetings: [
    "Titel",
    "Type",
    "Scope",
    "Nummer",
    "Datum",
    "Voorzitter",
    "Verslaggever",
    "Status",
    "Volgende datum",
  ],
}
export function customization(records: DomainCollections): DataCustomization {
  return records.config[0]?.customization ?? { fields: [], portfolioViews: [] }
}
function groupTarget(target: CustomFieldTarget) {
  return target === "chapters" || target === "clusters" || target === "groups"
}
export function overlappingTargets(a: CustomFieldTarget, b: CustomFieldTarget) {
  return (
    a === b ||
    ((a === "groups" || b === "groups") && groupTarget(a) && groupTarget(b))
  )
}
function newFieldConflict(target: CustomFieldTarget, name: string) {
  if (
    target === "projects" &&
    [
      "omschrijving",
      "projectcoördinator",
      "projectomvang",
      "documenten-url",
      "voortgang (%)",
      "gereed",
    ].includes(name.toLocaleLowerCase("nl"))
  )
    return true
  const entry = Object.values(objectCatalog).find((o) => o.target === target)
  return (
    entry &&
    [...entry.core.map((f) => f[1]), ...Object.values(entry.extra)].some(
      (label) => label.toLocaleLowerCase("nl") === name.toLocaleLowerCase("nl"),
    )
  )
}
export function fieldsFor(
  records: DomainCollections,
  entity: CustomFieldTarget,
) {
  const settings = customization(records)
  const fields = settings.fields.filter((f) =>
    overlappingTargets(f.entity, entity),
  )
  const order =
    entity === "projects" ? settings.projectFields?.order : undefined
  const rank = new Map(order?.map((k, i) => [k, i]))
  const groups = new Map(settings.fieldGroups?.map((g, i) => [g.id, i]))
  const groupIndex = (f: CustomFieldDefinition) =>
    f.groupId ? (groups.get(f.groupId) ?? groups.size) : groups.size
  return fields.sort(
    (a, b) =>
      groupIndex(a) - groupIndex(b) ||
      (rank.get(a.id) ?? rank.size) - (rank.get(b.id) ?? rank.size) ||
      a.order - b.order,
  )
}
export function valueLabel(
  value: string | number | boolean | undefined,
): string {
  return value === undefined || value === ""
    ? "—"
    : typeof value === "boolean"
      ? value
        ? "Ja"
        : "Nee"
      : String(value)
}
export function validateCustomValues(
  fields: readonly CustomFieldDefinition[],
  values: CustomFieldValues,
  required = false,
): string[] {
  const errors: string[] = []
  const byId = new Map(fields.map((f) => [f.id as string, f]))
  if (!customFieldValuesSchema.safeParse(values).success)
    return ["Eigen velden bevatten een ongeldig ID of waardetype."]
  for (const [id, value] of Object.entries(values)) {
    const field = byId.get(id)
    if (!field) {
      errors.push(
        "Een eigen waarde verwijst naar een onbekend veld of een andere entiteit.",
      )
      continue
    }
    const valid =
      field.type === "number"
        ? typeof value === "number" && Number.isFinite(value)
        : field.type === "boolean"
          ? typeof value === "boolean"
          : field.type === "date"
            ? localDateSchema.safeParse(value).success
            : field.type === "choice"
              ? typeof value === "string" && field.options.includes(value)
              : typeof value === "string"
    if (!valid)
      errors.push(
        `${field.name}: ongeldige waarde voor ${fieldTypeLabels[field.type].toLowerCase()}.`,
      )
  }
  if (required)
    for (const field of fields) {
      if (
        !field.archived &&
        field.required &&
        (values[field.id] === undefined ||
          String(values[field.id]).trim() === "")
      )
        errors.push(`${field.name} is verplicht.`)
    }
  return errors
}
export function commitCustomization(
  state: NormalizedDomainState,
  next: DataCustomization,
): NormalizedDomainState {
  const config = state.records.config[0]
  if (!config) throw new Error("Open eerst een gegevensset.")
  return {
    ...state,
    records: {
      ...state.records,
      config: [
        {
          ...config,
          customization: next,
          audit: {
            ...config.audit,
            updatedAt: new Date().toISOString() as DateTime,
          },
        },
      ],
    },
  }
}
export function saveField(
  state: NormalizedDomainState,
  input: CustomFieldDefinition,
): NormalizedDomainState {
  const parsed = customFieldDefinitionSchema.safeParse(input)
  if (!parsed.success)
    throw new Error("Controleer de veldnaam, het type en de opties.")
  const field = parsed.data
  const data = customization(state.records)
  if (
    field.groupId &&
    !data.fieldGroups?.some(
      (g) =>
        g.id === field.groupId &&
        (g.entity === field.entity ||
          (g.entity === "groups" && groupTarget(field.entity))),
    )
  )
    throw Error("Kies een veldgroep van dit object.")
  const previous = data.fields.find((f) => f.id === field.id)
  if (previous && previous.entity !== field.entity)
    throw new Error(
      "Een bestaand veld kan niet naar een andere entiteit worden verplaatst.",
    )
  if (
    data.fields.some(
      (f) =>
        f.id !== field.id &&
        overlappingTargets(f.entity, field.entity) &&
        f.name.toLocaleLowerCase("nl") === field.name.toLocaleLowerCase("nl"),
    ) ||
    (previous?.name !== field.name &&
      newFieldConflict(field.entity, field.name)) ||
    fixedFields[field.entity].some(
      (name) =>
        name.toLocaleLowerCase("nl") === field.name.toLocaleLowerCase("nl"),
    )
  )
    throw new Error("Deze veldnaam bestaat al voor deze entiteit.")
  if (
    field.type === "choice" &&
    (!field.options.length ||
      new Set(field.options).size !== field.options.length)
  )
    throw new Error("Vul unieke, niet-lege keuzemogelijkheden in.")
  const candidates =
    field.entity === "groups"
      ? [...state.records.chapters, ...state.records.clusters]
      : state.records[field.entity]
  const used = candidates.filter(
    (record) => record.customFields?.[field.id] !== undefined,
  )
  if (previous && previous.type !== field.type && used.length)
    throw new Error(
      "Het type kan niet veranderen zolang het veld waarden bevat.",
    )
  for (const record of used) {
    const errors = validateCustomValues([field], {
      [field.id]: record.customFields![field.id]!,
    })
    if (errors.length)
      throw new Error(
        "Deze wijziging zou bestaande waarden ongeldig maken. Behoud de gebruikte keuzemogelijkheden.",
      )
  }
  return commitCustomization(state, {
    ...data,
    fields: previous
      ? data.fields.map((f) => (f.id === field.id ? field : f))
      : [...data.fields, field],
  })
}
export function saveCustomValues(
  state: NormalizedDomainState,
  entity: CustomFieldEntity,
  id: UUID,
  values: CustomFieldValues,
): NormalizedDomainState {
  return saveCustomRows(state, [{ entity, id, values }])
}

type ValueRow = {
  entity: CustomFieldEntity
  id: UUID
  values: CustomFieldValues
  // For a table edit, validate required fields touched by this edit only.
  changed?: ReadonlySet<string>
}

export function saveCustomRows(
  state: NormalizedDomainState,
  rows: ValueRow[],
): NormalizedDomainState {
  const timestamp = new Date().toISOString() as DateTime
  const actorId = state.records.config[0]?.currentActorId
  const records = { ...state.records }
  const history: DomainCollections["actionHistory"] = []
  const grouped = new Map<CustomFieldEntity, Map<UUID, ValueRow>>()
  for (const row of rows) {
    const group = grouped.get(row.entity) ?? new Map<UUID, ValueRow>()
    group.set(row.id, row)
    grouped.set(row.entity, group)
  }
  for (const [entity, changes] of grouped) {
    const fields = fieldsFor(records, entity)
    const updated = records[entity].map((previous) => {
      const id = previous.id
      const row = changes.get(id)
      if (!row) return previous
      changes.delete(id)
      const { values, changed } = row
      const next = changed ? { ...previous.customFields } : { ...values }
      if (changed)
        for (const key of changed) {
          const value = values[key]
          if (value === undefined) delete next[key]
          else next[key] = value
        }
      for (const field of fields.filter((f) => f.archived)) {
        delete next[field.id]
        const old = previous.customFields?.[field.id]
        if (old !== undefined) next[field.id] = old
      }
      const requiredFields = changed
        ? fields.map((f) =>
            f.required && !changed.has(f.id) ? { ...f, required: false } : f,
          )
        : fields
      const errors = validateCustomValues(requiredFields, next, true)
      if (errors.length) throw new Error(errors.join(" "))
      if (entity === "actions") {
        const authorId =
          actorId ?? state.indices.actionById.get(id)!.ownerActorId
        for (const field of fields) {
          const old = previous.customFields?.[field.id]
          const value = next[field.id]
          if (old === value) continue
          history.push({
            id: crypto.randomUUID() as UUID,
            actionId: id,
            changedAt: timestamp,
            changedByActorId: authorId,
            field: `custom:${field.id}`,
            ...(old !== undefined ? { previousValue: String(old) } : {}),
            ...(value !== undefined ? { newValue: String(value) } : {}),
            audit: {
              createdAt: timestamp,
              updatedAt: timestamp,
              createdByActorId: authorId,
              updatedByActorId: authorId,
              active: true,
            },
          })
        }
      }
      return {
        ...previous,
        customFields: next,
        audit: {
          ...previous.audit,
          updatedAt: timestamp,
          ...(actorId ? { updatedByActorId: actorId } : {}),
        },
      }
    })
    if (changes.size) throw new Error("Record niet gevonden.")
    Object.assign(records, { [entity]: updated })
  }
  if (history.length)
    records.actionHistory = [...records.actionHistory, ...history]
  return normalizeDomainState(records)
}
export function savePortfolioView(
  state: NormalizedDomainState,
  input: PortfolioView,
): NormalizedDomainState {
  const parsed = portfolioViewSchema.safeParse(input)
  if (!parsed.success)
    throw new Error("Geef de weergave een naam en kies minstens één kolom.")
  const data = customization(state.records)
  const view = parsed.data
  if (
    data.portfolioViews.some(
      (v) =>
        v.id !== view.id &&
        v.name.toLocaleLowerCase("nl") === view.name.toLocaleLowerCase("nl"),
    )
  )
    throw new Error("Een weergave met deze naam bestaat al.")
  const errors = validateView(view, data.fields, state.records)
  if (errors.length) throw new Error(errors.join(" "))
  return commitCustomization(state, {
    ...data,
    portfolioViews: [
      ...data.portfolioViews.filter((v) => v.id !== view.id),
      view,
    ],
    selectedPortfolioViewId: view.id,
  })
}
export function selectPortfolioView(
  state: NormalizedDomainState,
  id?: UUID,
): NormalizedDomainState {
  const data = customization(state.records)
  if (id && !data.portfolioViews.some((v) => v.id === id))
    throw new Error("Weergave niet gevonden.")
  const next = { ...data }
  delete next.selectedPortfolioViewId
  if (id) next.selectedPortfolioViewId = id
  return commitCustomization(state, next)
}
export function deletePortfolioView(
  state: NormalizedDomainState,
  id: UUID,
): NormalizedDomainState {
  const data = customization(state.records)
  const next = {
    ...data,
    portfolioViews: data.portfolioViews.filter((v) => v.id !== id),
  }
  if (next.selectedPortfolioViewId === id) delete next.selectedPortfolioViewId
  return commitCustomization(state, next)
}
export function validateView(
  view: PortfolioView,
  fields: readonly CustomFieldDefinition[],
  records?: DomainCollections,
): string[] {
  const columns = new Set([
    ...Object.keys(portfolioColumns),
    ...fields
      .filter((f) => f.entity === "projects")
      .map((f) => `custom:${f.id}`),
  ])
  const errors: string[] = []
  if (view.columns.some((c) => !columns.has(c)) || !columns.has(view.sortBy))
    errors.push("De weergave verwijst naar een onbekende kolom.")
  if (new Set(view.columns).size !== view.columns.length)
    errors.push("Een weergave bevat dubbele kolommen.")
  if (
    Object.keys(view.customFilters).some(
      (id) => !fields.some((f) => f.id === id && f.entity === "projects"),
    )
  )
    errors.push("Een filter verwijst naar een onbekend projectveld.")
  if (records) {
    const references = [
      [view.filters.chapterId, records.chapters],
      [
        view.filters.clusterId === "without-cluster"
          ? ""
          : view.filters.clusterId,
        records.clusters,
      ],
      [view.filters.coordinatorActorId, records.actors],
    ] as const
    for (const [id, collection] of references) {
      if (id && !collection.some((record) => record.id === id))
        errors.push(
          "Een opgeslagen filter verwijst naar een onbekend hoofdstuk, cluster of actor.",
        )
    }
  }
  return errors
}

function fieldCollections(field: CustomFieldDefinition): CustomFieldEntity[] {
  return field.entity === "groups" ? ["chapters", "clusters"] : [field.entity]
}

export function fieldUsage(
  records: DomainCollections,
  field: CustomFieldDefinition,
) {
  return fieldCollections(field).reduce(
    (count, entity) =>
      count +
      records[entity].filter((record) => {
        const value = record.customFields?.[field.id]
        return value !== undefined && value !== ""
      }).length,
    0,
  )
}

export function deleteCustomField(state: NormalizedDomainState, id: UUID) {
  const data = customization(state.records)
  const field = data.fields.find((f) => f.id === id)
  if (!field) throw new Error("Dit eigen veld bestaat niet meer.")
  const column = "custom:" + id
  const next = commitCustomization(state, {
    ...data,
    fields: data.fields.filter((f) => f.id !== id),
    ...(data.projectFields && {
      projectFields: {
        ...data.projectFields,
        order: data.projectFields.order.filter((key) => key !== id),
      },
    }),
    portfolioViews: data.portfolioViews.map((view) => {
      const columns = view.columns.filter((key) => key !== column)
      const customFilters = { ...view.customFilters }
      delete customFilters[id]
      return {
        ...view,
        customFilters,
        columns: columns.length ? columns : ["project"],
        sortBy: view.sortBy === column ? "project" : view.sortBy,
      }
    }),
  })
  const { records } = next
  const actorId = records.config[0]?.currentActorId
  const updatedAt = new Date().toISOString() as DateTime
  for (const entity of fieldCollections(field)) {
    const rows = records[entity].map((row) => {
      if (row.customFields?.[id] === undefined) return row
      const customFields = { ...row.customFields }
      delete customFields[id]
      return {
        ...row,
        customFields,
        audit: {
          ...row.audit,
          updatedAt,
          ...(actorId ? { updatedByActorId: actorId } : {}),
        },
      }
    })
    Object.assign(records, { [entity]: rows })
  }
  return normalizeDomainState(records)
}
