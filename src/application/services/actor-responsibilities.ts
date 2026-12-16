import type { Actor, AuditedEntity, Meeting, UUID } from "../../domain"
import type { NormalizedDomainState as State } from "./domain-state"

// A missed milestone still needs follow-up in Planning.
function finished(status: string) {
  return ["Afgesloten", "Geannuleerd", "Afgerond", "Behaald"].includes(status)
}

export function historicalWork(row: AuditedEntity & { status: string }) {
  return !row.audit.active || finished(row.status)
}

export function historicalMeeting(row: Meeting) {
  // An archived draft can be restored. Its outstanding invitations still
  // require active people, just like those in a visible draft.
  return row.status === "Definitief" || !!row.endedAt
}

// A correction to closed work may retain its original owner. Neither new
// assignments nor reopening an item can introduce an inactive owner.
export function validAssignment(
  actor: Actor | undefined,
  previous: UUID | undefined,
  status: string,
) {
  return (
    !!actor &&
    ((actor.active && actor.audit.active) ||
      (actor.id === previous && finished(status)))
  )
}

export function actorWork(records: State["records"], id: UUID) {
  const links: {
    label: string
    detail: string
    historical: boolean
    row: AuditedEntity & { ownerActorId?: UUID; coordinatorActorId?: UUID }
  }[] = []
  const projects = new Map(records.projects.map((p) => [p.id, p.code]))
  for (const [label, rows] of [
    ["Projecten", records.projects],
    ["Acties", records.actions],
    ["Topics", records.topics],
    ["Projectfasen", records.projectPhases],
    ["Mijlpalen", records.milestones],
  ] as const) {
    for (const row of rows) {
      if (
        ("chapterId" in row ? row.coordinatorActorId : row.ownerActorId) !== id
      )
        continue
      const projectId = "projectId" in row ? row.projectId : undefined
      const detail = [
        projectId && projects.get(projectId),
        "code" in row && row.code,
        "title" in row ? row.title : row.name,
        row.audit.active ? row.status : "Archief",
      ]
        .filter(Boolean)
        .join(" · ")
      links.push({ label, detail, historical: historicalWork(row), row })
    }
  }
  return links
}

export function hasResponsibilities(state: State, id: UUID) {
  const r = state.records
  return (
    actorWork(r, id).some((link) => !link.historical) ||
    r.resources.some((x) => x.audit.active && x.actorId === id) ||
    r.meetings.some(
      (m) =>
        !historicalMeeting(m) &&
        (m.chairActorId === id || m.reporterActorId === id),
    ) ||
    r.meetingParticipants.some((p) => {
      if (p.actorId !== id || p.attended) return false
      const meeting = state.indices.meetingById.get(p.meetingId)
      return meeting && !historicalMeeting(meeting)
    })
  )
}
