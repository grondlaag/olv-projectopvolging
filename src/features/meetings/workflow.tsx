import { AddPoint, ConnectPoint } from "./point-controls"
import { Link } from "react-router-dom"
import { FollowUpFields } from "../actions/follow-up-fields"
import { useState, type FormEvent } from "react"
import { useAppStore } from "../../app/state/app-store"
import type { MeetingDetailModel } from "../../application/queries"
import { formatLocalDate } from "../../utils"
import {
  isActionOpen,
  buildActionListItems,
  groupActionListItemsByOwner,
} from "../../application/queries/action-query"
import {
  buildMeetingJournal,
  isNewMeetingEntry,
} from "../../application/queries/meeting-journal-query"
import {
  followingDate,
  followingNumber,
  nextDay,
} from "../../application/queries/meeting-series"
import { MeetingManagementService } from "../../application/services/meeting-management-service"
import {
  archiveAgenda,
  closeMeeting,
  editMinutes,
  insertSubject,
  pendingPoints,
  progressNote,
  requestOutcome,
  reviseMeeting,
  sourceText,
} from "../../application/services/meeting-workflow"
import { buildMeetingDocument } from "../../infrastructure/files/meeting-document-service"
import type { Action, UUID, LocalDate, ReportItem } from "../../domain"
import {
  UnsavedFormDialog,
  useUnsavedFormGuard,
} from "../../design-system/patterns/use-unsaved-form-guard"

