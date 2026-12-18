import type { Meeting, UUID, LocalDate, DateTime } from "../../domain"
import { localDateSchema } from "../../validation"
import {
  normalizeDomainState,
  type NormalizedDomainState as State,
} from "./domain-state"
import { cloneDomainCollections } from "./semantic-comparison"
import { validateDomainIntegrity } from "./domain-integrity"
import {
  MeetingManagementService,
  assignableMeetingActor,
} from "./meeting-management-service"
import {
  followingTitle,
  followingNumber,
  followingDate,
} from "../queries/meeting-series"
import { addLocalDateDays } from "../queries/action-query"

const service = new MeetingManagementService()
const now = () => new Date().toISOString() as DateTime
function changed(records: State["records"]) {
  const issue = validateDomainIntegrity(records)[0]
  if (issue) throw Error(issue.message)
  return normalizeDomainState(records)
}
function day(date: string) {
  if (!localDateSchema.safeParse(date).success)
    throw Error("Kies een geldige datum.")
  return date as LocalDate
}
function active(state: State, id: UUID) {
  const m = state.indices.meetingById.get(id)
  if (!m?.audit.active) throw Error("Overleg niet gevonden.")
  return m
}
export function series(state: State, id: UUID) {
  const children = new Map<UUID, Meeting>()
  const forks = new Set<UUID>()
  for (const m of state.records.meetings)
    if (m.audit.active && m.sourceMeetingId) {
      if (children.has(m.sourceMeetingId)) forks.add(m.sourceMeetingId)
      children.set(m.sourceMeetingId, m)
    }
  const seen = new Set<UUID>()
  let first = active(state, id)
  while (first.sourceMeetingId && !seen.has(first.id)) {
    seen.add(first.id)
    const p = state.indices.meetingById.get(first.sourceMeetingId)
    if (!p?.audit.active) break
    first = p
  }
  const list: Meeting[] = []
  seen.clear()
  let m: Meeting | undefined = first
  while (m && !seen.has(m.id)) {
    seen.add(m.id)
    list.push(m)
    m = children.get(m.id)
  }
  return { list, invalid: !!m || list.some((m) => forks.has(m.id)) }
}
function chain(state: State, id: UUID) {
  const { list, invalid } = series(state, id)
  if (invalid)
    throw Error(
      "Deze reeks bevat vertakkingen of een kring. Controleer de bronkoppelingen.",
    )
  return list
}
function editable(m: Meeting) {
  if (m.endedAt || m.status !== "Concept")
    throw Error("Een afgerond overleg blijft op de oorspronkelijke datum.")
}
function touch(m: Meeting, state: State) {
  const actor = state.records.config[0]?.currentActorId
  m.audit = {
    ...m.audit,
    updatedAt: now(),
    ...(actor ? { updatedByActorId: actor } : {}),
  }
}
export function shiftMeeting(
  state: State,
  id: UUID,
  date: string,
  following: boolean,
) {
  const m = active(state, id)
  const list = chain(state, id)
  const start = list.findIndex((x) => x.id === id)
  const delta = (Date.parse(day(date)) - Date.parse(m.date)) / 86400000
  const records = cloneDomainCollections(state.records)
  const map = new Map(records.meetings.map((m) => [m.id, m]))
  const meetings = list.map((m) => map.get(m.id)!)
  for (const item of meetings.slice(start, following ? undefined : start + 1)) {
    editable(item)
    const target = day(addLocalDateDays(item.date, delta))
    item.title = followingTitle(item, target)
    item.date = target
    touch(item, state)
    if (item.nextMeetingDate && following)
      item.nextMeetingDate = day(addLocalDateDays(item.nextMeetingDate, delta))
  }
  meetings.forEach((item, index) => {
    const next = meetings[index + 1]
    if (next && next.date <= item.date)
      throw Error("De datum moet tussen het vorige en volgende overleg liggen.")
    if (
      item.status === "Concept" &&
      !item.endedAt &&
      next &&
      (index === start - 1 || index === start || (following && index > start))
    ) {
      item.nextMeetingDate = next.date
      touch(item, state)
    }
    if (!next && item.nextMeetingDate && item.nextMeetingDate <= item.date)
      throw Error("Pas eerst de geplande vervolgdatum aan.")
  })
  return changed(records)
}
export function planMeeting(state: State, id: UUID, date: string, count = 1) {
  const source = active(state, id)
  const list = chain(state, id)
  const child = list[list.findIndex((m) => m.id === id) + 1]
  if (
    !Number.isInteger(count) ||
    count < 1 ||
    count > 52 ||
    (count > 1 && (child || !source.cadence))
  )
    throw Error(
      "Kies één datum of verleng een reeks met maximaal 52 momenten per keer.",
    )
  if (day(date) <= source.date || (child && date >= child.date))
    throw Error("Kies een datum na dit overleg en vóór het eventuele vervolg.")
  const records = cloneDomainCollections(state.records)
  if (child) {
    editable(child)
    const next = records.meetings.find((m) => m.id === child.id)!
    delete next.sourceMeetingId
  }
  // An extra session must not consume the next session's agenda or reminders.
  const anchor =
    list
      .slice(0, list.findIndex((row) => row.id === id) + 1)
      .reverse()
      .find((row) => !row.extraSession) ?? source
  const numbers = new Set(list.map((row) => row.number?.toUpperCase()))
  function extraNumber() {
    if (!anchor.number) return undefined
    for (let i = 0; i < 26; i++) {
      const candidate = anchor.number + String.fromCharCode(65 + i)
      if (!numbers.has(candidate.toUpperCase())) return candidate
    }
    return undefined
  }
  let current = normalizeDomainState(records)
  const monthDay = Number(
    (date === followingDate(source) ? source.date : date).slice(-2),
  )
  let previous = source
  for (let i = 0; i < count; i++) {
    const number = child
      ? extraNumber()
      : followingNumber(previous.number, previous.date, date)
    const chair = assignableMeetingActor(current, previous.chairActorId)
    const reporter = assignableMeetingActor(current, previous.reporterActorId)
    const result = service.createMeeting(
      current,
      {
        sourceMeetingId: previous.id,
        title: followingTitle(previous, date),
        date: day(date),
        type: previous.type,
        scopeType: previous.scopeType,
        ...(previous.scopeId ? { scopeId: previous.scopeId } : {}),
        ...(number ? { number } : {}),
        ...(previous.cadence ? { cadence: previous.cadence } : {}),
        ...(chair ? { chairActorId: chair } : {}),
        ...(reporter ? { reporterActorId: reporter } : {}),
        status: "Concept",
        participants: (
          current.indices.meetingParticipantsByMeeting.get(previous.id) ?? []
        )
          .filter(
            (p) => p.audit.active && assignableMeetingActor(current, p.actorId),
          )
          .map((p) => ({
            actorId: p.actorId,
            attended: false,
            ...(p.role ? { role: p.role } : {}),
          })),
      },
      { extraSession: !!child },
    )
    current = result.state
    previous = result.record
    date = followingDate(previous, monthDay)
  }
  const saved = cloneDomainCollections(current.records)
  if (child) {
    const next = saved.meetings.find((m) => m.id === child.id)!
    next.sourceMeetingId = previous.id
    touch(next, state)
  }
  const dates = new Map(
    saved.meetings
      .filter((m) => m.audit.active && m.sourceMeetingId)
      .map((m) => [m.sourceMeetingId, m.date]),
  )
  for (const row of saved.meetings)
    if (
      (row.id === source.id || !state.indices.meetingById.has(row.id)) &&
      row.status === "Concept" &&
      !row.endedAt &&
      dates.has(row.id)
    ) {
      row.nextMeetingDate = dates.get(row.id)!
      touch(row, state)
    }
  return changed(saved)
}
export function hasMeetingHistory(state: State, m: Meeting) {
  return !!(
    m.status !== "Concept" ||
    m.completionHistoryIds?.length ||
    m.reviews?.length ||
    m.endedAt ||
    m.agendaVersions?.length ||
    m.outcomes?.length ||
    m.edits?.length ||
    m.includedEntries?.length ||
    m.nextAgenda?.length ||
    state.indices.reportsByMeeting.get(m.id)?.length ||
    state.indices.updatesByMeeting.get(m.id)?.length ||
    state.indices.actionsByMeeting.get(m.id)?.length ||
    state.records.evidence.some(
      (e) => e.objectId === m.id || e.description === m.id,
    ) ||
    state.records.actions.some(
      (a) => a.objectType === "Meeting" && a.objectId === m.id,
    ) ||
    state.records.updates.some(
      (u) => u.objectType === "Meeting" && u.objectId === m.id,
    )
  )
}
export function deleteMeeting(state: State, id: UUID) {
  const m = active(state, id)
  if (
    state.records.meetings.some(
      (row) => row.sourceMeetingId === id && !row.audit.active,
    )
  )
    throw Error("Herstel eerst het gearchiveerde vervolg.")
  if (hasMeetingHistory(state, m))
    throw Error(
      "Dit overleg bevat historiek. Archiveer het om de koppelingen te bewaren.",
    )
  const list = chain(state, id)
  const child = list[list.findIndex((x) => x.id === id) + 1]
  const records = cloneDomainCollections(state.records)
  if (child) {
    editable(child)
    const next = records.meetings.find((x) => x.id === child.id)!
    if (m.sourceMeetingId) next.sourceMeetingId = m.sourceMeetingId
    else delete next.sourceMeetingId
    touch(next, state)
  }
  const prev = records.meetings.find((x) => x.id === m.sourceMeetingId)
  if (prev?.status === "Concept" && !prev.endedAt) {
    if (child) prev.nextMeetingDate = child.date
    else delete prev.nextMeetingDate
    touch(prev, state)
  }
  records.meetings = records.meetings.filter((x) => x.id !== id)
  records.meetingParticipants = records.meetingParticipants.filter(
    (x) => x.meetingId !== id,
  )
  records.agendaItems = records.agendaItems.filter((x) => x.meetingId !== id)
  return changed(records)
}
export function archiveMeeting(state: State, id: UUID, archived: boolean) {
  const records = cloneDomainCollections(state.records)
  const m = records.meetings.find((x) => x.id === id)
  if (!m || m.audit.active === !archived)
    throw Error("Dit overleg is al gewijzigd.")
  if (
    archived &&
    records.meetings.some((x) => x.sourceMeetingId === id && x.audit.active)
  )
    throw Error("Archiveer eerst het laatste vervolgoverleg in de reeks.")
  if (!archived && m.sourceMeetingId) {
    active(state, m.sourceMeetingId)
    if (
      records.meetings.some(
        (x) => x.audit.active && x.sourceMeetingId === m.sourceMeetingId,
      )
    )
      throw Error("Er bestaat al een ander vervolg op dit overleg.")
  }
  m.audit = { ...m.audit, active: !archived }
  touch(m, state)
  return changed(records)
}

