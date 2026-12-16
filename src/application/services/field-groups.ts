import type {
  CustomFieldDefinition as Field,
  CustomFieldGroup,
  CustomFieldTarget,
  UUID,
} from "../../domain"
import { fieldGroupSchema } from "../../validation/customization"
import {
  commitCustomization,
  customization,
  overlappingTargets,
} from "./customization-service"
import type {
  DomainCollections,
  NormalizedDomainState as State,
} from "./domain-state"

export function fieldGroups(
  records: DomainCollections,
  entity: CustomFieldTarget,
) {
  return (customization(records).fieldGroups ?? []).filter((g) =>
    overlappingTargets(g.entity, entity),
  )
}
export function fieldSections(
  groups: readonly CustomFieldGroup[],
  fields: readonly Field[],
) {
  const byGroup = new Map<UUID | undefined, Field[]>()
  for (const field of fields) {
    const list = byGroup.get(field.groupId) ?? []
    list.push(field)
    byGroup.set(field.groupId, list)
  }
  return [
    ...groups.map((group) => ({ group, fields: byGroup.get(group.id) ?? [] })),
    { group: undefined, fields: byGroup.get(undefined) ?? [] },
  ]
}
export function saveFieldGroup(
  state: State,
  entity: CustomFieldTarget,
  name: string,
  id?: UUID,
) {
  const data = customization(state.records)
  const groups = data.fieldGroups ?? []
  const parsed = fieldGroupSchema.safeParse({
    entity,
    name,
    id: id ?? crypto.randomUUID(),
  })
  if (!parsed.success)
    throw Error("Geef de veldgroep een naam van maximaal 80 tekens.")
  const group = parsed.data
  if (group.name.toLocaleLowerCase("nl") === "zonder groep")
    throw Error("Kies een andere naam dan ‘Zonder groep’.")
  if (id && !groups.some((g) => g.id === id && g.entity === entity))
    throw Error("Deze veldgroep bestaat niet meer.")
  if (
    groups.some(
      (g) =>
        overlappingTargets(g.entity, entity) &&
        g.id !== id &&
        g.name.toLocaleLowerCase("nl") === group.name.toLocaleLowerCase("nl"),
    )
  )
    throw Error("Deze veldgroep bestaat al.")
  return commitCustomization(state, {
    ...data,
    fieldGroups: id
      ? groups.map((g) => (g.id === id ? group : g))
      : [...groups, group],
  })
}
export function moveFieldGroup(state: State, id: UUID, target: UUID) {
  const data = customization(state.records)
  const groups = [...(data.fieldGroups ?? [])]
  const from = groups.findIndex((g) => g.id === id),
    to = groups.findIndex((g) => g.id === target)
  if (from < 0 || to < 0 || groups[from]!.entity !== groups[to]!.entity)
    throw Error("Controleer de gekozen veldgroep.")
  groups.splice(to, 0, groups.splice(from, 1)[0]!)
  return commitCustomization(state, { ...data, fieldGroups: groups })
}
export function assignGroup(field: Field, groupId: UUID | undefined) {
  const next = { ...field }
  if (groupId) next.groupId = groupId
  else delete next.groupId
  return next
}
export function dissolveFieldGroup(state: State, id: UUID) {
  const data = customization(state.records)
  return commitCustomization(state, {
    ...data,
    fieldGroups: data.fieldGroups?.filter((g) => g.id !== id) ?? [],
    fields: data.fields.map((f) =>
      f.groupId === id ? assignGroup(f, undefined) : f,
    ),
  })
}