const service = new MeetingManagementService()
function useWorkflow() {
  const state = useAppStore((s) => s.session!.state)
  const [error, setError] = useState("")
  function run(fn: (s: typeof state) => typeof state) {
    try {
      const store = useAppStore.getState()
      store.replaceDomainState(fn(store.session!.state))
      setError("")
      return true
    } catch (e) {
      setError(e instanceof Error ? e.message : "Opslaan mislukt.")
      return false
    }
  }
  return { state, run, warning: error && <p role="alert">{error}</p> }
}
function fields(e: FormEvent<HTMLFormElement>) {
  e.preventDefault()
  const data = new FormData(e.currentTarget)
  return (name: string) => String(data.get(name) ?? "")
}
function Owners({ owner }: { owner?: UUID }) {
  const actors = useAppStore((s) => s.session!.state.records.actors)
  return (
    <select name="owner" aria-label="Actiehouder" defaultValue={owner ?? ""}>
      <option value="">Verantwoordelijke</option>
      {actors
        .filter((x) => x.audit.active || x.id === owner)
        .map((x) => (
          <option key={x.id} value={x.id}>
            {x.displayName}
          </option>
        ))}
    </select>
  )
}
const toggle = (ids: readonly UUID[] | undefined, id: UUID, on: boolean) => [
  ...(ids ?? []).filter((x) => x !== id),
  ...(on ? [id] : []),
]
export function QuickSubject({
  model,
  prepare = false,
}: {
  model: MeetingDetailModel
  prepare?: boolean
}) {
  const { state, run, warning } = useWorkflow()
  const { meeting: m, agenda } = model
  const [query, search] = useState("")
  const [open, show] = useState(false)
  const matches = (x: string) => x.toLowerCase().includes(query.toLowerCase())
  const projects = open
    ? state.records.projects.filter(
        (x) =>
          x.audit.active &&
          service.isAgendaObjectRelevant(state, m.id, "Project", x.id),
      )
    : []
  const versions = m.agendaVersions ?? []
  const total = agenda.reduce((sum, a) => sum + (a.minutes ?? 0), 0)
  return (
    <div className="workflow">
      {!prepare && <AddPoint meetingId={m.id} />}
      <details onToggle={(e) => show(e.currentTarget.open)}>
        <summary>＋ Snel invoegen</summary>
        {open && (
          <form
            onChange={(e) => (e.currentTarget.dataset.draft = "true")}
            onSubmit={(e) => {
              const get = fields(e)
              const form = e.currentTarget
              const label =
                form.querySelector<HTMLSelectElement>("select")
                  ?.selectedOptions[0]?.dataset.title
              if (
                run(
                  (s) =>
                    insertSubject(
                      s,
                      m.id,
                      get("title").trim() || label || "",
                      get("source"),
                      get("after") as UUID,
                    ).state,
                )
              ) {
                form.dataset.draft = "false"
                form.closest("details")!.open = false
                search("")
              }
            }}
          >
            <input
              type="search"
              aria-label="Zoek project of topic"
              placeholder="Zoek project of topic"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            <select name="source" required aria-label="Bestemming">
              {m.scopeType === "Portfolio" && !query && (
                <option value="new:">P-000 · Varia zonder project</option>
              )}
              {projects.map((p) => (
                <optgroup key={p.id} label={p.code + " · " + p.title}>
                  {matches(p.code + p.title) && (
                    <>
                      <option value={"new:" + p.id}>
                        Nieuw topic · {p.title}
                      </option>
                      <option data-title={p.title} value={"Project:" + p.id}>
                        {p.code} · {p.title}
                      </option>
                    </>
                  )}
                  {state.records.topics
                    .filter(
                      (t) =>
                        t.audit.active &&
                        t.projectId === p.id &&
                        matches(p.title + p.code + t.code + t.title),
                    )
                    .map((t) => (
                      <option
                        key={t.id}
                        value={"Topic:" + t.id}
                        data-title={t.title}
                      >
                        {t.code} · {t.title}
                      </option>
                    ))}
                </optgroup>
              ))}
              {state.records.topics
                .filter(
                  (t) =>
                    !t.projectId &&
                    t.audit.active &&
                    matches(t.title + t.code) &&
                    service.isAgendaObjectRelevant(state, m.id, "Topic", t.id),
                )
                .map((t) => (
                  <option
                    key={t.id}
                    value={"Topic:" + t.id}
                    data-title={t.title}
                  >
                    {t.code} · {t.title}
                  </option>
                ))}
            </select>
            <input
              name="title"
              placeholder="Onderwerp (vereist bij nieuw topic)"
              aria-label="Onderwerp"
            />
            <select aria-label="Invoegpositie" name="after">
              <option value="">Onderaan</option>
              {agenda.map((a) => (
                <option key={a.id} value={a.id}>
                  Na {a.order}. {a.title}
                </option>
              ))}
            </select>
            <button>Invoegen</button>
          </form>
        )}
      </details>
      {prepare && (
        <>
          {total > 0 && <small>{total} min gepland</small>}
          <button
            type="button"
            disabled={!agenda.length && !model.followUpGroups.length}
            onClick={() =>
              run((s) =>
                archiveAgenda(
                  s,
                  m.id,
                  buildMeetingDocument(model, "agenda").plainText,
                ),
              )
            }
          >
            Agenda vastleggen
          </button>
          {versions.length > 0 && (
            <details>
              <summary>Agendaversies ({versions.length})</summary>
              {versions.map((v, i) => (
                <details key={v.id}>
                  <summary>
                    v{i + 1} · {new Date(v.createdAt).toLocaleString("nl-BE")}
                  </summary>
                  <pre>{v.text}</pre>
                </details>
              ))}
            </details>
          )}
        </>
      )}
      {warning}
    </div>
  )
}

