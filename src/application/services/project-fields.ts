import { normalizeDomainState } from "./domain-state"
import {
  projectChoiceKeys,
  projectFieldKeys,
  type ProjectFieldKey,
  type ProjectFieldLayout,
  type ProjectFieldRule,
  type UUID,
  type DateTime,
  type CustomFieldDefinition,
  type ChoiceList,
} from "../../domain"
import { projectFieldLayoutSchema } from "../../validation/customization"
import {
  customization,
  commitCustomization,
  fieldsFor,
  fieldTypeLabels,
  portfolioColumns,
  saveField,
} from "./customization-service"
import { objectCatalog } from "./object-catalog"
import type {
  DomainCollections,
  NormalizedDomainState as State,
} from "./domain-state"

type ChoiceKey = (typeof projectChoiceKeys)[number]
export function hasChoices(key: string): key is ChoiceKey {
  return projectChoiceKeys.some((k) => k === key)
}
const listKey = (key: ChoiceKey) => (key === "phase" ? "project-phase" : key)
const typeNames: Record<ProjectFieldKey, string> = {
  description: "Lange tekst",
  phase: "Tekst",
  site: "Tekst",
  location: "Tekst",
  department: "Tekst",
  coordinatorActorId: "Actor",
  startDate: "Datum",
  plannedEndDate: "Datum",
  actualEndDate: "Datum",
  progressPercent: "Percentage",
  size: "Vaste keuzes",
  documentsUrl: "Link",
}
export type ProjectField = {
  name: string
  typeName: string
  key: ProjectFieldKey | UUID
  column: string
  showInDetail: boolean
  required: boolean
  availableInPortfolio: boolean
  options: string[]
} & (
  | { custom: CustomFieldDefinition; native?: never; strict: false }
  | { native: ProjectFieldKey; custom?: never; strict: boolean }
)

function choices(records: DomainCollections, key: ChoiceKey) {
  return records.choiceLists
    .filter((c) => c.listKey === listKey(key) && c.active && c.audit.active)
    .sort((a, b) => a.order - b.order)
    .map((c) => c.label)
}
export function archivedProjectChoices(
  records: DomainCollections,
  key: ChoiceKey,
) {
  return records.choiceLists
    .filter((c) => c.listKey === listKey(key) && !c.active && !c.system)
    .map((c) => c.label)
}
export function customFieldRow(field: CustomFieldDefinition): ProjectField {
  return {
    key: field.id,
    custom: field,
    column: "custom:" + field.id,
    name: field.name,
    typeName: fieldTypeLabels[field.type],
    required: field.required,
    showInDetail:
      field.showInDetail || (field.entity === "projects" && field.required),
    availableInPortfolio: field.availableInPortfolio,
    strict: false,
    options: field.options,
  }
}
export function projectFields(records: DomainCollections): ProjectField[] {
  const config = customization(records).projectFields
  const order = new Map(config?.order.map((key, i) => [key, i]))
  const native = projectFieldKeys.map((key): ProjectField => {
    const rule = config?.rules.find((r) => r.key === key)
    const inactive = customization(records).inactiveFields?.some(
      (f) => f.entity === "projects" && f.key === key,
    )
    const options = hasChoices(key) ? choices(records, key) : []
    return {
      native: key,
      key,
      column: key === "coordinatorActorId" ? "coordinator" : key,
      name: objectCatalog.projects.extra[key]!,
      typeName: rule?.strict
        ? "Keuzelijst"
        : options.length
          ? "Suggesties"
          : typeNames[key],
      showInDetail: !inactive && (rule?.showInDetail ?? true),
      required: !inactive && (rule?.required ?? false),
      availableInPortfolio: !inactive && (rule?.availableInPortfolio ?? true),
      strict: rule?.strict ?? false,
      options,
    }
  })
  const custom = fieldsFor(records, "projects").map(customFieldRow)
  const sorted = [...native, ...custom].sort(
    (a, b) =>
      (order.get(a.key) ?? order.size) - (order.get(b.key) ?? order.size),
  )
  // The field list and inspector use the same ordering while groups exist.
  if (customization(records).fieldGroups?.some((g) => g.entity === "projects"))
    return [...sorted.filter((f) => f.native), ...custom]
  return sorted
}

