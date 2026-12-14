import { Details } from "./inspector"
import { Schedule } from "./work-row"
import { useMemo, useRef, useState } from "react"
import {
  current,
  write,
  addPerson,
  type Content,
  type Entry,
  type Topic,
  type Workspace,
} from "../domain/journal"
import { newId } from "../infrastructure/local"
import { newTopic, togglePin } from "../application/topics"
import { capture, relocate } from "../application/workspace"
import { ActionFields } from "./action-fields"

const kinds = {
  update: "Update",
  action: "Actie",
  decision: "Beslissing",
  question: "Vraag",
}
export type Drafts = Record<string, Content>
type Props = {
  w: Workspace
  authorId: string
  topics: readonly Topic[]
  initial: string
  busy: boolean
  drafts: Drafts
  setDraft: (key: string, content?: Content) => void
  commit: (change: () => Workspace, done: () => void) => Promise<void>
}

export function Journal({
  w,
  topics,
  initial,
  busy,
  authorId,
  drafts,
  setDraft,
  commit,
}: Props) {
  const [active, activate] = useState(initial)
  const [edit, revise] = useState<Entry>()
  const [adding, show] = useState(false)
  const [over, highlight] = useState("")
  const field = useRef<HTMLTextAreaElement>(null)
  const grouped = useMemo(() => {
    const map = new Map<string, Entry[]>()
    for (const entry of Array.from(w.entries.values()).reverse()) {
      const id = current(entry).topicId
      const items = map.get(id) ?? []
      items.push(entry)
      map.set(id, items)
    }
    return map
  }, [w.entries])
  const topic = w.topics.get(active)!
  const key = edit?.id ?? active
  const content: Content =
    drafts[key] ?? (edit ? current(edit) : { kind: "update", text: "" })
  const change = () => ({ at: new Date().toISOString(), authorId })
  function focus(id: string, entry?: Entry) {
    activate(id)
    revise(entry)
    show(false)
    requestAnimationFrame(() => {
      field.current?.focus()
      field.current?.scrollIntoView({ block: "nearest" })
    })
  }
  function submit() {
    if (!content.text.trim() || busy) return
    void commit(
      () =>
        edit
          ? write(
              w,
              edit.id,
              { ...content, ...change(), topicId: active },
              edit.history.length,
            )
          : capture(w, { id: newId(), topicId: active, ...change(), content }),
      () => {
        setDraft(key)
        focus(active)
      },
    )
  }
  function update(entry: Entry, next: Content, base = w) {
    return write(
      base,
      entry.id,
      { ...next, ...change(), topicId: current(entry).topicId },
      entry.history.length,
    )
  }
  function afterEdit(entry: Entry, next: Content) {
    const draft = drafts[entry.id]
    if (draft?.kind === "action")
      setDraft(entry.id, { ...next, text: draft.text })
  }
  function move(id: string, destination: string) {
    const entry = w.entries.get(id)
    if (
      !entry ||
      busy ||
      entry.id === edit?.id ||
      current(entry).topicId === destination ||
      w.topics.get(current(entry).topicId)?.projectId !== topic.projectId
    )
      return
    void commit(
      () => relocate(w, entry.id, entry.history.length, destination, change()),
      () => {},
    )
  }
  function type(kind: Content["kind"]) {
    const text = content.text
    setDraft(
      key,
      kind === "action" ? { kind, text, ownerId: authorId } : { kind, text },
    )
    field.current?.focus()
  }
  return (
    <section className="journal">
      <div className="section">
        <h2>Journaal</h2>
        <button type="button" disabled={busy} onClick={() => show(!adding)}>
          ＋ Topic
        </button>
      </div>
      {adding && (
        <form
          className="line new-topic"
          onSubmit={(e) => {
            e.preventDefault()
            const title = String(new FormData(e.currentTarget).get("title"))
            const id = newId()
            void commit(
              () => newTopic(w, topic.projectId, id, title),
              () => focus(id),
            )
          }}
        >
          <input
            name="title"
            autoFocus
            aria-label="Topictitel"
            placeholder="Topictitel"
            required
            onKeyDown={(e) => {
              if (e.key === "Escape") show(false)
            }}
          />
          <button className="primary" disabled={busy}>
            Toevoegen
          </button>
        </form>
      )}
      {topics.map((t) => (
        <section
          id={"topic-" + t.id}
          className={"topic" + (over === t.id ? " over" : "")}
          key={t.id}
          onDragOver={(e) => {
            if (e.dataTransfer.types.includes("application/x-olv-entry")) {
              e.preventDefault()
              highlight(t.id)
            }
          }}
          onDragLeave={(e) => {
            if (
              !(e.relatedTarget instanceof Node) ||
              !e.currentTarget.contains(e.relatedTarget)
            )
              highlight("")
          }}
          onDrop={(e) => {
            e.preventDefault()
            highlight("")
            move(e.dataTransfer.getData("application/x-olv-entry"), t.id)
          }}
        >
          <div className="topic-head">
            <button
              type="button"
              disabled={busy}
              aria-pressed={t.id === active}
              onClick={() => focus(t.id)}
            >
              <span>{t.code}</span> {t.title}
              {drafts[t.id]?.text && t.id !== active ? " · concept" : ""}
            </button>
            <Details id={t.id} name={t.title} />
            <button
              type="button"
              disabled={busy}
              aria-label={"Vastzetten · " + t.title}
              aria-pressed={!!t.pinned}
              title={t.pinned ? "Losmaken" : "Vastzetten"}
              onClick={() =>
                void commit(
                  () => togglePin(w, t.id),
                  () => {},
                )
              }
            >
              {t.pinned ? "★" : "☆"}
            </button>
          </div>
          {t.id === active && (
            <div className="composer">
              <div className="input-line">
                <textarea
                  autoFocus
                  ref={field}
                  rows={1}
                  aria-label={kinds[content.kind]}
                  value={content.text}
                  placeholder="Bijdrage…"
                  readOnly={busy}
                  onChange={(e) =>
                    setDraft(key, { ...content, text: e.target.value })
                  }
                  onKeyDown={(e) => {
                    if (e.key === "Escape" && edit) {
                      setDraft(key)
                      focus(active)
                    }
                    if (
                      e.key === "Enter" &&
                      !e.shiftKey &&
                      !e.nativeEvent.isComposing &&
                      matchMedia("(pointer:fine)").matches
                    ) {
                      e.preventDefault()
                      submit()
                    }
                  }}
                />
                <select
                  aria-label="Type bijdrage"
                  value={content.kind}
                  disabled={busy}
                  onChange={(e) => type(e.target.value as Content["kind"])}
                >
                  {Object.entries(kinds).map(([v, label]) => (
                    <option key={v} value={v}>
                      {label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="send"
                  disabled={busy || !content.text.trim()}
                  aria-label={edit ? "Wijziging bewaren" : "Toevoegen"}
                  title={edit ? "Wijziging bewaren" : "Toevoegen"}
                  onClick={submit}
                >
                  {edit ? "✓" : "↵"}
                </button>
              </div>
              {content.kind === "action" && (
                <ActionFields
                  w={w}
                  action={content}
                  change={(next) => setDraft(key, next)}
                  create={(name) => {
                    const ownerId = newId()
                    void commit(
                      () => addPerson(w, ownerId, name),
                      () => setDraft(key, { ...content, ownerId }),
                    )
                  }}
                />
              )}
              {edit && (
                <div className="line editing">
                  <small>Bijdrage bewerken</small>
                  <button
                    onClick={() => {
                      setDraft(key)
                      focus(active)
                    }}
                  >
                    Annuleren
                  </button>
                </div>
              )}
            </div>
          )}
          {(grouped.get(t.id) ?? []).map((entry) => {
            const item = current(entry)
            if (edit?.id === entry.id && t.id === active) return null
            return (
              <article
                key={entry.id}
                draggable={!busy}
                onDragStart={(e) =>
                  e.dataTransfer.setData("application/x-olv-entry", entry.id)
                }
                onDragEnd={() => highlight("")}
              >
                <time dateTime={item.at}>
                  {new Date(item.at).toLocaleString("nl-BE", {
                    day: "2-digit",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </time>
                <div className="contribution">
                  <div
                    className={
                      item.kind === "action" && item.completedAt ? "done" : ""
                    }
                  >
                    {item.kind !== "update" && <b>{kinds[item.kind]} · </b>}
                    {item.text}
                  </div>
                  <Schedule
                    w={w}
                    commit={commit}
                    entryId={entry.id}
                    item={item}
                  />
                  {item.kind === "action" && (
                    <ActionFields
                      w={w}
                      action={item}
                      change={(a) =>
                        void commit(
                          () => update(entry, a),
                          () => afterEdit(entry, a),
                        )
                      }
                      create={(name) => {
                        const ownerId = newId()
                        void commit(
                          () =>
                            update(
                              entry,
                              { ...item, ownerId },
                              addPerson(w, ownerId, name),
                            ),
                          () => afterEdit(entry, { ...item, ownerId }),
                        )
                      }}
                    />
                  )}
                </div>
                <div className="tools">
                  <Details id={entry.id} name={item.text.slice(0, 40)} />
                  <button disabled={busy} onClick={() => focus(t.id, entry)}>
                    {drafts[entry.id] ? "Concept" : "Wijzig"}
                  </button>
                  {topics.length > 1 && (
                    <label title="Verplaatsen">
                      ⇄
                      <select
                        disabled={busy}
                        aria-label={"Verplaats · " + item.text.slice(0, 40)}
                        value={t.id}
                        onChange={(e) => move(entry.id, e.target.value)}
                      >
                        {topics.map((target) => (
                          <option key={target.id} value={target.id}>
                            {target.code} · {target.title}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>
              </article>
            )
          })}
        </section>
      ))}
    </section>
  )
}
