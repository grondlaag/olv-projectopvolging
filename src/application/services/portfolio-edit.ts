import { projectFields, projectFieldError } from "./project-fields"
import {
  projectStatuses,
  projectSizes,
  type UUID,
  type Project,
  type DateTime,
} from "../../domain"
import {
  normalizeDomainState,
  type NormalizedDomainState,
} from "./domain-state"
import { fieldsFor, validateCustomValues } from "./customization-service"
import { validateProjectInput } from "./project-management-service"

export interface Change {
  id: UUID
  column: string
  value: string
}
const textFields = [
  "title",
  "phase",
  "site",
  "location",
  "department",
  "description",
]
const dates = ["plannedEndDate", "actualEndDate", "startDate"]
export function editable(key: string) {
  return (
    textFields.includes(key) ||
    dates.includes(key) ||
    ["coordinator", "progressPercent", "status", "size"].includes(key) ||
    key.startsWith("custom:")
  )
}
function numberValue(value: string) {
  if (!/^[+-]?\d+([,.]\d+)?$/.test(value))
    throw Error("Vul een geldig getal in.")
  const n = Number(value.replace(",", "."))
  if (!Number.isFinite(n)) throw Error("Ongeldig getal.")
  return n
}
function dateValue(value: string) {
  const iso = value.replace(/^(\d{2})\/(\d{2})\/(\d{4})$/, "$3-$2-$1")
  const d = new Date(iso)
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(iso) ||
    !Number.isFinite(+d) ||
    d.toISOString().slice(0, 10) !== iso
  )
    throw Error("Gebruik een geldige datum (dd/mm/jjjj).")
  return iso
}
// Stage and validate all rows before publishing a single state change.
export function editPortfolio(
  state: NormalizedDomainState,
  changes: Change[],
  context: "portfolio" | "fiche" = "portfolio",
) {
  const policies = new Map(
    projectFields(state.records).map((f) => [f.column, f]),
  )
  const fields = fieldsFor(state.records, "projects")
  const edits = new Map<UUID, Project>()
  const actor = state.records.config[0]?.currentActorId
  const timestamp = new Date().toISOString() as DateTime
  for (const { id, column, value } of changes) {
    const source = state.indices.projectById.get(id)
    if (!source || !editable(column))
      throw Error("De selectie bevat een alleen-lezen kolom.")
    const policy = policies.get(column)
    if (policy) {
      if (
        context === "portfolio"
          ? !policy.availableInPortfolio
          : !policy.showInDetail
      )
        throw Error("Dit veld is hier niet beschikbaar.")
      const issue = projectFieldError(
        policy,
        value,
        policy.native ? source[policy.native] : undefined,
      )
      if (issue) throw Error(issue)
    }
    const row = edits.get(id) ?? {
      ...source,
      audit: {
        ...source.audit,
        updatedAt: timestamp,
        ...(actor ? { updatedByActorId: actor } : {}),
      },
    }
    const raw = value.trim()
    const key = column === "coordinator" ? "coordinatorActorId" : column
    if (column.startsWith("custom:")) {
      const field = fields.find(
        (f) =>
          f.id === column.slice(7) &&
          !f.archived &&
          (context === "fiche" ? f.showInDetail : f.availableInPortfolio),
      )
      if (!field) throw Error("Dit veld is niet meer beschikbaar.")
      const values = { ...row.customFields }
      if (!raw) delete values[field.id]
      else if (field.type === "number") values[field.id] = numberValue(raw)
      else if (field.type === "date") values[field.id] = dateValue(raw)
      else if (field.type === "boolean") {
        if (!/^(ja|nee|true|false)$/i.test(raw))
          throw Error("Gebruik ja of nee.")
        values[field.id] = /^(ja|true)$/i.test(raw)
      } else values[field.id] = raw
      row.customFields = values
    } else if (
      !raw &&
      !["title", "description", "phase", "status"].includes(key)
    )
      Reflect.deleteProperty(row, key)
    else if (key === "progressPercent")
      row.progressPercent = numberValue(raw.replace(/%$/, ""))
    else if (key === "coordinatorActorId") {
      const matches = state.records.actors.filter(
        (a) => a.active && (a.id === raw || a.displayName === raw),
      )
      if (matches.length !== 1) throw Error("Kies één actieve coördinator.")
      row.coordinatorActorId = matches[0]!.id
    } else {
      if (key === "status" && !projectStatuses.some((v) => v === raw))
        throw Error("Ongeldige projectstatus.")
      if (key === "size" && !projectSizes.some((v) => v === raw))
        throw Error("Ongeldige omvang.")
      Reflect.set(row, key, dates.includes(key) ? dateValue(raw) : raw)
    }
    edits.set(id, row)
  }
  for (const row of edits.values()) {
    validateProjectInput(state, row, state.indices.projectById.get(row.id))
    if (
      row.customFields !== state.indices.projectById.get(row.id)?.customFields
    ) {
      const errors = validateCustomValues(fields, row.customFields ?? {})
      if (errors.length) throw Error(errors.join(" "))
    }
  }
  return normalizeDomainState({
    ...state.records,
    projects: state.records.projects.map((row) => edits.get(row.id) ?? row),
  })
}