export function projectLayoutIssue(
  records: DomainCollections,
  layout = customization(records).projectFields,
) {
  if (!layout) return
  const allowed = new Set<string>([
    ...projectFieldKeys,
    ...fieldsFor(records, "projects").map((f) => f.id),
  ])
  if (layout.order.some((k) => !allowed.has(k)))
    return "De volgorde verwijst naar een onbekend projectveld."
  for (const r of layout.rules)
    if (r.strict && hasChoices(r.key) && !choices(records, r.key).length)
      return "Een vaste keuzelijst moet minstens één keuze bevatten."
}
function saveLayout(state: State, layout: ProjectFieldLayout) {
  const parsed = projectFieldLayoutSchema.safeParse(layout)
  if (!parsed.success)
    throw Error(
      "Een verplicht veld moet zichtbaar zijn in de fiche. Controleer ook de volgorde en het veldtype.",
    )
  const problem = projectLayoutIssue(state.records, parsed.data)
  if (problem) throw Error(problem)
  return commitCustomization(state, {
    ...customization(state.records),
    projectFields: parsed.data,
  })
}
function layout(state: State) {
  return customization(state.records).projectFields ?? { rules: [], order: [] }
}
export function moveProjectField(
  state: State,
  key: ProjectField["key"],
  target: ProjectField["key"],
) {
  const order = projectFields(state.records).map((f) => f.key)
  const from = order.indexOf(key),
    to = order.indexOf(target)
  if (from < 0 || to < 0) throw Error("Veld niet gevonden.")
  if (from === to) return state
  order.splice(from, 1)
  order.splice(to, 0, key)
  return saveLayout(state, { ...layout(state), order })
}
type Flags = Pick<
  ProjectFieldRule,
  "required" | "showInDetail" | "availableInPortfolio"
>
export function setProjectFieldFlags(
  state: State,
  key: ProjectField["key"],
  flags: Partial<Flags>,
) {
  const field = projectFields(state.records).find((f) => f.key === key)
  if (!field) throw Error("Veld niet gevonden.")
  const next = {
    showInDetail: field.showInDetail,
    required: field.required,
    availableInPortfolio: field.availableInPortfolio,
    ...flags,
  }
  if (next.required && !next.showInDetail)
    throw Error("Een verplicht veld moet zichtbaar zijn in de fiche.")
  if (field.custom) return saveField(state, { ...field.custom, ...next })
  return saveRule(state, { key: field.native, ...next, strict: field.strict })
}
function saveRule(state: State, rule: ProjectFieldRule) {
  const previous = layout(state)
  return saveLayout(state, {
    ...previous,
    rules: [...previous.rules.filter((r) => r.key !== rule.key), rule],
  })
}

// These choices predate typed references. Rename only exact matches in the same column.
export function renameProjectChoice(
  state: State,
  key: ChoiceKey,
  previous: string,
  input: string,
) {
  const label = input.trim()
  if (!label || /[\r\n\t]/.test(label)) throw Error("Vul één naam in.")
  const list = state.records.choiceLists.filter(
    (c) => c.listKey === listKey(key),
  )
  const matches = list.filter(
    (c) => c.label === previous && c.active && c.audit.active,
  )
  if (matches.length !== 1) throw Error("Controleer de oorspronkelijke keuze.")
  const item = matches[0]!
  if (label === previous) return state
  if (
    list.some(
      (c) =>
        c.id !== item.id &&
        c.label.toLocaleLowerCase("nl") === label.toLocaleLowerCase("nl"),
    )
  )
    throw Error("Deze naam bestaat al. Controleer ook het archief.")
  const data = customization(state.records)
  const actor = state.records.config[0]?.currentActorId
  const modified = {
    updatedAt: new Date().toISOString() as DateTime,
    ...(actor ? { updatedByActorId: actor } : {}),
  }
  const choiceLists = state.records.choiceLists.map((c) =>
    c.id === item.id ? { ...c, label, audit: { ...c.audit, ...modified } } : c,
  )
  const projects = state.records.projects.map((project) =>
    project[key] === previous
      ? { ...project, [key]: label, audit: { ...project.audit, ...modified } }
      : project,
  )
  const portfolioViews = data.portfolioViews.map((view) =>
    view.filters[key] === previous
      ? { ...view, filters: { ...view.filters, [key]: label } }
      : view,
  )
  const updated = commitCustomization(state, { ...data, portfolioViews })
  return normalizeDomainState({ ...updated.records, projects, choiceLists })
}

