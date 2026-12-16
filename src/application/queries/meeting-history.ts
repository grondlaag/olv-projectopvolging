import type { MeetingDetailModel } from "./meeting-query"
import type { NormalizedDomainState } from "../services/domain-state"

// A reconstruction deliberately excludes the current project journal and open-action list.
// Both may contain work that did not exist on the meeting date.
export function reconstructMinutes(
  state: NormalizedDomainState,
  model: MeetingDetailModel,
) {
  const lines: { text: string; level: 0 | 1 | 2 }[] = []
  const omitted = new Set(model.meeting.omittedEntries)
  const updates = [...model.updates, ...model.decisions]
    .filter((u) => u.audit.active && !omitted.has(u.id))
    .sort((a, b) => a.audit.createdAt.localeCompare(b.audit.createdAt))
  const agenda = model.agenda.filter((item) => item.objectType !== "Action")
  const actions = model.actions.filter(
    (a) => a.audit.active && !omitted.has(a.id),
  )
  const planned = model.agenda.filter(
    (item) =>
      item.objectType === "Action" &&
      item.objectId &&
      !omitted.has(item.objectId) &&
      !actions.some((a) => a.id === item.objectId),
  )
  if (!updates.length && !model.agenda.length && !actions.length) return lines
  lines.push({
    text: "Reconstructie uit gekoppelde gegevens. De oorspronkelijke tekst en toenmalige taakverdeling zijn niet verifieerbaar.",
    level: 0,
  })
  if (!updates.length && !actions.length && !agenda.some((i) => i.notes))
    lines.push({
      text: "Alleen de agenda is beschikbaar. Er zijn geen notulen bij dit overleg geregistreerd.",
      level: 0,
    })
  if (model.participants.length) {
    lines.push({ text: "Geregistreerde deelnemers", level: 1 })
    lines.push({
      text: model.participants
        .map(
          (p) =>
            (p.actor?.displayName ?? "Onbekend") +
            (p.participant.attended ? " (aanwezig)" : ""),
        )
        .join(", "),
      level: 0,
    })
  }
  const included = new Set<string>()
  function writeUpdate(u: (typeof updates)[number]) {
    included.add(u.id)
    lines.push({ text: u.type + " · " + u.text, level: 0 })
  }
  const byObject = new Map<string, typeof updates>()
  for (const u of updates) {
    const list = byObject.get(u.objectId) ?? []
    list.push(u)
    byObject.set(u.objectId, list)
  }
  for (const item of agenda) {
    lines.push({ text: item.order + ". " + item.title, level: 2 })
    if (item.reason)
      lines.push({ text: "Aanleiding · " + item.reason, level: 0 })
    if (item.notes) lines.push({ text: item.notes, level: 0 })
    if (item.objectId)
      for (const u of byObject.get(item.objectId) ?? [])
        if (!included.has(u.id)) writeUpdate(u)
  }
  if (included.size < updates.length) {
    lines.push({ text: "Overige bijdragen uit dit overleg", level: 1 })
    for (const u of updates) if (!included.has(u.id)) writeUpdate(u)
  }
  if (planned.length) {
    lines.push({ text: "Geagendeerde acties", level: 1 })
    for (const action of planned) lines.push({ text: action.title, level: 0 })
  }
  if (actions.length) {
    lines.push({
      text: "Acties uit dit overleg · huidige verantwoordelijke",
      level: 1,
    })
    let previous = ""
    for (const a of actions.sort((a, b) =>
      a.ownerActorId.localeCompare(b.ownerActorId),
    )) {
      if (previous !== a.ownerActorId)
        lines.push({
          text:
            state.indices.actorById.get(a.ownerActorId)?.displayName ??
            "Onbekend",
          level: 2,
        })
      previous = a.ownerActorId
      lines.push({ text: a.code + " · " + a.title, level: 0 })
    }
  }
  return lines
}
