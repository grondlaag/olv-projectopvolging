import {
  actorTypes,
  type ActorType,
  type ActorTypeOption,
  type UUID,
} from "../../domain"
import { actorOptionsSchema } from "../../validation/customization"
import type {
  DomainCollections,
  NormalizedDomainState as State,
} from "./domain-state"
import { commitCustomization, customization } from "./customization-service"

const defaults = actorTypes.map((key) => ({ key, label: key }))
export function actorOptions(
  records: DomainCollections,
): readonly ActorTypeOption[] {
  return records.config[0]?.customization?.actorTypes ?? defaults
}
export function actorTypeLabel(records: DomainCollections, key: ActorType) {
  return (
    actorOptions(records).find((o) => o.key === key)?.label ??
    "Onbekend actortype"
  )
}
export function actorTypeForCell(records: DomainCollections, input: string) {
  const text = input.trim().toLocaleLowerCase("nl")
  if (!text) return "Intern"
  const type = actorOptions(records).find(
    (o) => o.label.toLocaleLowerCase("nl") === text,
  )
  if (!type)
    throw Error(
      "Onbekend actortype ‘" + input + "’. Controleer Type bij Actorvelden.",
    )
  return type.key
}
export function assertActorType(records: DomainCollections, type: ActorType) {
  if (!actorOptions(records).some((o) => o.key === type))
    throw Error("Kies een bestaand actortype.")
}
export function saveActorOptions(
  state: State,
  rows: readonly ActorTypeOption[],
) {
  const parsed = actorOptionsSchema.safeParse(rows)
  if (!parsed.success)
    throw Error("Kies unieke, niet-lege typenamen van maximaal 80 tekens.")
  const keys = new Set(parsed.data.map((o) => o.key))
  if (actorOptions(state.records).some((o) => !keys.has(o.key)))
    throw Error("Bestaande actortypes moeten behouden blijven.")
  return commitCustomization(state, {
    ...customization(state.records),
    actorTypes: parsed.data,
  })
}
export function newActorOption(label: string): ActorTypeOption {
  return { key: crypto.randomUUID() as UUID, label }
}
