import type { UUID } from "../value-objects"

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

export interface CustomFieldDefinition {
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
export interface DataCustomization {
  projectFields?: ProjectFieldLayout
  fields: CustomFieldDefinition[]
  portfolioViews: PortfolioView[]
  selectedPortfolioViewId?: UUID
}
