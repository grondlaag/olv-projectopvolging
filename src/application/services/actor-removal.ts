import { actorTypeLabel } from "./actor-types"
import { createHistoryEntry } from "./action-management-service"
import { actorWork, historicalMeeting } from "./actor-responsibilities"
import type { UUID, Actor, AuditedEntity, DateTime } from "../../domain"
import {
  normalizeDomainState,
  type NormalizedDomainState as State,
} from "./domain-state"
import { cloneDomainCollections } from "./semantic-comparison"
import { validateDomainIntegrity } from "./domain-integrity"

export type ActorOperation = "transfer" | "merge" | "remove"

export function actorTeams(input: string[]) {
  const values = new Map<string, string>()
  for (const raw of input) {
    const value = raw.trim()
    if (!value) continue
    if (value.length > 80 || value.includes(";"))
      throw Error(
        "Gebruik per team maximaal 80 tekens en scheid teams met een puntkomma.",
      )
    const key = value.toLocaleLowerCase("nl")
    if (!values.has(key)) values.set(key, value)
  }
  return [...values.values()]
}

// Keep the selected destination's identity. Never silently replace a
// conflicting custom field or silently attribute someone else's history.
function combineActors(source: Actor, destination: Actor) {
  for (const key of ["email", "organization", "role"] as const) {
    const value = source[key]
    if (value && !destination[key]) destination[key] = value
  }
  const teams = actorTeams([
    ...(destination.teams ?? []),
    ...(source.teams ?? []),
  ])
  if (teams.length) destination.teams = teams
  combineFields(source, destination, "actoren")
}
function combineFields(
  source: AuditedEntity,
  destination: AuditedEntity,
  context: string,
) {
  for (const [key, value] of Object.entries(source.customFields ?? {})) {
    const fields = (destination.customFields ??= {})
    if (
      fields[key] != null &&
      JSON.stringify(fields[key]) !== JSON.stringify(value)
    )
      throw Error(
        "Een eigen veld heeft twee verschillende waarden bij " +
          context +
          ". Kies eerst de juiste waarde op beide fiches.",
      )
    fields[key] = value
  }
}

