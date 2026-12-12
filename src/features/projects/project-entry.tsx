import { useEffect, useState, type ReactNode } from "react"
import { Link, useLocation } from "react-router-dom"
import { useAppStore } from "../../app/state/app-store"
import {
  ActionManagementService,
  ProjectJournalService,
  UpdateManagementService,
} from "../../application/services"
import { EvidenceManagementService } from "../../application/services/evidence-management-service"
import type { ProjectJournalWorkspace } from "../../application/queries/project-journal-query"
import {
  priorities,
  type UUID,
  type Priority,
  type LocalDate,
} from "../../domain"
import { formatLocalDate, todayAsLocalDate } from "../../utils"
import {
  UnsavedFormDialog,
  useUnsavedFormGuard,
} from "../../design-system/patterns/use-unsaved-form-guard"

const kinds = ["Update", "Actie", "Beslissing", "Vraag", "Document"] as const
type Kind = (typeof kinds)[number]
type Entry = { kind: Kind; requestId?: UUID }
const journal = new ProjectJournalService()

function EntryForm({
  w,
  entry,
  close,
}: {
  w: ProjectJournalWorkspace
  entry: Entry
  close: (message?: string) => void
}) {
  const session = useAppStore((s) => s.session!)
  const request = w.pendingDecisionRequests.find(
    (r) => r.evidence.id === entry.requestId,
  )
  const [kind, setKind] = useState(entry.kind)
  const [text, setText] = useState("")
  const [ref, setRef] = useState("")
  const [error, setError] = useState("")
  const [topic, setTopic] = useState(request?.topic?.id ?? "")
  const { blocker } = useUnsavedFormGuard(!!(text.trim() || ref.trim()))
  const task = kind === "Actie",
    ask = kind === "Vraag",
    doc = kind === "Document"
  const actors = session.state.records.actors.filter(
    (a) => a.active && a.audit.active,
  )
  const current = actors.find(
    (a) => a.id === session.state.records.config[0]?.currentActorId,
  )?.id
  function cancel() {
    if (
      !(text.trim() || ref.trim()) ||
      window.confirm("Niet-bewaarde invoer verwijderen?")
    )
      close()
  }
  function submit(form: HTMLFormElement) {
    const data = new FormData(form)
    const store = useAppStore.getState(),
      state = store.session!.state
    const value = text.trim(),
      date = todayAsLocalDate() as LocalDate
    const actor = data.get("actor") as UUID,
      deadline = data.get("deadline") as LocalDate
    const context = {
      objectType: topic ? ("Topic" as const) : ("Project" as const),
      objectId: (topic || w.project.id) as UUID,
    }
    try {
      if (!value) throw Error("Vul een omschrijving in.")
      if (
        topic &&
        !w.activeTopics.some((t) => t.topic.id === topic) &&
        !request
      )
        throw Error("Kies een open onderwerp.")
      let next
      if (request) {
        next = journal.resolveDecisionRequest(
          state,
          request.evidence.id,
          request.topic?.id,
          value,
        ).state
      } else if (entry.requestId) throw Error("Deze vraag is niet meer open.")
      else if (task)
        next = new ActionManagementService().createAction(state, {
          ...context,
          title: value,
          ownerActorId: actor,
          priority: data.get("priority") as Priority,
          status: "Open",
          ...(deadline ? { deadline } : {}),
        }).state
      else if (doc) {
        if (!ref.trim()) throw Error("Vul een koppeling of bestandspad in.")
        next = new EvidenceManagementService().save(state, {
          ...context,
          title: value,
          type: "Document",
          urlOrReference: ref.trim(),
          date,
        }).state
      } else if (ask) {
        const base = topic
          ? undefined
          : new UpdateManagementService().addUpdate(state, {
              ...context,
              text: "Beslissingsvraag · " + value,
              type: "Notitie",
              date,
            })
        next = journal.addDecisionRequest(
          base?.state ?? state,
          w.project.id,
          base ? "Update" : "Topic",
          base?.record.id ?? context.objectId,
          value,
          [actor],
          deadline || undefined,
        ).state
      } else
        next = new UpdateManagementService().addUpdate(state, {
          ...context,
          text: value,
          type: kind === "Beslissing" ? "Beslissing" : "Update",
          date,
          authorActorId: actor,
          ...(data.get("current") ? { makeCurrent: true } : {}),
        }).state
      store.replaceDomainState(next)
      close(kind + " opgeslagen")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Controleer de invoer.")
    }
  }
  return (
    <>
      <form
        className="entry-form"
        aria-label="Projectinvoer"
        onSubmit={(e) => {
          e.preventDefault()
          submit(e.currentTarget)
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault()
            cancel()
          }
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
            e.preventDefault()
            e.currentTarget.requestSubmit()
          }
        }}
      >
        {request && <strong>{request.question}</strong>}
        <div>
          <select
            aria-label="Type invoer"
            disabled={!!request}
            value={kind}
            onChange={(e) => setKind(e.target.value as Kind)}
          >
            {kinds.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
          <textarea
            aria-label="Inhoud"
            rows={2}
            placeholder={
              doc
                ? "Titel document"
                : ask
                  ? "Welke beslissing is nodig?"
                  : kind + " schrijven…"
            }
            autoFocus
            required
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <button className="entry-submit" type="submit" title="Ctrl + Enter">
            Opslaan
          </button>
          <button type="button" onClick={cancel}>
            Annuleren
          </button>
        </div>
        {!request && (
          <div>
            <label>
              Onderwerp
              <select value={topic} onChange={(e) => setTopic(e.target.value)}>
                <option value="">Projectniveau</option>
                {w.activeTopics.map((t) => (
                  <option key={t.topic.id} value={t.topic.id}>
                    {t.topic.title}
                  </option>
                ))}
              </select>
            </label>
            {doc ? (
              <input
                placeholder="URL of bestandspad"
                aria-label="Bestandsverwijzing"
                required
                value={ref}
                onChange={(e) => setRef(e.target.value)}
              />
            ) : (
              <label>
                {task ? "Eigenaar" : ask ? "Gevraagd aan" : "Auteur"}
                <select
                  name="actor"
                  key={kind}
                  defaultValue={ask ? "" : (current ?? "")}
                  required
                >
                  <option value="">Kies persoon…</option>
                  {actors.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.displayName}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {(task || ask) && (
              <label>
                Tegen
                <input type="date" name="deadline" />
              </label>
            )}
            {task && (
              <label>
                Prioriteit
                <select name="priority" defaultValue="Normaal">
                  {priorities.map((p) => (
                    <option key={p}>{p}</option>
                  ))}
                </select>
              </label>
            )}
            {kind === "Update" && !topic && (
              <label>
                <input type="checkbox" name="current" />
                Actuele stand bijwerken
              </label>
            )}
          </div>
        )}
        {error && <p role="alert">{error}</p>}
      </form>
      <UnsavedFormDialog blocker={blocker} />
    </>
  )
}

export function ProjectEntry({
  workspace: w,
  overview,
  newTopic,
  search,
}: {
  search?: ReactNode
  workspace: ProjectJournalWorkspace
  overview: boolean
  newTopic: () => void
}) {
  const [entry, setEntry] = useState<Entry>()
  const [message, setMessage] = useState("")
  const location = useLocation()
  useEffect(() => {
    if (!message) return
    const timer = setTimeout(() => setMessage(""), 3000)
    return () => clearTimeout(timer)
  }, [message])
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (
        entry ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        e.defaultPrevented ||
        document.querySelector(
          "[role=dialog], [role=alertdialog],.project-status-form,.new-topic-bar",
        ) ||
        (e.target instanceof Element &&
          e.target.closest("input,textarea,select,[contenteditable]"))
      )
        return
      const key = e.key.toLowerCase()
      if (key === "t") {
        e.preventDefault()
        newTopic()
        return
      }
      const kind = (
        { u: "Update", a: "Actie", b: "Beslissing" } as Record<string, Kind>
      )[key]
      if (kind) {
        e.preventDefault()
        setEntry({ kind })
      }
    }
    window.addEventListener("keydown", shortcut)
    return () => window.removeEventListener("keydown", shortcut)
  }, [entry, newTopic])
  return (
    <div className="project-entry">
      {entry ? (
        <EntryForm
          w={w}
          entry={entry}
          close={(msg) => {
            setEntry(undefined)
            setMessage(msg ?? "")
          }}
        />
      ) : (
        <div className="entry-options">
          {kinds.map((k) => (
            <button
              type="button"
              key={k}
              aria-label={k + " toevoegen"}
              onClick={() => setEntry({ kind: k })}
            >
              + {k}
            </button>
          ))}
          {search && (
            <button type="button" onClick={newTopic}>
              + Nieuw topic
            </button>
          )}
          {search}
          <select
            className="mobile-new"
            aria-label="Nieuwe bijdrage"
            value=""
            onChange={(e) =>
              e.target.value === "Topic"
                ? newTopic()
                : setEntry({ kind: e.target.value as Kind })
            }
          >
            <option value="" disabled>
              + Nieuw
            </option>
            {kinds.map((k) => (
              <option key={k}>{k}</option>
            ))}
            <option>Topic</option>
          </select>
          {message && <span role="status">{message}</span>}
        </div>
      )}
      {overview && w.pendingDecisionRequests.length > 0 && (
        <section className="work-register">
          <header>
            <h2>
              Beslissingen nodig{" "}
              <small>{w.pendingDecisionRequests.length}</small>
            </h2>
          </header>
          {w.pendingDecisionRequests.map((r) => (
            <div key={r.evidence.id} className="work-line">
              <strong>{r.question}</strong>
              <span>
                {r.requestedFrom.map((a) => a.displayName).join(", ")}
              </span>
              <small>{formatLocalDate(r.dueDate)}</small>
              <button
                disabled={!!entry}
                onClick={() =>
                  setEntry({ kind: "Beslissing", requestId: r.evidence.id })
                }
              >
                Beslissen
              </button>
            </div>
          ))}
        </section>
      )}
      {message === "Document opgeslagen" && (
        <Link state={location.state} to={`/projects/${w.project.id}/documents`}>
          Documenten bekijken
        </Link>
      )}
    </div>
  )
}
