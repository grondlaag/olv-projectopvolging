import type { UUID } from "../../domain"
import type { NormalizedDomainState } from "../services/domain-state"

/** Use the source index so another project's documents never enter this view. */
export function journalDocuments(state: NormalizedDomainState, objectId: UUID) {
  return (state.indices.evidenceByObjectId.get(objectId) ?? []).filter(
    (row) =>
      row.audit.active &&
      (row.objectType === "Project" || row.objectType === "Topic") &&
      (row.type === "Document" || !!row.urlOrReference),
  )
}

/** Compatibility projection for old MeetingLink evidence; malformed metadata is ignored. */
export function legacyActionMeetings(
  state: NormalizedDomainState,
  actionId: UUID,
) {
  return (state.indices.evidenceByObjectId.get(actionId) ?? []).flatMap(
    (row) => {
      if (
        !row.audit.active ||
        row.type !== "MeetingLink" ||
        row.objectType !== "Action" ||
        !row.description
      )
        return []
      try {
        const value: unknown = JSON.parse(row.description)
        if (
          !value ||
          typeof value !== "object" ||
          !("meetingId" in value) ||
          typeof value.meetingId !== "string"
        )
          return []
        const meeting = state.indices.meetingById.get(value.meetingId as UUID)
        return meeting ? [meeting] : []
      } catch {
        return []
      }
    },
  )
}
