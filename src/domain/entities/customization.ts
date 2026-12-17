import type { ActorType, UUID } from "../value-objects"

export const customFieldEntities = [
  "projects",
  "topics",
  "clusters",
  "chapters",
  "actors",
  "actions",
  "meetings",
] as const
export type CustomFieldEntity = (typeof customFieldEntities)[number]
// Groups span both historical storage collections without duplicating values.
export const customFieldTargets = [...customFieldEntities, "groups"] as const
export type CustomFieldTarget = (typeof customFieldTargets)[number]
export const customFieldTypes = [
  "text",
  "number",
  "date",
  "boolean",
  "choice",
] as const
export type CustomFieldType = (typeof customFieldTypes)[number]
export type CustomFieldValues = Record<string, string | number | boolean>

export interface ActorTypeOption {
  key: ActorType
  label: string
}
export interface CustomFieldGroup {
  id: UUID
  entity: CustomFieldTarget
  name: string
}
export interface CustomFieldDefinition {
  groupId?: UUID | undefined
  id: UUID
  entity: CustomFieldTarget
  name: string
  type: CustomFieldType
  description: string
  required: boolean
  showInDetail: boolean
  availableInPortfolio: boolean
  options: string[]
  order: number
  archived: boolean
}

export interface PortfolioView {
  id: UUID
  name: string
  columns: string[]
  filters: Record<string, string>
  customFilters: Record<string, string>
  sortBy: string
  sortDirection: "asc" | "desc"
  grouping: "hierarchy" | "none"
}

export const projectChoiceKeys = [
  "phase",
  "site",
  "location",
  "department",
] as const
export const projectFieldKeys = [
  "description",
  "phase",
  "coordinatorActorId",
  "site",
  "location",
  "department",
  "startDate",
  "plannedEndDate",
  "actualEndDate",
  "progressPercent",
  "size",
  "documentsUrl",
] as const
export type ProjectFieldKey = (typeof projectFieldKeys)[number]
export interface ProjectFieldRule {
  key: ProjectFieldKey
  showInDetail: boolean
  required: boolean
  availableInPortfolio: boolean
  strict: boolean
}
export interface ProjectFieldLayout {
  order: (ProjectFieldKey | UUID)[]
  rules: ProjectFieldRule[]
}
export const journalKinds = [
  "update",
  "action",
  "decision_request",
  "decision",
] as const
export type JournalLabels = Record<(typeof journalKinds)[number], string>
export const defaultJournalLabels: JournalLabels = {
  update: "Update",
  action: "Actie",
  decision_request: "Beslissing nodig",
  decision: "Beslissing",
}

export interface JournalVariant {
  id: UUID
  label: string
  base: keyof JournalLabels
  archived: boolean
}
export interface DataCustomization {
  journalVariants?: JournalVariant[]
  actorTypes?: ActorTypeOption[]
  fieldGroups?: CustomFieldGroup[]
  journalLabels?: JournalLabels
  inactiveFields?: { entity: FieldEntity; key: string; mode: FieldMode }[]
  projectFields?: ProjectFieldLayout
  fields: CustomFieldDefinition[]
  portfolioViews: PortfolioView[]
  selectedPortfolioViewId?: UUID
}

// An explicit allowlist keeps identifiers, mandatory relations and calculated fields protected.
export const configurableFields = {
  projects: projectFieldKeys,
  actors: ["email", "organization", "role"],
  topics: ["context", "ownerActorId", "priority"],
  actions: ["deadline", "followUpDate", "description", "priority"],
  meetings: ["number", "chairActorId", "reporterActorId"],
} as const
export type FieldEntity = keyof typeof configurableFields
export type FieldMode = "archived" | "removed"
export function configurable(
  entity: string,
  key: string,
): entity is FieldEntity {
  return (
    Object.hasOwn(configurableFields, entity) &&
    configurableFields[entity as FieldEntity].some((k) => k === key)
  )
}