export function ActionSelection({
  model,
  onSaved,
  frozen,
  onEdit,
}: {
  onSaved: (text: string) => void
  onEdit: (item: MeetingDetailModel["agenda"][number]) => void
  model: MeetingDetailModel
  frozen: boolean
}) {
  const { state, run, warning } = useWorkflow()
  const [open, show] = useState(false)
  const [q, filter] = useState("")
  const { meeting: m, followUpGroups } = model
  const id = m.id
  const selected = new Set(
    followUpGroups.flatMap((g) => g.actions.map((x) => x.action.id)),
  )
  const groups = open
    ? groupActionListItemsByOwner(
        buildActionListItems(
          state,
          state.records.actions.filter(
            (a) =>
              isActionOpen(a) &&
              (selected.has(a.id) ||
                service.isAgendaObjectRelevant(state, id, "Action", a.id)),
          ),
        ),
      )
        .map((g) => ({
          ...g,
          actions: g.actions.filter(({ action: a, contextLabel }) =>
            [a.code, a.title, g.owner?.displayName, contextLabel]
              .join(" ")
              .toLowerCase()
              .includes(q.trim().toLowerCase()),
          ),
        }))
        .filter((g) => g.actions.length)
    : followUpGroups
  if (frozen && !selected.size) return null
  return (
    <section
      className="meeting-open-actions agenda-follow-up"
      aria-label="Acties opvolgen"
    >
      <header>
        <h2>Acties opvolgen ({selected.size})</h2>
        {!frozen && (
          <button
            type="button"
            aria-expanded={open}
            onClick={() => {
              show(!open)
              filter("")
            }}
          >
            {open ? "Klaar" : "Selectie aanpassen"}
          </button>
        )}
      </header>
      {open && (
        <>
          <small>Keuze geldt ook voor volgende overleggen in deze reeks.</small>
          <input
            type="search"
            aria-label="Zoek actie"
            placeholder="Zoek actie, project of verantwoordelijke"
            value={q}
            onChange={(e) => filter(e.target.value)}
          />
        </>
      )}
      {!frozen && !open && selected.size > 0 && (
        <Link
          className="open-meeting-list"
          to={"/actions?overleg=" + id + "&groep=eigenaar"}
        >
          Acties per eigenaar bewerken →
        </Link>
      )}
      {groups.map((g) => (
        <section key={g.ownerActorId}>
          <h3>{g.owner?.displayName ?? "Onbekende actor"}</h3>
          <ul>
            {g.actions.map(({ action: a, contextLabel }) => (
              <li key={a.id}>
                <label>
                  {open && (
                    <input
                      type="checkbox"
                      checked={selected.has(a.id)}
                      onChange={(e) =>
                        run((s) =>
                          reviseMeeting(s, id, {
                            followActions: toggle(
                              m.followActions,
                              a.id,
                              e.target.checked,
                            ),
                            ignoreActions: toggle(
                              m.ignoreActions,
                              a.id,
                              !e.target.checked,
                            ),
                          }),
                        )
                      }
                    />
                  )}
                  <span>
                    {a.code} · {a.title}
                    <small>{model.actionAgenda.get(a.id)?.reason}</small>
                    <small>
                      {contextLabel} · {a.status}
                      {a.deadline &&
                        " · Deadline " + formatLocalDate(a.deadline)}
                      {a.followUpDate && (
                        <span className="follow-caption">
                          {" "}
                          · Opvolgen {formatLocalDate(a.followUpDate)}
                        </span>
                      )}
                    </small>
                  </span>
                </label>
                {!open && !frozen && (
                  <FollowUpFields action={a} onSaved={onSaved} />
                )}
                {!open && !frozen && model.actionAgenda.has(a.id) && (
                  <ConnectPoint item={model.actionAgenda.get(a.id)!} />
                )}
                {!open && !frozen && model.actionAgenda.has(a.id) && (
                  <button
                    type="button"
                    onClick={() => onEdit(model.actionAgenda.get(a.id)!)}
                  >
                    Agendering bewerken
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
      {!groups.length && (
        <small>
          {open
            ? "Geen acties gevonden."
            : "Geen openstaande acties geselecteerd."}
        </small>
      )}
      {warning}
    </section>
  )
}

export function Outcome({
  agendaId,
  requestId,
}: {
  agendaId: UUID
  requestId: UUID
}) {
  const { run, warning } = useWorkflow()
  const [started, start] = useState(false)
  return (
    <details
      className="workflow"
      onToggle={(e) => {
        if (e.currentTarget.open) start(true)
      }}
    >
      <summary>Vraag afhandelen</summary>
      {started && (
        <form
          onChange={(e) => (e.currentTarget.dataset.draft = "true")}
          onSubmit={(e) => {
            const get = fields(e)
            run((s) =>
              requestOutcome(
                s,
                agendaId,
                requestId,
                get("kind") as "answer" | "decision",
                get("text"),
                get("action"),
                get("owner"),
                get("date"),
              ),
            )
          }}
        >
          <select aria-label="Uitkomst" name="kind">
            <option value="answer">Antwoord</option>
            <option value="decision">Beslissing</option>
          </select>
          <textarea required name="text" placeholder="Wat is afgesproken?" />
          <input name="action" placeholder="Eventuele vervolgactie" />
          <Owners />
          <input type="date" name="date" aria-label="Deadline vervolgactie" />
          <button>Vraag afronden</button>
          {warning}
        </form>
      )}
    </details>
  )
}

export function ActionFollow({ id, action }: { id: UUID; action: Action }) {
  const { state, run, warning } = useWorkflow()
  return (
    <details className="workflow">
      <summary>Voortgang</summary>
      {state.indices.updatesByObject
        .get("Action:" + action.id)
        ?.filter((x) => x.audit.active)
        .map((x) => (
          <p key={x.id}>
            {x.date} · {x.text}
          </p>
        ))}
      <form
        onChange={(e) => (e.currentTarget.dataset.draft = "true")}
        onSubmit={(e) => {
          const get = fields(e)
          if (run((s) => progressNote(s, id, action.id, get("text")))) {
            e.currentTarget.reset()
            e.currentTarget.dataset.draft = "false"
          }
        }}
      >
        <textarea name="text" required placeholder="Voortgang noteren" />
        <button>Voortgang opslaan</button>
        {warning}
      </form>
    </details>
  )
}

export function EditSource({ id, item }: { id: UUID; item: ReportItem }) {
  const { state, run, warning } = useWorkflow()
  const [editing, edit] = useState(false)
  const text = sourceText(state, item.entryId!)
  const action = state.indices.actionById.get(item.entryId!)
  if (!text) return null
  return editing ? (
    <form
      data-source-editor="true"
      className="workflow"
      onSubmit={(e) => {
        const get = fields(e)
        if (
          run((s) =>
            editMinutes(
              s,
              id,
              item,
              get("text"),
              get("owner") as UUID,
              get("date") as LocalDate,
            ),
          )
        )
          edit(false)
      }}
    >
      <EditGuard />
      <small>Wijzigt ook het projectjournaal.</small>
      <textarea
        name="text"
        aria-label="Brontekst"
        required
        defaultValue={text}
        rows={Math.min(18, Math.max(4, Math.ceil(text.length / 70)))}
      />
      {action && (
        <>
          <Owners owner={action.ownerActorId} />
          <input
            aria-label="Actiedeadline"
            name="date"
            type="date"
            defaultValue={action.deadline}
          />
        </>
      )}
      <button>Bron opslaan</button>
      <button type="button" onClick={() => edit(false)}>
        Annuleren
      </button>
      {warning}
    </form>
  ) : (
    <button className="source-edit" type="button" onClick={() => edit(true)}>
      Bron bewerken
    </button>
  )
}
function EditGuard() {
  const { blocker } = useUnsavedFormGuard(true)
  return <UnsavedFormDialog blocker={blocker} />
}

export function Review({ model }: { model: MeetingDetailModel }) {
  const { state, run, warning } = useWorkflow()
  const { meeting: m } = model
  const [picking, pick] = useState(false)
  const [date, setDate] = useState(() => followingDate(m))
  const number = date ? followingNumber(m.number, m.date, date) : ""
  const journal = buildMeetingJournal(state, m.id)
  const entries = new Map<UUID, string>()
  for (const b of journal.blocks)
    for (const e of [
      ...b.projectEntries,
      ...b.topics.flatMap((t) => t.entries),
    ])
      entries.set(
        e.id,
        (isNewMeetingEntry(e, m.id) ? "Nieuw" : "Historiek") +
          " · " +
          e.content,
      )
  for (const group of journal.actionOwnerGroups)
    for (const { action } of group.actions)
      entries.set(action.id, action.code + " · " + action.title)
  for (const u of state.indices.updatesByMeeting.get(m.id) ?? [])
    if (u.audit.active && !entries.has(u.id)) entries.set(u.id, u.text)
  const selected = new Set(model.selectedReportItems.map((i) => i.entryId))
  const next = state.records.meetings.find(
    (x) => x.audit.active && x.sourceMeetingId === m.id,
  )
  return (
    <div className="workflow">
      <details onToggle={(e) => pick(e.currentTarget.open)}>
        <summary>
          In verslag (
          {[...entries.keys()].filter((k) => selected.has(k)).length})
        </summary>
        <div className="workflow-list">
          {picking &&
            [...entries].map(([key, text]) => (
              <label key={key}>
                <input
                  type="checkbox"
                  checked={selected.has(key)}
                  onChange={(e) =>
                    run((s) =>
                      reviseMeeting(
                        s,
                        m.id,
                        {
                          omittedEntries: toggle(
                            m.omittedEntries,
                            key,
                            !e.target.checked,
                          ),
                          includedEntries: toggle(
                            m.includedEntries,
                            key,
                            e.target.checked,
                          ),
                        },
                        true,
                      ),
                    )
                  }
                />
                {text.slice(0, 160)}
              </label>
            ))}
        </div>
      </details>
      <select
        aria-label="Verslagweergave"
        value={m.reportStyle ?? "text"}
        onChange={(e) =>
          run((s) =>
            reviseMeeting(
              s,
              m.id,
              { reportStyle: e.target.value as "text" | "table" },
              true,
            ),
          )
        }
      >
        <option value="text">Tekst</option>
        <option value="table">Tabel</option>
      </select>
      {!!m.edits?.length && (
        <details>
          <summary>Wijzigingen ({m.edits.length})</summary>
          {m.edits.map((x) => (
            <p key={x.id}>
              {state.indices.actorById.get(x.actorId)?.displayName} ·{" "}
              {new Date(x.at).toLocaleString("nl-BE")} · <del>{x.before}</del> →{" "}
              {x.after}
            </p>
          ))}
        </details>
      )}
      {m.endedAt ? (
        <small>Afgerond · concept bewerkbaar</small>
      ) : (
        <details>
          <summary>Overleg afronden</summary>
          <p>
            {pendingPoints(state, m.id).length} punten met open vragen ·{" "}
            {
              journal.blocks.filter(
                ({ item, automatic }) =>
                  !automatic && item.discussionStatus === "Te bespreken",
              ).length
            }{" "}
            nog te bespreken
          </p>
          <form
            onSubmit={(e) => {
              const get = fields(e)
              run((s) => closeMeeting(s, m.id, get("date"), !!get("carry")))
            }}
          >
            {!next && (
              <>
                <label>
                  Vervolg plannen (optioneel)
                  <input
                    type="date"
                    name="date"
                    min={nextDay(m.date)}
                    value={date}
                    onChange={(event) => setDate(event.target.value)}
                  />
                </label>
                {date && (
                  <>
                    <label>
                      <input name="carry" type="checkbox" defaultChecked />{" "}
                      Punten met open vragen meenemen
                    </label>
                    <small>
                      {number && "Nummer " + number + " · "}Vaste en
                      doorgeschoven punten gaan automatisch mee.
                    </small>
                  </>
                )}
                {!date && (
                  <small>
                    Zonder datum rond je dit overleg af. Je kunt later een
                    vervolg plannen.
                  </small>
                )}
              </>
            )}
            {next && next.status === "Concept" && !next.endedAt && (
              <label>
                <input name="carry" type="checkbox" defaultChecked /> Open
                vragen meenemen naar {formatLocalDate(next.date)}
              </label>
            )}
            <button>Vergadering afronden</button>
          </form>
        </details>
      )}
      {next && <a href={"#/meetings/" + next.id}>Vervolg · {next.date}</a>}
      {warning}
    </div>
  )
}
