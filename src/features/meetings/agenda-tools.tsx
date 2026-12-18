import { Link } from "react-router-dom"
import type { MeetingDetailModel } from "../../application/queries"
import { ActionField } from "../actions/action-field"
export function MeetingChecks({
  model,
  participantsLink,
  review,
  showAttendance,
  onSaved,
}: {
  model: MeetingDetailModel
  participantsLink: string
  review: boolean
  showAttendance: () => void
  onSaved: (message: string) => void
}) {
  const noParticipants = !model.participants.length
  const noAttendance =
    review &&
    !noParticipants &&
    !model.participants.some((p) => p.participant.attended)
  const unassigned = model.followUpGroups
    .filter(
      (g) =>
        !g.owner?.active ||
        !g.owner.audit.active ||
        !g.owner.displayName.trim() ||
        g.owner.displayName.trim().toLocaleLowerCase("nl") ===
          "nog toe te wijzen",
    )
    .flatMap((g) => g.actions)
  const issues = [
    noParticipants && "Geen deelnemers",
    noAttendance && "Geen aanwezigen aangeduid",
    !!unassigned.length &&
      (unassigned.length === 1 ? "1 actie" : unassigned.length + " acties") +
        " zonder eigenaar",
  ].filter(Boolean)
  if (!issues.length) return null
  return (
    <details className="meeting-checks">
      <summary>Controle · {issues.join(" · ")}</summary>
      {noParticipants && (
        <Link to={participantsLink}>Deelnemers toevoegen</Link>
      )}
      {noAttendance && (
        <button type="button" onClick={showAttendance}>
          Aanwezigheid invullen
        </button>
      )}
      {unassigned.map(({ action }) => (
        <div key={action.id}>
          <span>
            {action.code} · {action.title}
          </span>
          <ActionField action={action} field="ownerActorId" onSaved={onSaved} />
        </div>
      ))}
    </details>
  )
}
