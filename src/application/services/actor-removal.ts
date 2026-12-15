import type { UUID } from "../../domain"
import {
  normalizeDomainState,
  type NormalizedDomainState,
} from "./domain-state"
import { cloneDomainCollections } from "./semantic-comparison"
import { validateDomainIntegrity } from "./domain-integrity"

export function removeActor(state: NormalizedDomainState, id: UUID, to?: UUID) {
  const r = cloneDomainCollections(state.records)
  const actor = r.actors.find((a) => a.id === id)
  if (!actor) throw Error("Actor ontbreekt.")
  if (
    to &&
    (to === id ||
      !r.actors.some((a) => a.id === to && a.active && a.audit.active))
  )
    throw Error("Kies een andere actieve actor.")
  let count = 0
  function transfer<T extends object, K extends keyof T>(rows: T[], key: K) {
    for (const row of rows)
      if (row[key] === id) {
        if (!to)
          throw Error(
            "Kies eerst een opvolger voor de gekoppelde taken en rollen.",
          )
        row[key] = to as T[K]
        count++
      }
  }
  for (const config of r.config)
    if (config.currentActorId === id) delete config.currentActorId
  transfer(r.projects, "coordinatorActorId")
  transfer(r.actions, "ownerActorId")
  transfer(r.topics, "ownerActorId")
  transfer(r.projectPhases, "ownerActorId")
  transfer(r.milestones, "ownerActorId")
  const drafts = r.meetings.filter((m) => m.status === "Concept")
  transfer(drafts, "chairActorId")
  transfer(drafts, "reporterActorId")
  transfer(
    r.meetingParticipants.filter((p) =>
      drafts.some((m) => m.id === p.meetingId),
    ),
    "actorId",
  )
  if (r.resources.some((x) => x.actorId === id && x.audit.active))
    throw Error(
      "Wijzig eerst de actieve personeelskoppeling in Planning om dubbele capaciteit te vermijden.",
    )
  r.actors = r.actors.filter((a) => a.id !== id)
  const archive = JSON.stringify(r).includes(id)
  if (archive) {
    actor.active = false
    actor.audit.active = false
    r.actors.push(actor)
  }
  const issues = validateDomainIntegrity(r)
  if (issues.length) throw Error(issues[0]!.message)
  return { state: normalizeDomainState(r), count, archive }
}
