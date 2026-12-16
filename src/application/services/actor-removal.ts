import type { UUID, Actor, AuditedEntity } from "../../domain"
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
    (to || mode === "merge") &&
    (to === id || !destination?.active || !destination.audit.active)
  )
    throw Error("Kies een andere actieve actor.")
  const summary = new Map<string, number>()
  const meetings: string[] = []
  let count = 0
  function move(label: string) {
    if (!to)
      throw Error("Kies eerst een opvolger voor de gekoppelde taken en rollen.")
    summary.set(label, (summary.get(label) ?? 0) + 1)
    count++
    return to
  }
  if (mode === "merge" && destination) combineActors(actor, destination)
  for (const config of r.config)
    if (config.currentActorId === id) delete config.currentActorId
  for (const p of r.projects)
    if (p.coordinatorActorId === id) p.coordinatorActorId = move("Projecten")
  for (const [label, rows] of [
    ["Acties", r.actions],
    ["Topics", r.topics],
    ["Projectfasen", r.projectPhases],
    ["Mijlpalen", r.milestones],
  ] as const)
    for (const row of rows)
      if (row.ownerActorId === id) row.ownerActorId = move(label)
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
    if (meeting.status === "Definitief" || meeting.endedAt) {
      meetings.push(meeting.title + " · historiek behouden")
      continue
    }
    const notes: string[] = []
    if (meeting.chairActorId === id) {
      meeting.chairActorId = move("Voorzitter")
      notes.push("voorzitterschap overdragen")
    }
    if (meeting.reporterActorId === id) {
      meeting.reporterActorId = move("Verslaggever")
      notes.push("verslaggeving overdragen")
    }
    if (entry?.attended)
      notes.push("aanwezigheid van de oorspronkelijke deelnemer behouden")
    else if (entry) {
      const other = existing.get(meeting.id)
      const newId = move("Deelnames")
      if (other) {
        combineFields(entry, other, "deelnemers van " + meeting.title)
        const roles = [...new Set([other.role, entry.role].filter(Boolean))]
        if (roles.length) other.role = roles.join(" / ")
        redundant.add(entry.id)
        notes.push(
          "opvolger staat al op de lijst, één deelname behouden" +
            (roles.length ? " · " + other.role : ""),
        )
      } else {
        entry.actorId = newId
        notes.push("uitnodiging overdragen")
      }
    }
    meetings.push(meeting.title + " · " + notes.join(", "))
  }
  r.meetingParticipants = r.meetingParticipants.filter(
    (p) => !redundant.has(p.id),
  )
  if (r.resources.some((x) => x.actorId === id && x.audit.active))
    throw Error(
      "Wijzig eerst de actieve personeelskoppeling in Planning om dubbele capaciteit te vermijden.",
    )
  r.actors = r.actors.filter((a) => a.id !== id)
  // Scan only the isolated proposal, including preserved extension fields.
  const remaining = Object.entries(r).flatMap(([key, rows]) =>
    JSON.stringify(rows).includes(id) ? [key] : [],
  )
  const archive = mode === "transfer" || remaining.length > 0
  if (archive) {
    actor.active = false
    actor.audit.active = false
    r.actors.push(actor)
  }
  const issues = validateDomainIntegrity(r)
  if (issues.length) throw Error(issues[0]!.message)
  return {
    state: normalizeDomainState(r),
    count,
    archive,
    summary,
    meetings,
    remaining,
  }
}
