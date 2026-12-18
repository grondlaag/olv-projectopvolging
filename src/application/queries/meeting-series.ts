import type { AgendaItem, Meeting, UUID } from "../../domain"
import { localDateSchema } from "../../validation"
import type { NormalizedDomainState } from "../services/domain-state"
import { addLocalDateDays, isActionOpen } from "./action-query"

export function nextDay(date: string) {
  return localDateSchema.safeParse(date).success
    ? addLocalDateDays(date, 1)
    : undefined
}

export function followingDate(meeting: Meeting, preferredDay?: number) {
  if (meeting.nextMeetingDate && meeting.nextMeetingDate > meeting.date)
    return meeting.nextMeetingDate
  if (!meeting.cadence) return ""
  const d = new Date(meeting.date + "T00:00:00Z")
  if (meeting.cadence === "month") {
    const day = preferredDay ?? d.getUTCDate()
    d.setUTCMonth(d.getUTCMonth() + 1, 1)
    const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0))
    d.setUTCDate(Math.min(day, last.getUTCDate()))
  } else d.setUTCDate(d.getUTCDate() + (meeting.cadence === "week" ? 7 : 14))
  return d.toISOString().slice(0, 10)
}

export function followingTitle(source: Meeting, date: string) {
  if (!localDateSchema.safeParse(date).success) return source.title
  const local = (value: string) => value.split("-").reverse().join("/")
  // Only update a matching trailing date, preserving dates in the subject itself.
  for (const [suffix, replacement] of [
    [local(source.date), local(date)],
    [source.date, date],
  ] as const) {
    if (source.title.endsWith(suffix))
      return source.title.slice(0, -suffix.length) + replacement
  }
  return source.title
}

export function followingNumber(
  number?: string,
  sourceDate?: string,
  date?: string,
) {
  if (!number) return ""
  const suffix = number.match(/\d+$/)?.[0]
  if (!suffix) return ""
  const prefix = number.slice(0, -suffix.length)
  if (
    sourceDate &&
    (suffix.length === 6 || suffix.length === 8) &&
    suffix === sourceDate.replaceAll("-", "").slice(-suffix.length)
  ) {
    if (!date || !localDateSchema.safeParse(date).success) return ""
    return prefix + date.replaceAll("-", "").slice(-suffix.length)
  }
  return prefix + String(BigInt(suffix) + 1n).padStart(suffix.length, "0")
}

export function seriesHasNumber(
  state: NormalizedDomainState,
  sourceId: UUID,
  number: string,
  editingId?: UUID,
) {
  const visited = new Set<UUID>()
  const children = new Map<UUID, UUID[]>()
  for (const m of state.records.meetings) {
    if (!m.sourceMeetingId || !m.audit.active) continue
    const list = children.get(m.sourceMeetingId) ?? []
    list.push(m.id)
    children.set(m.sourceMeetingId, list)
  }
  const normalized = number.trim().toUpperCase()
  const pending = [sourceId]
  while (pending.length) {
    const id = pending.pop()!
    if (visited.has(id)) continue
    visited.add(id)
    const m = state.indices.meetingById.get(id)
    if (!m?.audit.active) continue
    if (id !== editingId && m.number?.trim().toUpperCase() === normalized)
      return true
    if (m.sourceMeetingId) pending.push(m.sourceMeetingId)
    pending.push(...(children.get(id) ?? []))
  }
  return false
}

// A queued reminder must not overwrite the purpose or recurrence of an agenda point.
export function carriedAgenda(
  state: NormalizedDomainState,
  source: Meeting,
  pending?: ReadonlySet<UUID>,
) {
  const unique = new Map<
    string,
    AgendaItem | NonNullable<Meeting["nextAgenda"]>[number]
  >()
  const items = (state.indices.agendaItemsByMeeting.get(source.id) ?? [])
    .filter(
      (item) =>
        item.audit.active &&
        (item.discussionStatus === "Doorgeschoven" ||
          item.recurring ||
          pending?.has(item.id)),
    )
    .sort((a, b) => a.order - b.order)
  for (const item of [...items, ...(source.nextAgenda ?? [])]) {
    if (!item.objectId) continue
    if (item.objectType === "Action") {
      const action = state.indices.actionById.get(item.objectId)
      if (!action || !isActionOpen(action)) continue
    } else if (item.objectType !== "Topic" && item.objectType !== "Project")
      continue
    const key = item.objectType + ":" + item.objectId
    const previous = unique.get(key)
    if (!previous) unique.set(key, item)
    else if (!("meetingId" in item)) unique.set(key, { ...previous, ...item })
  }
  return [...unique.values()]
}

export function earlierMeetings(
  state: NormalizedDomainState,
  meeting: Meeting,
) {
  const rows: Meeting[] = []
  const seen = new Set([meeting.id])
  let id = meeting.sourceMeetingId
  while (id && !seen.has(id)) {
    seen.add(id)
    const row = state.indices.meetingById.get(id)
    if (!row?.audit.active) break
    rows.push(row)
    id = row.sourceMeetingId
  }
  return rows
}
export function lastDiscussion(
  state: NormalizedDomainState,
  meeting: Meeting,
  topic: UUID,
  project?: UUID,
) {
  return earlierMeetings(state, meeting).find(
    (row) =>
      (state.indices.agendaItemsByMeeting.get(row.id) ?? []).some(
        (a) =>
          a.audit.active &&
          a.discussionStatus === "Besproken" &&
          ((a.objectType === "Topic" && a.objectId === topic) ||
            (a.objectType === "Project" &&
              a.objectId === project &&
              topic === project)),
      ) ||
      (state.indices.updatesByMeeting.get(row.id) ?? []).some(
        (u) => u.audit.active && u.objectId === topic,
      ) ||
      (state.indices.actionsByMeeting.get(row.id) ?? []).some(
        (a) => a.audit.active && a.objectId === topic,
      ),
  )
}