// Add an earlier meeting without renumbering existing sessions or copying attendance.
export function prependMeeting(state: State, id: UUID, date: string) {
  const first = active(state, id)
  editable(first)
  if (
    first.sourceMeetingId ||
    chain(state, id)[0]?.id !== id ||
    day(date) >= first.date
  )
    throw Error("Kies een datum vóór het eerste overleg.")
  const chair = assignableMeetingActor(state, first.chairActorId)
  const reporter = assignableMeetingActor(state, first.reporterActorId)
  const created = service.createMeeting(state, {
    title: followingTitle(first, date),
    type: first.type,
    status: "Concept",
    date: day(date),
    nextMeetingDate: first.date,
    scopeType: first.scopeType,
    ...(first.scopeId ? { scopeId: first.scopeId } : {}),
    ...(first.cadence ? { cadence: first.cadence } : {}),
    ...(chair ? { chairActorId: chair } : {}),
    ...(reporter ? { reporterActorId: reporter } : {}),
    participants: (state.indices.meetingParticipantsByMeeting.get(id) ?? [])
      .filter((p) => p.audit.active && assignableMeetingActor(state, p.actorId))
      .map((p) => ({
        actorId: p.actorId,
        attended: false,
        ...(p.role ? { role: p.role } : {}),
      })),
  })
  const records = cloneDomainCollections(created.state.records)
  const next = records.meetings.find((row) => row.id === id)!
  next.sourceMeetingId = created.record.id
  touch(next, state)
  return changed(records)
}

export function sortTopics(
  state: State,
  id: UUID,
  ids: UUID[],
  recent: boolean,
) {
  const m = active(state, id)
  if (m.status !== "Concept") throw Error("Dit overleg is definitief.")
  const chosen = new Set(ids)
  const records = cloneDomainCollections(state.records)
  const rows = records.agendaItems
    .filter(
      (row) =>
        row.meetingId === id &&
        row.audit.active &&
        chosen.has(row.id) &&
        row.objectType === "Topic",
    )
    .sort((a, b) => a.order - b.order)
  const date = (row: (typeof rows)[number]) => {
    const topic = row.objectId && state.indices.topicById.get(row.objectId)
    return topic?.journalDate ?? topic?.audit.createdAt.slice(0, 10) ?? ""
  }
  const slots = rows.map((row) => row.order)
  rows.sort((a, b) => date(a).localeCompare(date(b)) * (recent ? -1 : 1))
  rows.forEach((row, i) => {
    row.order = slots[i]!
  })
  return changed(records)
}
