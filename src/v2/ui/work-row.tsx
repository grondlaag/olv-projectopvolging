import { useState } from "react"
import {
  addPerson,
  write,
  type Content,
  type Workspace,
} from "../domain/journal"
import { labels, storeMeeting, type Row } from "../application/work"
import { newId } from "../infrastructure/local"
import { ActionFields, Picker } from "./action-fields"

export interface Tools {
  w: Workspace
  authorId: string
  busy: boolean
  open: (project: string, topic: string) => void
  commit: (change: () => Workspace, done: () => void) => Promise<void>
  list: Row[]
}
export function WorkRow({
  tools,
  row,
  remove,
}: {
  tools: Tools
  row: Row
  remove?: () => void
}) {
  const { w, commit, authorId, busy } = tools
  const { entry, item, source } = row
  const [editing, edit] = useState(false)
  const [value, set] = useState(item.text)
  function update(content: Content, base = w) {
    return write(
      base,
      entry.id,
      {
        ...content,
        topicId: item.topicId,
        authorId,
        at: new Date().toISOString(),
      },
      entry.history.length,
    )
  }
  return (
    <div className="work-row">
      <div className="work-main">
        <button
          className="source"
          disabled={busy}
          onClick={() => tools.open(row.project.id, row.topic.id)}
        >
          {source}
        </button>
        {editing ? (
          <form
            className="line"
            onSubmit={(e) => {
              e.preventDefault()
              void commit(
                () => update({ ...item, text: value }),
                () => edit(false),
              )
            }}
          >
            <textarea
              aria-label="Tekst wijzigen"
              autoFocus
              value={value}
              onChange={(e) => set(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") edit(false)
                if (
                  e.key === "Enter" &&
                  !e.shiftKey &&
                  !e.nativeEvent.isComposing &&
                  matchMedia("(pointer:fine)").matches
                ) {
                  e.preventDefault()
                  if (!busy && value.trim())
                    e.currentTarget.form?.requestSubmit()
                }
              }}
            />
            <button disabled={busy || !value.trim()}>Bewaar</button>
            <button type="button" onClick={() => edit(false)}>
              Annuleer
            </button>
          </form>
        ) : (
          <button
            className="entry-text"
            title="Wijzig in het journaal"
            disabled={busy}
            onClick={() => {
              set(item.text)
              edit(true)
            }}
          >
            {item.kind !== "action" && <b>{labels[item.kind]} · </b>}
            {item.text}
          </button>
        )}
      </div>
      {item.kind === "action" && (
        <ActionFields
          w={w}
          action={item}
          change={(next) =>
            void commit(
              () => update(next),
              () => {},
            )
          }
          create={(name) => {
            const ownerId = newId()
            void commit(
              () => update({ ...item, ownerId }, addPerson(w, ownerId, name)),
              () => {},
            )
          }}
        />
      )}
      {remove ? (
        <button
          type="button"
          disabled={busy}
          aria-label={"Uit overleg halen · " + item.text}
          onClick={remove}
        >
          ×
        </button>
      ) : (
        <Schedule w={w} commit={commit} entryId={entry.id} item={item} />
      )}
    </div>
  )
}
export function Schedule({
  w,
  commit,
  entryId,
  item,
}: Pick<Tools, "w" | "commit"> & { entryId: string; item: Row["item"] }) {
  const meetings = Array.from(w.meetings?.values() ?? []).filter(
    (m) => !m.finalText,
  )
  if (!meetings.length || (item.kind === "action" && item.completedAt))
    return null
  return (
    <Picker
      name={"Agenderen · " + item.text}
      face={
        meetings.some((m) => m.selection.includes(entryId))
          ? "✓ Overleg"
          : "+ Overleg"
      }
      styleName="schedule"
    >
      {(close) =>
        meetings.map((m) => {
          const selected = m.selection.includes(entryId)
          return (
            <button
              type="button"
              key={m.id}
              aria-pressed={selected}
              onClick={() =>
                void commit(
                  () =>
                    storeMeeting(w, {
                      ...m,
                      selection: selected
                        ? m.selection.filter((id) => id !== entryId)
                        : [...m.selection, entryId],
                    }),
                  close,
                )
              }
            >
              {m.title} · {m.date.split("-").reverse().join("/")}
            </button>
          )
        })
      }
    </Picker>
  )
}
