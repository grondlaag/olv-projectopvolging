import type { JournalEntryType } from "../queries/project-journal-query"

// Private working text. Never part of a shared domain record or JSON export.
export interface JournalDraft {
  value: string
  type: JournalEntryType
  journalKindId?: import("../../domain").UUID | undefined
  doc: boolean
  reference: string
  photo: string
  actor?: string
  deadline?: string
  priority?: string
  current?: boolean
}
export type JournalDrafts = Record<string, JournalDraft>
export function draftKey(topic: string, agenda?: string) {
  return (agenda ? "agenda:" + agenda : "journal") + ":" + topic
}
export const emptyDraft: JournalDraft = {
  value: "",
  type: "update",
  doc: false,
  reference: "",
  photo: "",
}
