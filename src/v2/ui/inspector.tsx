import { createContext, useContext, useEffect, useRef } from "react"
import { Icon } from "../../design-system/components/icon"
import { labels } from "../application/work"
import { current, write, addPerson } from "../domain/journal"
import { newId } from "../infrastructure/local"
import { ActionFields } from "./action-fields"
import type { Tools } from "./work-row"

export const Inspect = createContext<(id: string) => void>(() => {})
export function Details({ id, name }: { id: string; name: string }) {
  const inspect = useContext(Inspect)
  return (
    <button
      className="inspect"
      type="button"
      aria-label={"Details · " + name}
      title="Eigenschappen"
      onClick={(e) => {
        e.stopPropagation()
        inspect(id)
      }}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      <Icon name="panel" />
    </button>
  )
}
export function Inspector({
  id,
  tools,
  close,
}: {
  id: string
  tools: Tools
  close: () => void
}) {
  const { w, busy, commit, authorId } = tools
  const entry = w.entries.get(id)
  const item = entry && current(entry)
  const topic = w.topics.get(item?.topicId ?? id)
  const p = w.projects.get(topic?.projectId ?? id)
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    const before = document.activeElement
    ref.current?.focus({ preventScroll: true })
    return () => {
      if (
        before instanceof HTMLElement &&
        before.isConnected &&
        document.activeElement === document.body
      )
        before.focus({ preventScroll: true })
    }
  }, [id])
  if (!p) return null
  const related = tools.list.filter((r) =>
    topic ? r.topic.id === topic.id : r.project.id === p.id,
  )
  return (
    <aside
      tabIndex={-1}
      ref={ref}
      aria-label="Eigenschappen"
      onKeyDown={(e) => {
        if (e.key === "Escape") close()
      }}
    >
      <div className="bar">
        <strong>Eigenschappen</strong>
        <button onClick={close} aria-label="Details sluiten">
          ×
        </button>
      </div>
      <small>
        {p.code} · {w.chapters.get(p.chapterId)}
      </small>
      <h2>{p.title}</h2>
      {p.location && <p>{p.location}</p>}
      {topic && (
        <h3>
          {topic.code} · {topic.title}
        </h3>
      )}
      {item && entry ? (
        <>
          <small>{labels[item.kind]}</small>
          <p className="excerpt">{item.text}</p>
          {item.kind === "action" && (
            <ActionFields
              w={w}
              action={item}
              change={(next) =>
                void commit(
                  () =>
                    write(
                      w,
                      id,
                      {
                        ...next,
                        authorId,
                        topicId: item.topicId,
                        at: new Date().toISOString(),
                      },
                      entry.history.length,
                    ),
                  () => {},
                )
              }
              create={(name) => {
                const ownerId = newId()
                void commit(
                  () =>
                    write(
                      addPerson(w, ownerId, name),
                      id,
                      {
                        ...item,
                        authorId,
                        ownerId,
                        at: new Date().toISOString(),
                      },
                      entry.history.length,
                    ),
                  () => {},
                )
              }}
            />
          )}
          {Array.from(w.meetings?.values() ?? [])
            .filter((m) => m.selection.includes(id))
            .map((m) => (
              <p key={m.id}>
                {m.title} · {m.date.split("-").reverse().join("/")} ·{" "}
                {m.finalText ? "Definitief" : "Concept"}
              </p>
            ))}
          <h3>Historiek · {entry.history.length}</h3>
          {[...entry.history].reverse().map((v, i) => (
            <details key={i}>
              <summary>
                {new Date(v.at).toLocaleString("nl-BE")} ·{" "}
                {w.people.get(v.authorId)?.name}
              </summary>
              <p>
                {labels[v.kind]} · {w.topics.get(v.topicId)?.title}
              </p>
              {v.kind === "action" && (
                <p>
                  {w.people.get(v.ownerId)?.name} · {v.deadline ?? "Geen datum"}
                </p>
              )}
              <p className="excerpt">{v.text}</p>
            </details>
          ))}
        </>
      ) : (
        <>
          <p>
            {related.length} bijdragen ·{" "}
            {
              related.filter(
                (r) => r.item.kind === "action" && !r.item.completedAt,
              ).length
            }{" "}
            open acties
          </p>
          {related.slice(0, 8).map((r) => (
            <p key={r.entry.id}>
              {labels[r.item.kind]} · {r.item.text.slice(0, 100)}
            </p>
          ))}
        </>
      )}
      <button
        disabled={busy}
        className="outline"
        onClick={() => tools.open(p.id, topic?.id)}
      >
        Open in journaal
      </button>
    </aside>
  )
}
