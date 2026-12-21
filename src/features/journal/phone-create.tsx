import { useState } from "react"
import { Link, useLocation } from "react-router-dom"
import { useAppStore } from "../../app/state/app-store"
import { PhoneSheet } from "../../design-system/components/phone-sheet"
import { useQuickCreateItems } from "../../design-system/components/use-quick-create-items"
import { NewTopicBar } from "../projects/new-topic-bar"
import { TopicComposer } from "./project-journal"
import type { UUID } from "../../domain"
import "./project-journal.css"
import "./board.css"
import "./phone-create.css"

export function PhoneCreate({ close }: { close: () => void }) {
  const { pathname, search } = useLocation()
  const state = useAppStore((s) => s.session!.state)
  const options = useQuickCreateItems()
  const ownerActorId = state.records.config[0]?.currentActorId
  const projectId =
    pathname.match(/^\/projects\/([^/]+)/)?.[1] ??
    new URLSearchParams(search).get("project")
  const [id, choose] = useState(projectId ?? "")
  const project = state.indices.projectById.get(id as UUID)
  const inJournal =
    !!project &&
    /^\/projects\/[^/]+(?:\/(?:journal|topics))?\/?$/.test(pathname)
  const [selected, select] = useState("")
  const topics = inJournal
    ? (state.indices.topicsByProject.get(project.id) ?? []).filter(
        (t) => t.audit.active && t.status === "Open",
      )
    : []
  const target = topics.find((t) => t.id === selected)
  const [topic, newTopic] = useState(false)
  const [message, setMessage] = useState("")
  const [saved, done] = useState(false)
  const projects = state.records.projects
    .filter((p) => p.audit.active)
    .sort((a, b) => a.code.localeCompare(b.code, "nl", { numeric: true }))
  function status(text: string, error?: boolean) {
    setMessage(text)
    done(!error)
  }
  return (
    <PhoneSheet title="Nieuw" close={close}>
      <div className="phone-create">
        {saved ? (
          <>
            <p role="status">{message}</p>
            {project && (
              <Link
                className="phone-option"
                onClick={close}
                to={
                  "/projects/" +
                  project.id +
                  "/journal" +
                  (target ? "?lezen=" + target.id : "")
                }
              >
                Open {project.code} →
              </Link>
            )}
            <button
              className="phone-apply"
              onClick={() => {
                done(false)
                setMessage("")
              }}
            >
              Nog een bijdrage
            </button>
          </>
        ) : (
          <>
            <label>
              Project
              <select
                disabled={topic || inJournal}
                value={project?.id ?? ""}
                onChange={(e) => {
                  choose(e.target.value)
                  setMessage("")
                }}
              >
                <option value="">Kies een project…</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} · {p.title}
                  </option>
                ))}
              </select>
            </label>
            {inJournal && !topic && (
              <>
                <button
                  type="button"
                  className="phone-option"
                  onClick={() => newTopic(true)}
                >
                  ＋ Nieuw topic
                </button>
                <label>
                  Bijdrage aan
                  <select
                    aria-label="Bijdrage aan topic"
                    value={target?.id ?? ""}
                    onChange={(e) => {
                      select(e.target.value)
                      setMessage("")
                    }}
                  >
                    <option value="">T-000 · Algemene projectopvolging</option>
                    {topics.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.code} · {t.title}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            )}
            {message && <p role="alert">{message}</p>}
            {project &&
              (topic ? (
                <NewTopicBar
                  projectId={project.id}
                  onStatus={status}
                  onClose={() => newTopic(false)}
                />
              ) : (
                <>
                  <TopicComposer
                    key={target?.id ?? project.id}
                    project={project.id}
                    topic={{
                      topic: target ?? {
                        id: project.id,
                        title: project.code,
                        priority: "Normaal",
                        ...(ownerActorId ? { ownerActorId } : {}),
                      },
                    }}
                    onMutation={status}
                  />
                  {!inJournal && (
                    <button
                      type="button"
                      className="phone-option"
                      onClick={() => newTopic(true)}
                    >
                      ＋ Nieuw onderwerp
                    </button>
                  )}
                </>
              ))}
            {!topic &&
              options
                .filter(
                  (item) =>
                    !item.route.includes("/topics?nieuw") &&
                    (!item.contextual || !projectId || id === projectId),
                )
                .map((item) => (
                  <Link
                    className="phone-option"
                    key={item.route}
                    onClick={close}
                    to={item.route}
                  >
                    {item.title} <span>→</span>
                  </Link>
                ))}
          </>
        )}
      </div>
    </PhoneSheet>
  )
}
