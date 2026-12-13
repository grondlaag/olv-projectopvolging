import { useState, useMemo } from "react"
import { Link } from "react-router-dom"
import { useAppStore } from "../../app/state/app-store"
import { buildMeetingJournal } from "../../application/queries/meeting-journal-query"
import { meetingScopeLabel } from "../../application/queries/meeting-query"
import { formatLocalDate } from "../../utils"
import type { Meeting } from "../../domain"

export function MeetingPreview({ meeting }: { meeting: Meeting }) {
  const state = useAppStore((s) => s.session!.state)
  const [open, setOpen] = useState(false)
  const agenda = (
    state.indices.agendaItemsByMeeting.get(meeting.id) ?? []
  ).filter((i) => i.audit.active)
  const groups = useMemo(
    () =>
      open ? buildMeetingJournal(state, meeting.id).actionOwnerGroups : [],
    [open, meeting.id, state],
  )
  const path = "/meetings/" + meeting.id
  return (
    <li className="meeting-preview">
      <Link to={path}>
        <strong>{meeting.title}</strong>
        <span>
          {formatLocalDate(meeting.date)} · {meetingScopeLabel(state, meeting)}
        </span>
      </Link>
      <button
        type="button"
        aria-expanded={open}
        aria-label={"Voorbereiden · " + meeting.title}
        onClick={() => setOpen(!open)}
      >
        {agenda.length} {agenda.length === 1 ? "punt" : "punten"} · Voorbereiden{" "}
        {open ? "−" : "+"}
      </button>
      {open && (
        <section aria-label={"Voorbereiding " + meeting.title}>
          <h3>Agenda</h3>
          {agenda.length ? (
            <ol>
              {agenda
                .sort((a, b) => a.order - b.order)
                .map((item) => (
                  <li key={item.id}>
                    {item.title}
                    {item.reason && <small>{item.reason}</small>}
                  </li>
                ))}
            </ol>
          ) : (
            <p>Nog geen agendapunten.</p>
          )}
          <h3>Open acties</h3>
          {!groups.length && <p>Geen gekoppelde open acties.</p>}
          {groups.map((g) => (
            <div key={g.ownerActorId}>
              <strong>{g.owner?.displayName ?? "Onbekend"}</strong>
              {g.actions.map(({ action }) => (
                <Link key={action.id} to={"/actions?actie=" + action.id}>
                  {action.title} · {formatLocalDate(action.deadline)}
                </Link>
              ))}
            </div>
          ))}
          <Link to={path}>Agenda bewerken →</Link>
        </section>
      )}
    </li>
  )
}