export function removeActor(
  state: State,
  id: UUID,
  to?: UUID,
  mode: ActorOperation = "remove",
) {
  const r = cloneDomainCollections(state.records)
  const actor = r.actors.find((a) => a.id === id)
  if (!actor) throw Error("Actor ontbreekt.")
  const destination = r.actors.find((a) => a.id === to)
  if (
    (to || mode !== "remove") &&
    (to === id || !destination?.active || !destination.audit.active)
  )
    throw Error("Kies een andere actieve actor.")
  const summary = new Map<string, number>()
  const moving = new Map<string, string[]>()
  const retained = new Map<string, string[]>()
  const profile: string[] = []
  const editor = r.config[0]?.currentActorId
  const editorRecord = editor ? state.indices.actorById.get(editor) : undefined
  const now = new Date()
  function stamp(row: AuditedEntity) {
    row.audit = {
      ...row.audit,
      updatedAt: now.toISOString() as DateTime,
      ...(editorRecord?.active && editorRecord.audit.active
        ? { updatedByActorId: editorRecord.id }
        : {}),
    }
  }
  function note(map: Map<string, string[]>, label: string, detail: string) {
    const rows = map.get(label) ?? []
    rows.push(detail)
    map.set(label, rows)
  }
  let count = 0
  function move(label: string, detail: string) {
    if (!to)
      throw Error("Kies eerst een opvolger voor de gekoppelde taken en rollen.")
    if (!editorRecord?.active || !editorRecord.audit.active)
      throw Error(
        "Kies je naam bovenaan voordat je werk overdraagt. Zo blijft de wijzigingshistoriek volledig.",
      )
    summary.set(label, (summary.get(label) ?? 0) + 1)
    note(moving, label, detail)
    count++
    return to
  }
  if (mode === "merge" && destination) {
    for (const [key, label] of [
      ["email", "E-mail"],
      ["organization", "Organisatie"],
      ["role", "Rol"],
      ["type", "Type"],
    ] as const) {
      const value = key === "type" ? actorTypeLabel(r, actor.type) : actor[key]
      const kept =
        key === "type" ? actorTypeLabel(r, destination.type) : destination[key]
      if (value && value !== kept)
        profile.push(
          kept
            ? label + " · " + kept + " behouden, " + value + " niet overgenomen"
            : label + " · " + value + " toegevoegd",
        )
    }
    const before = new Set(
      (destination.teams ?? []).map((t) => t.toLocaleLowerCase("nl")),
    )
    const fields = Object.keys(actor.customFields ?? {}).filter(
      (k) => !Object.hasOwn(destination.customFields ?? {}, k),
    )
    combineActors(actor, destination)
    stamp(destination)
    for (const team of destination.teams ?? [])
      if (!before.has(team.toLocaleLowerCase("nl")))
        profile.push("Team · " + team + " toegevoegd")
    if (fields.length) profile.push("Eigen velden aangevuld · " + fields.length)
  }
  for (const config of r.config)
    if (config.currentActorId === id) delete config.currentActorId
  for (const { label, detail, historical, row } of actorWork(r, id)) {
    if (historical) note(retained, label, detail)
    else if (row.coordinatorActorId === id) {
      row.coordinatorActorId = move(label, detail)
      stamp(row)
    } else {
      row.ownerActorId = move(label, detail)
      stamp(row)
      if ("objectType" in row && editor && destination) {
        // Use snapshots so a correction of a duplicate does not make the
        // duplicate a new permanent dependency of the history itself.
        const change = createHistoryEntry(
          row.id,
          "ownerActorId",
          actor.displayName,
          destination.displayName,
          now,
          editor,
        )
        change.reason =
          mode === "merge" ? "Dubbele actor samengevoegd" : "Werk overgedragen"
        r.actionHistory.push(change)
        row.audit.updatedAt = change.changedAt
        row.audit.updatedByActorId = editor
      }
    }
  }
  const participants = new Map(
    r.meetingParticipants
      .filter((p) => p.actorId === id)
      .map((p) => [p.meetingId, p]),
  )
  const existing = new Map(
    r.meetingParticipants
      .filter((p) => p.actorId === to)
      .map((p) => [p.meetingId, p]),
  )
  const redundant = new Set<UUID>()
  for (const meeting of r.meetings) {
    const entry = participants.get(meeting.id)
    if (!entry && meeting.chairActorId !== id && meeting.reporterActorId !== id)
      continue
    const title =
      meeting.date +
      " · " +
      meeting.title +
      (meeting.audit.active ? "" : " · Archief")
    if (historicalMeeting(meeting)) {
      if (meeting.chairActorId === id) note(retained, "Voorzitter", title)
      if (meeting.reporterActorId === id) note(retained, "Verslaggever", title)
      if (entry)
        note(retained, entry.attended ? "Aanwezigheden" : "Deelnames", title)
      continue
    }
    if (meeting.chairActorId === id) {
      meeting.chairActorId = move("Voorzitter", title)
      stamp(meeting)
    }
    if (meeting.reporterActorId === id) {
      meeting.reporterActorId = move("Verslaggever", title)
      stamp(meeting)
    }
    if (entry?.attended) note(retained, "Aanwezigheden", title)
    else if (entry) {
      const other = existing.get(meeting.id)
      if (other) {
        combineFields(entry, other, "deelnemers van " + meeting.title)
        const roles = [...new Set([other.role, entry.role].filter(Boolean))]
        if (roles.length) other.role = roles.join(" / ")
        stamp(other)
        redundant.add(entry.id)
        move(
          "Deelnames",
          title +
            " · één uitnodiging behouden" +
            (roles.length ? " · " + other.role : ""),
        )
      } else {
        entry.actorId = move(
          "Deelnames",
          title + (entry.role ? " · " + entry.role : ""),
        )
        stamp(entry)
      }
    }
  }
  r.meetingParticipants = r.meetingParticipants.filter(
    (p) => !redundant.has(p.id),
  )
  const capacity = r.resources.filter((x) => x.actorId === id && x.audit.active)
  if (capacity.length)
    throw Error(
      "Wijzig eerst de personeelskoppeling in Planning voor " +
        capacity.map((x) => x.name).join(", ") +
        ". Zo vermijd je dubbele capaciteit.",
    )
  r.actors = r.actors.filter((a) => a.id !== id)
  // Scan only the isolated proposal, including preserved extension fields.
  const remaining = new Map<string, number>()
  for (const [key, rows] of Object.entries(r)) {
    const count = rows.filter((row: unknown) =>
      JSON.stringify(row).includes(id),
    ).length
    if (count) remaining.set(key, count)
  }
  const archive = mode === "transfer" || remaining.size > 0
  if (archive) {
    actor.active = false
    actor.audit.active = false
    stamp(actor)
    r.actors.push(actor)
  }
  const issues = validateDomainIntegrity(r)
  if (issues.length) throw Error(issues[0]!.message)
  return {
    state: normalizeDomainState(r),
    count,
    archive,
    summary,
    moving,
    retained,
    profile,
    remaining,
  }
}