// Keep the original list record and technical key on reorder or reactivation.
// Existing project values are labels and are never rewritten by this change.
export function setProjectChoices(
  state: State,
  key: ChoiceKey,
  labels: string[],
  strict: boolean,
) {
  const values = labels.map((v) => v.trim()).filter(Boolean)
  if (strict && !values.length) throw Error("Vul minstens één keuze in.")
  const lower = (s: string) => s.toLocaleLowerCase("nl")
  if (new Set(values.map(lower)).size !== values.length)
    throw Error("Elke keuze mag maar één keer voorkomen.")
  const field = projectFields(state.records).find((f) => f.key === key)!
  const list = state.records.choiceLists
    .filter((c) => c.listKey === listKey(key))
    .sort((a, b) => Number(b.active) - Number(a.active))
  const usedKeys = new Set(list.map((item) => lower(item.valueKey)))
  const index = new Map<string, ChoiceList>()
  for (const item of list)
    if (!index.has(item.label)) index.set(item.label, item)
  const now = new Date().toISOString() as DateTime
  const actor = state.records.config[0]?.currentActorId
  const modified = {
    updatedAt: now,
    ...(actor ? { updatedByActorId: actor } : {}),
  }
  const patches = new Map<UUID, ChoiceList>()
  const additions: ChoiceList[] = []
  values.forEach((label, i) => {
    const previous = index.get(label)
    const order = i + 1
    if (previous)
      patches.set(previous.id, {
        ...previous,
        active: true,
        order,
        audit: { ...previous.audit, ...modified, active: true },
      })
    else {
      const id = crypto.randomUUID() as UUID
      const base =
        lower(label)
          .normalize("NFD")
          .replace(/\p{M}/gu, "")
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "") || "waarde"
      let valueKey = base
      for (let suffix = 2; usedKeys.has(valueKey); suffix++)
        valueKey = base + "-" + suffix
      usedKeys.add(valueKey)
      additions.push({
        id,
        label,
        order,
        system: false,
        listKey: listKey(key),
        valueKey,
        active: true,
        audit: {
          ...modified,
          active: true,
          createdAt: now,
          ...(actor ? { createdByActorId: actor } : {}),
        },
      })
    }
  })
  for (const item of list) {
    if (
      item.system &&
      Boolean(patches.get(item.id)) !== (item.active && item.audit.active)
    )
      throw Error("Een vaste systeemkeuze kan niet worden gewijzigd.")
    if (!patches.has(item.id) && item.active)
      patches.set(item.id, {
        ...item,
        active: false,
        audit: { ...item.audit, ...modified, active: false },
      })
  }
  const choiceLists = [
    ...state.records.choiceLists.map((c) => patches.get(c.id) ?? c),
    ...additions,
  ]
  return saveRule(
    { ...state, records: { ...state.records, choiceLists } },
    {
      key,
      strict,
      showInDetail: field.showInDetail,
      required: field.required,
      availableInPortfolio: field.availableInPortfolio,
    },
  )
}

export function projectFieldError(
  field: ProjectField,
  value: unknown,
  previous: unknown,
) {
  const text = String(value ?? "").trim()
  if (!text) return field.required ? field.name + " is verplicht." : undefined
  if (
    field.strict &&
    text !== String(previous ?? "").trim() &&
    !field.options.includes(text)
  )
    return "Kies een geldige waarde voor " + field.name + "."
}
export function portfolioFieldLabels(fields: ProjectField[]) {
  const labels = new Map(Object.entries(portfolioColumns))
  for (const f of fields) {
    if (!f.availableInPortfolio || f.custom?.archived) labels.delete(f.column)
    else if (f.custom) labels.set(f.column, f.name)
  }
  return labels
}
