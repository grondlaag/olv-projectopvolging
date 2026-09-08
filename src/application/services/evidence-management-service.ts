import type {
  DateTime,
  Evidence,
  LocalDate,
  ObjectType,
  UUID,
} from "../../domain"
import {
  normalizeDomainState,
  type NormalizedDomainState,
} from "./domain-state"
import { validateDomainIntegrity } from "./domain-integrity"
import { localDateSchema } from "../../validation"

export interface EvidenceInput {
  objectType: ObjectType
  objectId: UUID
  title: string
  type: string
  description?: string
  urlOrReference?: string
  date?: LocalDate
}

export class EvidenceManagementService {
  save(state: NormalizedDomainState, input: EvidenceInput, replacesId?: UUID) {
    if (!input.title.trim())
      throw new Error("Geef het bestand of bewijs een titel.")
    if (input.date && !localDateSchema.safeParse(input.date).success)
      throw new Error("Gebruik een geldige datum.")
    const reference = input.urlOrReference?.trim()
    if (
      reference &&
      /^[a-z][a-z0-9+.-]*:/i.test(reference) &&
      !/^https?:\/\//i.test(reference) &&
      !/^[a-z]:[\\/]/i.test(reference)
    )
      throw new Error("Gebruik een https-link of een lokaal bestandspad.")
    const previous = replacesId
      ? state.records.evidence.find((item) => item.id === replacesId)
      : undefined
    if (
      replacesId &&
      (!previous ||
        previous.objectId !== input.objectId ||
        previous.objectType !== input.objectType)
    )
      throw new Error("De vorige versie hoort niet bij dit bronrecord.")
    const now = new Date().toISOString() as DateTime
    const actorId = state.records.config[0]?.currentActorId
    const audit = {
      createdAt: now,
      updatedAt: now,
      active: true,
      ...(actorId
        ? { createdByActorId: actorId, updatedByActorId: actorId }
        : {}),
    }
    const record: Evidence = {
      ...previous,
      ...input,
      id: crypto.randomUUID() as UUID,
      title: input.title.trim(),
      type: input.type.trim() || "Document",
      audit,
    }
    if (reference) record.urlOrReference = reference
    else delete record.urlOrReference
    const records = structuredClone(state.records)
    records.evidence.push(record)
    if (previous)
      records.evidence.push({
        id: crypto.randomUUID() as UUID,
        objectType: "Evidence",
        objectId: previous.id,
        type: "Bestandsversie",
        title: `Opvolgende versie: ${record.title}`,
        urlOrReference: `#/dashboard?record=evidence:${record.id}`,
        audit,
      })
    const issues = validateDomainIntegrity(records)
    if (issues.length) throw new Error(issues[0]!.message)
    return { state: normalizeDomainState(records), record }
  }
}
