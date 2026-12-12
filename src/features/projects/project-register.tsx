import { Photos } from "../journal/photo"
import { InlineDate } from "./inline-date"
import { useState } from "react"
import { Link, useLocation } from "react-router-dom"
import { useAppStore } from "../../app/state/app-store"
import { ActionManagementService } from "../../application/services"
import type { ProjectJournalWorkspace } from "../../application/queries/project-journal-query"
import { actionStatuses, priorities, type UUID } from "../../domain"
import type { ActionUpdateInput } from "../../application/services/action-management-service"
import { RecordInspectorTrigger } from "../record-inspector/record-inspector-controller"
import { todayAsLocalDate, formatLocalDate } from "../../utils"

const service = new ActionManagementService()
export function Register({
  workspace: w,
  full = false,
}: {
  workspace: ProjectJournalWorkspace
  full?: boolean
}) {
  const session = useAppStore((s) => s.session!)
  const state = session.state
  const [error, setError] = useState("")
  const [filter, setFilter] = useState("Openstaand")
  const [query, setQuery] = useState("")
  const today = todayAsLocalDate()
  const topics = [...w.activeTopics, ...w.closedTopics]
  const byTopic = new Map(topics.map((t) => [t.topic.id, t.topic]))
  const rows = state.records.actions
    .filter(
      (a) =>
        a.audit.active &&
        ((a.objectType === "Project" && a.objectId === w.project.id) ||
          (a.objectType === "Topic" && byTopic.has(a.objectId))),
    )
    .filter((a) => {
      const closed = a.status === "Afgerond" || a.status === "Geannuleerd"
      if (
        filter === "Afgesloten"
          ? !closed
          : closed ||
            (filter === "Zonder datum" && a.deadline) ||
            (filter === "Te laat" && (!a.deadline || a.deadline >= today))
      )
        return false
      return [
        a.title,
        a.code,
        byTopic.get(a.objectId)?.title,
        state.indices.actorById.get(a.ownerActorId)?.displayName,
      ]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase())
    })
    .sort(
      (a, b) =>
        (a.deadline ?? "9999").localeCompare(b.deadline ?? "9999") ||
        priorities.indexOf(b.priority) - priorities.indexOf(a.priority) ||
        a.code.localeCompare(b.code, "nl", { numeric: true }),
    )
  function patch(id: UUID, changes: Partial<ActionUpdateInput>, clear = false) {
    try {
      const store = useAppStore.getState(),
        latest = store.session!.state
      const existing = latest.indices.actionById.get(id)
      if (!existing) throw Error("Actie niet gevonden.")
      const input = { ...existing, ...changes }
      if (clear) delete input.deadline
      store.replaceDomainState(service.updateAction(latest, id, input).state)
      setError("")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Controleer de actie.")
    }
  }
  const location = useLocation()
  return (
    <section className="work-register" aria-label="Actieregister">
      <header>
        <h2>
          {full ? "Acties" : "Open acties"} <small>{rows.length}</small>
        </h2>
        {full ? (
          <>
            <input
              type="search"
              aria-label="Acties doorzoeken"
              placeholder="Zoek actie, topic of eigenaar…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <select
              aria-label="Actieselectie"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            >
              {["Openstaand", "Te laat", "Zonder datum", "Afgesloten"].map(
                (s) => (
                  <option key={s}>{s}</option>
                ),
              )}
            </select>
          </>
        ) : (
          <Link state={location.state} to={`/projects/${w.project.id}/actions`}>
            Alle acties →
          </Link>
        )}
      </header>
      {error && <p role="alert">{error}</p>}
      {rows.length === 0 ? (
        <p>Geen acties in deze selectie.</p>
      ) : (
        <div className="register-scroll">
          <table>
            <thead>
              <tr>
                {[
                  "Actie",
                  "Onderwerp",
                  "Eigenaar",
                  "Deadline",
                  "Prioriteit",
                  "Status",
                ].map((v) => (
                  <th key={v}>{v}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => (
                <tr
                  key={a.id}
                  className={
                    a.deadline && a.deadline < today && filter !== "Afgesloten"
                      ? "late"
                      : ""
                  }
                >
                  <td>
                    <RecordInspectorTrigger type="action" id={a.id}>
                      {a.title}
                    </RecordInspectorTrigger>
                  </td>
                  <td>{byTopic.get(a.objectId)?.title ?? "Project"}</td>
                  <td>
                    <select
                      aria-label={"Eigenaar van " + a.title}
                      value={a.ownerActorId}
                      onChange={(e) =>
                        patch(a.id, { ownerActorId: e.target.value as UUID })
                      }
                    >
                      {state.records.actors
                        .filter(
                          (p) =>
                            p.id === a.ownerActorId ||
                            (p.active && p.audit.active),
                        )
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.displayName}
                          </option>
                        ))}
                    </select>
                  </td>
                  <td>
                    <InlineDate
                      label={"Deadline van " + a.title}
                      value={a.deadline ?? ""}
                      commit={(date) =>
                        patch(a.id, date ? { deadline: date } : {}, !date)
                      }
                    />{" "}
                  </td>
                  <td>
                    <select
                      aria-label={"Prioriteit van " + a.title}
                      value={a.priority}
                      onChange={(e) =>
                        patch(a.id, {
                          priority: e.target.value as typeof a.priority,
                        })
                      }
                    >
                      {priorities.map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <select
                      aria-label={"Status van " + a.title}
                      value={a.status}
                      onChange={(e) =>
                        patch(a.id, {
                          status: e.target.value as typeof a.status,
                        })
                      }
                    >
                      {actionStatuses.map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

export function Documents({
  workspace: w,
}: {
  workspace: ProjectJournalWorkspace
}) {
  const state = useAppStore((s) => s.session!.state)
  const topics = new Map(
    [...w.activeTopics, ...w.closedTopics].map((t) => [
      t.topic.id,
      t.topic.title,
    ]),
  )
  const files = state.records.evidence.filter(
    (e) =>
      e.audit.active &&
      (e.urlOrReference || e.type === "Document") &&
      ((e.objectType === "Project" && e.objectId === w.project.id) ||
        (e.objectType === "Topic" && topics.has(e.objectId))),
  )
  return (
    <section className="work-register">
      <header>
        <h2>
          Documenten <small>{files.length}</small>
        </h2>
        <RecordInspectorTrigger type="file" id={w.project.id}>
          Bestandsverwijzing toevoegen
        </RecordInspectorTrigger>
      </header>
      {files.map((f) => (
        <div key={f.id} className="work-line">
          <RecordInspectorTrigger type="evidence" id={f.id}>
            {f.title}
          </RecordInspectorTrigger>
          <Photos id={f.id} />
          <span>{topics.get(f.objectId) ?? "Project"}</span>
          <small>{formatLocalDate(f.date)}</small>
        </div>
      ))}
      {!files.length && <p>Nog geen verwijzingen naar documenten.</p>}
    </section>
  )
}
