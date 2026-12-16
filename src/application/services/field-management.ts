import {
  configurable,
  type FieldMode,
  type DateTime,
  type PortfolioView,
} from "../../domain"
import { customization, commitCustomization } from "./customization-service"
import {
  normalizeDomainState,
  type NormalizedDomainState as State,
  type DomainCollections,
} from "./domain-state"
import { validateDomainIntegrity } from "./domain-integrity"

export function fieldMode(
  records: DomainCollections,
  entity: string,
  key: string,
) {
  return customization(records).inactiveFields?.find(
    (f) => f.entity === entity && f.key === key,
  )?.mode
}
function referenced(v: PortfolioView, key: string) {
  const column = key === "coordinatorActorId" ? "coordinator" : key
  return (
    v.columns.includes(column) ||
    v.sortBy === column ||
    Object.hasOwn(v.filters, key)
  )
}
function cleanView(v: PortfolioView, key: string): PortfolioView {
  if (!referenced(v, key)) return v
  const column = key === "coordinatorActorId" ? "coordinator" : key
  const columns = v.columns.filter((k) => k !== column)
  const filters = { ...v.filters }
  delete filters[key]
  return {
    ...v,
    filters,
    columns: columns.length ? columns : ["project"],
    sortBy: v.sortBy === column ? "project" : v.sortBy,
  }
}
export function fieldImpact(
  records: DomainCollections,
  entity: string,
  key: string,
) {
  if (!configurable(entity, key)) throw Error("Dit systeemveld is beschermd.")
  const used = records[entity].filter((r) => {
    const value = Reflect.get(r, key)
    return value !== undefined && value !== ""
  })
  const views =
    entity === "projects"
      ? customization(records).portfolioViews.filter((v) => referenced(v, key))
          .length
      : 0
  const projects = new Set(used.map((r) => r.id))
  const planning =
    entity === "projects" &&
    [
      "startDate",
      "plannedEndDate",
      "actualEndDate",
      "progressPercent",
      "phase",
      "coordinatorActorId",
    ].includes(key)
      ? [
          ...records.projectPhases,
          ...records.planning,
          ...records.milestones,
        ].filter((r) => projects.has(r.projectId)).length
      : 0
  const locked =
    entity === "meetings" &&
    used.some((r) => "status" in r && r.status === "Definitief")
  return { count: used.length, views, planning, locked }
}
export function manageField(
  state: State,
  entity: string,
  key: string,
  mode: FieldMode | "active",
) {
  if (!configurable(entity, key)) throw Error("Dit systeemveld is beschermd.")
  const data = customization(state.records)
  const inactiveFields = (data.inactiveFields ?? []).filter(
    (f) => f.entity !== entity || f.key !== key,
  )
  if (mode !== "active") inactiveFields.push({ entity, key, mode })
  const next = commitCustomization(state, { ...data, inactiveFields })
  if (mode !== "removed") return next
  if (fieldImpact(state.records, entity, key).locked)
    throw Error(
      "Dit veld wordt gebruikt in definitief overleg. Archiveer het om de historiek te bewaren.",
    )
  const records = next.records
  const updatedAt = new Date().toISOString() as DateTime
  const actor = records.config[0]?.currentActorId
  const rows = records[entity].map((row) => {
    if (!Object.hasOwn(row, key)) return row
    const copy = {
      ...row,
      audit: {
        ...row.audit,
        updatedAt,
        ...(actor ? { updatedByActorId: actor } : {}),
      },
    }
    if (key === "priority") Object.assign(copy, { priority: "Normaal" })
    else if (
      (entity === "projects" && (key === "description" || key === "phase")) ||
      key === "context"
    )
      Reflect.set(copy, key, "")
    else Reflect.deleteProperty(copy, key)
    return copy
  })
  Object.assign(records, { [entity]: rows })
  const settings = customization(records)
  if (entity === "projects") {
    settings.portfolioViews = data.portfolioViews.map((v) => cleanView(v, key))
    if (data.projectFields)
      settings.projectFields = {
        ...data.projectFields,
        rules: data.projectFields.rules.filter((r) => r.key !== key),
      }
  }
  const before = new Set(
    validateDomainIntegrity(state.records).map((i) => JSON.stringify(i)),
  )
  if (
    validateDomainIntegrity(records).some((i) => !before.has(JSON.stringify(i)))
  )
    throw Error(
      "Andere gegevens zijn afhankelijk van dit veld. Archiveer het om de koppelingen te bewaren.",
    )
  return normalizeDomainState(records)
}
