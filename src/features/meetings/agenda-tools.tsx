import { useState } from "react"
import { Link } from "react-router-dom"
import type {
  AgendaSuggestion,
  MeetingDetailModel,
} from "../../application/queries"
import { ActionField } from "../actions/action-field"
import { Button } from "../../design-system/components"

const pageSize = 5
export function AgendaSuggestions({
  items,
  add,
}: {
  items: readonly AgendaSuggestion[]
  add: (item: AgendaSuggestion) => void
}) {
  const [searching, setSearching] = useState(false)
  const [query, setQuery] = useState("")
  const [page, setPage] = useState(0)
  const search = query.trim().toLocaleLowerCase("nl")
  const results = !search
    ? items
    : items.filter((item) =>
        [item.title, item.context, item.reason]
          .join(" ")
          .toLocaleLowerCase("nl")
          .includes(search),
      )
  const current = Math.max(
    0,
    Math.min(page, Math.ceil(results.length / pageSize) - 1),
  )
  const start = current * pageSize
  if (!items.length) return null
  return (
    <aside className="meeting-suggestions" aria-label="Agendasuggesties">
      <header>
        <h2>Suggesties</h2>
        <button
          type="button"
          aria-expanded={searching}
          onClick={() => {
            setSearching(!searching)
            setQuery("")
            setPage(0)
          }}
        >
          {searching ? "Sluiten" : "Zoeken (" + items.length + ")"}
        </button>
      </header>
      {searching && (
        <input
          type="search"
          autoFocus
          aria-label="Zoek in suggesties"
          placeholder="Project, topic of reden…"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setPage(0)
          }}
        />
      )}
      <ul>
        {results.slice(start, start + pageSize).map((item) => (
          <li
            key={item.objectType + ":" + item.objectId}
            className={item.tone === "attention" ? "is-attention" : ""}
          >
            <div>
              {item.context && (
                <small title={item.context}>{item.context}</small>
              )}
              <strong title={item.title}>{item.title}</strong>
              <small>{item.reason}</small>
            </div>
            <Button
              variant="tertiary"
              aria-label={"Toevoegen · " + item.title}
              title={"Toevoegen aan agenda · " + item.title}
              onClick={() => add(item)}
            >
              ＋
            </Button>
          </li>
        ))}
      </ul>
      {searching && (
        <footer>
          {results.length > pageSize && (
            <button
              type="button"
              disabled={!current}
              aria-label="Vorige suggesties"
              onClick={() => setPage(current - 1)}
            >
              ←
            </button>
          )}
          <span role="status">
            {results.length
              ? start +
                1 +
                "–" +
                Math.min(results.length, start + pageSize) +
                " van " +
                results.length
              : "Geen suggesties gevonden"}
          </span>
          {results.length > pageSize && (
            <button
              type="button"
              aria-label="Volgende suggesties"
              disabled={start + pageSize >= results.length}
              onClick={() => setPage(current + 1)}
            >
              →
            </button>
          )}
        </footer>
      )}
    </aside>
  )
}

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
