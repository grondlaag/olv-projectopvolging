import { NotesContext, useTabData } from "./drafts"
import { Picker } from "./action-fields"
import { useContext, useMemo, useRef, useLayoutEffect, useState } from "react"
import { addPerson, type Content, type Meeting } from "../domain/journal"
import { capture, minutes } from "../application/workspace"
import {
  actions,
  labels,
  meetingText,
  plan,
  rename,
  storeMeeting,
  today,
  type Row,
} from "../application/work"
import { newId } from "../infrastructure/local"
import { WorkRow, type Tools } from "./work-row"

export const screens = [
  "Mijn werk",
  "Projecten",
  "Acties",
  "Planning",
  "Overleg",
  "Personen",
] as const
export type Screen = (typeof screens)[number]

export function QuickEntry({
  tools,
  meeting,
  onAdded,
}: {
  onAdded?: () => void
  tools: Tools
  meeting?: Meeting
}) {
  const { w, busy, authorId, commit } = tools
  const key = meeting?.id ?? tools.screen
  const { notes, update } = useContext(NotesContext)
  const saved = notes[key]
  const { kind, topicId, text } = saved ?? {
    kind: meeting ? ("update" as const) : ("action" as const),
    topicId: w.projects.get(w.inboxId)!.generalTopicId,
    text: "",
  }
  const field = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const cursor = saved?.cursor
    if (
      cursor !== undefined &&
      field.current &&
      document.activeElement !== field.current
    )
      field.current.setSelectionRange(cursor, cursor)
  }, [saved?.cursor])
  function topic(next: string) {
    update(key, { ...saved, kind, text, topicId: next })
  }
  function type(next: Content["kind"]) {
    update(key, { ...saved, kind: next, text, topicId })
  }
  const [query, search] = useState("")
  const options = Array.from(w.topics.values(), (t) => {
    const p = w.projects.get(t.projectId)!
    return {
      id: t.id,
      label: [p.code, p.title, "·", t.code, t.title].join(" "),
    }
  })
  const results = options.filter((o) =>
    o.label.toLowerCase().includes(query.trim().toLowerCase()),
  )

  return (
    <form
      className="quick-entry"
      onSubmit={(e) => {
        e.preventDefault()
        const id = newId()
        void commit(
          () => {
            const content: Content =
              kind === "action"
                ? { kind, text, ownerId: authorId }
                : { kind, text }
            const next = capture(w, {
              topicId,
              content,
              id,
              authorId,
              at: new Date().toISOString(),
            })
            return meeting
              ? storeMeeting(next, {
                  ...meeting,
                  selection: [...meeting.selection, id],
                })
              : next
          },
          () => {
            update(key, { kind, topicId, text: "" })
            onAdded?.()
            field.current?.focus()
          },
        )
      }}
    >
      <textarea
        rows={1}
        placeholder={meeting ? "Notuleer een bijdrage…" : "Nieuwe actie…"}
        aria-label="Nieuwe bijdrage"
        value={text}
        readOnly={busy}
        ref={field}
        onChange={(e) =>
          update(key, {
            kind,
            text: e.target.value,
            topicId,
            cursor: e.target.selectionStart,
          })
        }
        onSelect={(e) => {
          if (text && saved?.cursor !== e.currentTarget.selectionStart)
            update(key, {
              kind,
              text,
              topicId,
              cursor: e.currentTarget.selectionStart,
            })
        }}
        onKeyDown={(e) => {
          if (
            e.key === "Enter" &&
            !e.shiftKey &&
            !e.nativeEvent.isComposing &&
            matchMedia("(pointer:fine)").matches
          ) {
            e.preventDefault()
            e.currentTarget.form?.requestSubmit()
          }
        }}
      />
      {meeting && (
        <select
          aria-label="Type bijdrage"
          value={kind}
          onChange={(e) => type(e.target.value as Content["kind"])}
        >
          {Object.entries(labels).map(([v, label]) => (
            <option key={v} value={v}>
              {label}
            </option>
          ))}
        </select>
      )}
      <Picker
        name="Project en topic"
        styleName="destination"
        face={options.find((o) => o.id === topicId)?.label + " ⌄"}
      >
        {(close) => (
          <>
            <input
              aria-label="Zoek project of topic"
              placeholder="Zoek project of topic…"
              autoFocus
              value={query}
              onChange={(e) => search(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault()
                  if (results.length === 1) {
                    topic(results[0]!.id)
                    search("")
                    close()
                  }
                }
              }}
            />
            <span className="people">
              {results.map((o) => (
                <button
                  type="button"
                  key={o.id}
                  aria-pressed={o.id === topicId}
                  onClick={() => {
                    topic(o.id)
                    search("")
                    close()
                  }}
                >
                  {o.label}
                </button>
              ))}
              {!results.length && "Geen resultaat"}
            </span>
          </>
        )}
      </Picker>
      <button
        className="primary"
        aria-label="Toevoegen"
        disabled={busy || !text.trim()}
      >
        ↵
      </button>
    </form>
  )
}

function Filter({ value, set }: { value: string; set: (s: string) => void }) {
  return (
    <input
      type="search"
      aria-label="Zoeken"
      placeholder="Zoek naam, project of tekst…"
      value={value}
      onChange={(e) => set(e.target.value)}
    />
  )
}
function pending(r: Row) {
  return r.item.kind === "action" && !r.item.completedAt
}
function due(r: Row) {
  return r.item.kind === "action" ? r.item.deadline : undefined
}
function Rows({ tools, list }: { tools: Tools; list: Row[] }) {
  const [limit, more] = useState(50)
  return (
    <>
      {list.slice(0, limit).map((row) => (
        <WorkRow key={row.entry.id} row={row} tools={tools} />
      ))}
      {list.length > limit && (
        <button onClick={() => more(limit + 50)}>
          Meer tonen ({list.length - limit})
        </button>
      )}
    </>
  )
}
function Register({ tools, mine }: { tools: Tools; mine: boolean }) {
  const [q, set] = useTabData(
    "olv2:" + tools.authorId + ":query:" + tools.screen,
    "",
  )
  const [added, notify] = useState(false)
  const [filter, choose] = useTabData(
    "olv2:" + tools.authorId + ":filter:" + tools.screen,
    "Open",
  )
  const list = useMemo(
    () => actions(tools.list, mine ? tools.authorId : undefined),
    [tools.list, tools.authorId, mine],
  )
  const date = today()
  const groups: Record<string, (r: Row) => boolean> = {
    Open: pending,
    "Te laat": (r) => pending(r) && !!due(r) && due(r)! < date,
    Vandaag: (r) => pending(r) && due(r) === date,
    "Zonder datum": (r) => pending(r) && !due(r),
    Afgerond: (r) => !pending(r),
  }
  const found = list.filter((r) =>
    r.search.includes(q.trim().toLocaleLowerCase("nl")),
  )
  const result = found.filter(groups[filter]!)
  const upcoming = Array.from(tools.w.meetings?.values() ?? [])
    .filter((m) => !m.finalText && m.date >= date)
    .sort((a, b) => a.date.localeCompare(b.date))
  return (
    <>
      <QuickEntry
        tools={tools}
        onAdded={() =>
          notify(!!q.trim() || !["Open", "Zonder datum"].includes(filter))
        }
      />
      {added && (
        <button
          className="notice"
          onClick={() => {
            choose("Open")
            set("")
            notify(false)
          }}
        >
          Actie toegevoegd · Toon alle open acties
        </button>
      )}
      <div className="work-filter">
        <div className="choices">
          {Object.entries(groups).map(([label, match]) => (
            <button
              key={label}
              aria-pressed={label === filter}
              onClick={() => choose(label)}
            >
              {label} {found.filter(match).length}
            </button>
          ))}
        </div>
        <Filter value={q} set={set} />
      </div>
      <Rows list={result} tools={tools} />
      {!result.length && <p className="empty">Geen acties in deze selectie.</p>}
      {mine && upcoming.length > 0 && (
        <>
          <h2 className="sub">Komend overleg</h2>
          {upcoming.map((m) => (
            <details key={m.id}>
              <summary>
                {m.date.split("-").reverse().join("/")} · {m.title}
              </summary>
              <pre>{meetingText(tools.w, m)}</pre>
            </details>
          ))}
        </>
      )}
    </>
  )
}
function Planning({ tools }: { tools: Tools }) {
  const [q, set] = useState("")
  const { w, commit } = tools
  const date = today()
  const rows = actions(tools.list).filter(
    (r) => pending(r) && r.search.includes(q.trim().toLocaleLowerCase("nl")),
  )
  const periods = Array.from(w.projects.values())
    .filter((p) => p.id !== w.inboxId)
    .sort((a, b) =>
      (w.periods?.get(a.id)?.start || "9999").localeCompare(
        w.periods?.get(b.id)?.start || "9999",
      ),
    )
  const ranges = periods.filter((p) =>
    (p.code + " " + p.title)
      .toLocaleLowerCase("nl")
      .includes(q.trim().toLocaleLowerCase("nl")),
  )
  return (
    <>
      <Filter value={q} set={set} />
      <h2 className="sub">Open acties op deadline</h2>
      {!rows.length && <p className="empty">Geen open acties.</p>}
      {(["Te laat", "Vandaag", "Later", "Zonder datum"] as const).map(
        (label) => {
          const group = rows.filter((r) => {
            const d = due(r)
            return (
              (!d
                ? "Zonder datum"
                : d < date
                  ? "Te laat"
                  : d === date
                    ? "Vandaag"
                    : "Later") === label
            )
          })
          return group.length ? (
            <section key={label}>
              <h3>
                {label} · {group.length}
              </h3>
              <Rows tools={tools} list={group} />
            </section>
          ) : null
        },
      )}
      {ranges.length > 0 && (
        <>
          <h2 className="sub">Projectperiodes</h2>
          {ranges.map((p) => {
            const period = w.periods?.get(p.id)
            return (
              <details className="period" key={p.id}>
                <summary>
                  <strong>
                    {p.code} · {p.title}
                  </strong>
                  <span>
                    {period
                      ? [period.start, period.end]
                          .map((d) =>
                            d ? d.split("-").reverse().join("/") : "…",
                          )
                          .join(" – ")
                      : "＋ Periode"}
                  </span>
                </summary>
                <form
                  className="line"
                  key={JSON.stringify(period)}
                  onSubmit={(e) => {
                    e.preventDefault()
                    const form = e.currentTarget
                    const d = new FormData(form)
                    void commit(
                      () =>
                        plan(w, p.id, {
                          start: String(d.get("start")),
                          end: String(d.get("end")),
                        }),
                      () => form.closest("details")?.removeAttribute("open"),
                    )
                  }}
                >
                  <label>
                    Start
                    <input
                      name="start"
                      type="date"
                      defaultValue={period?.start}
                    />
                  </label>
                  <label>
                    Einde
                    <input name="end" type="date" defaultValue={period?.end} />
                  </label>
                  <button className="primary" disabled={tools.busy}>
                    Bewaren
                  </button>
                </form>
              </details>
            )
          })}
        </>
      )}
    </>
  )
}
function People({ tools }: { tools: Tools }) {
  const [q, set] = useState("")
  const [editing, edit] = useState("")
  const { w, commit, authorId } = tools
  const counts = new Map<string, number>()
  for (const { item } of tools.list)
    if (item.kind === "action" && !item.completedAt)
      counts.set(item.ownerId, (counts.get(item.ownerId) ?? 0) + 1)
  const people = Array.from(w.people.values())
    .filter((p) =>
      p.name.toLocaleLowerCase("nl").includes(q.trim().toLocaleLowerCase("nl")),
    )
    .sort((a, b) => a.name.localeCompare(b.name, "nl"))
  return (
    <>
      <form
        className="line"
        onSubmit={(e) => {
          e.preventDefault()
          void commit(
            () => {
              const id = newId()
              return rename(addPerson(w, id, q), id, q)
            },
            () => set(""),
          )
        }}
      >
        <input
          aria-label="Naam"
          placeholder="Zoek of voeg een persoon toe…"
          value={q}
          onChange={(e) => set(e.target.value)}
        />
        <button className="primary" disabled={!q.trim() || tools.busy}>
          Toevoegen
        </button>
      </form>
      {people.map((p) =>
        editing === p.id ? (
          <form
            className="line"
            key={p.id}
            onSubmit={(e) => {
              e.preventDefault()
              const name = String(new FormData(e.currentTarget).get("name"))
              void commit(
                () => rename(w, p.id, name),
                () => edit(""),
              )
            }}
          >
            <input
              name="name"
              aria-label="Naam wijzigen"
              autoFocus
              defaultValue={p.name}
              onKeyDown={(e) => {
                if (e.key === "Escape") edit("")
              }}
            />
            <button>Bewaren</button>
            <button type="button" onClick={() => edit("")}>
              Annuleren
            </button>
          </form>
        ) : (
          <button
            className="person"
            key={p.id}
            title="Naam wijzigen"
            onClick={() => edit(p.id)}
          >
            {p.name}
            {p.id === authorId ? " · Mijn profiel" : ""}
            <small>{counts.get(p.id) ?? 0} open</small>
          </button>
        ),
      )}
    </>
  )
}
function Meetings({ tools }: { tools: Tools }) {
  const { w, busy, commit, list } = tools
  const { notes } = useContext(NotesContext)
  const [resume, remember] = useTabData(
    "olv2:" + tools.authorId + ":resume",
    "",
  )
  const [id, select] = useState(notes[resume]?.text ? resume : "")
  useLayoutEffect(() => {
    remember(id)
  }, [id, remember])
  const [q, set] = useState("")
  const [confirm, ask] = useState(false)
  const m = w.meetings?.get(id)
  const all = Array.from(w.meetings?.values() ?? []).sort((a, b) =>
    b.date.localeCompare(a.date),
  )
  if (!m)
    return (
      <>
        <form
          className="line meeting-create"
          onSubmit={(e) => {
            e.preventDefault()
            const inputs = new FormData(e.currentTarget)
            const id = newId()
            void commit(
              () =>
                storeMeeting(w, {
                  id,
                  title: String(inputs.get("title")),
                  date: String(inputs.get("date")),
                  selection: [],
                }),
              () => select(id),
            )
          }}
        >
          <input
            name="title"
            aria-label="Naam overleg"
            placeholder="Naam overleg"
            required
          />
          <input
            type="date"
            name="date"
            aria-label="Datum overleg"
            required
            defaultValue={today()}
          />
          <button className="primary" disabled={busy}>
            Aanmaken
          </button>
        </form>
        {all.map((item) => (
          <button
            key={item.id}
            className="person"
            onClick={() => select(item.id)}
          >
            {item.title}
            <small>
              {item.date.split("-").reverse().join("/")} ·{" "}
              {item.finalText
                ? "Definitief"
                : notes[item.id]?.text
                  ? "Concept · onvoltooide tekst"
                  : "Concept"}
            </small>
          </button>
        ))}
      </>
    )
  const selected = new Set(m.selection)
  const matches = list.filter(
    (r) =>
      !selected.has(r.entry.id) &&
      (r.item.kind !== "action" || pending(r)) &&
      r.search.includes(q.trim().toLocaleLowerCase("nl")),
  )
  const byId = new Map(list.map((r) => [r.entry.id, r]))
  const { points, followUp } = minutes(w, m.selection)
  function linked(id: string) {
    const row = byId.get(id)!
    return (
      <WorkRow
        key={id}
        tools={tools}
        row={row}
        remove={() =>
          void commit(
            () =>
              storeMeeting(w, {
                ...m!,
                selection: m!.selection.filter((x) => x !== id),
              }),
            () => {},
          )
        }
      />
    )
  }
  return (
    <div className="minutes">
      <button
        className="back"
        onClick={() => {
          select("")
          ask(false)
          set("")
        }}
      >
        ← Alle overleggen
      </button>
      <div className="line">
        <h2>{m.title}</h2>
        <small>
          {m.date.split("-").reverse().join("/")} ·{" "}
          {m.finalText ? "Definitief" : "Concept"}
        </small>
      </div>
      {!m.finalText && (
        <>
          <QuickEntry tools={tools} meeting={m} />
          <details className="add-existing">
            <summary>＋ Uit het journaal</summary>
            <Filter value={q} set={set} />
            <div className="matches">
              {matches.slice(0, 60).map((r) => (
                <button
                  disabled={busy}
                  key={r.entry.id}
                  onClick={() =>
                    void commit(
                      () =>
                        storeMeeting(w, {
                          ...m,
                          selection: [...m.selection, r.entry.id],
                        }),
                      () => set(""),
                    )
                  }
                >
                  <small>{r.source}</small>
                  {labels[r.item.kind]} · {r.item.text}
                </button>
              ))}
              {!matches.length && (
                <p className="empty">Geen andere bijdragen gevonden.</p>
              )}
              {matches.length > 60 && (
                <small>Verfijn je zoekopdracht voor meer resultaten.</small>
              )}
            </div>
          </details>
          <h2 className="sub">Agendapunten</h2>
          {points.map((p) => linked(p.id))}
          {!points.length && <p className="empty">Nog geen bespreekpunten.</p>}
          {followUp.length > 0 && (
            <h2 className="sub">Open acties per verantwoordelijke</h2>
          )}
          {followUp.map((group) => (
            <section key={group.actions[0]!.id}>
              <h3>{group.name}</h3>
              {group.actions.map((a) => linked(a.id))}
            </section>
          ))}
        </>
      )}
      {m.finalText ? (
        <pre>{m.finalText}</pre>
      ) : (
        <details>
          <summary>Verslag bekijken</summary>
          <pre>{meetingText(w, m)}</pre>
        </details>
      )}
      <div className="choices">
        <button className="outline" onClick={() => window.print()}>
          Afdrukken / PDF
        </button>
        {!m.finalText &&
          (!confirm ? (
            <button
              disabled={
                busy ||
                !!notes[m.id]?.text.trim() ||
                !(points.length || followUp.length)
              }
              title={
                notes[m.id]?.text.trim()
                  ? "Bewaar eerst je bijdrage"
                  : undefined
              }
              onClick={() => ask(true)}
            >
              Definitief maken
            </button>
          ) : (
            <>
              <span>Hierna staat het verslag vast.</span>
              <button
                className="primary"
                disabled={busy}
                onClick={() =>
                  void commit(
                    () => storeMeeting(w, m, true),
                    () => ask(false),
                  )
                }
              >
                Verslag vastleggen
              </button>
              <button onClick={() => ask(false)}>Annuleren</button>
            </>
          ))}
      </div>
      <pre className="print-only">{meetingText(w, m)}</pre>
    </div>
  )
}
export function Work({ screen, tools }: { screen: Screen; tools: Tools }) {
  return (
    <section className="work">
      <h1>{screen}</h1>
      {screen === "Overleg" ? (
        <Meetings tools={tools} />
      ) : screen === "Personen" ? (
        <People tools={tools} />
      ) : screen === "Planning" ? (
        <Planning tools={tools} />
      ) : (
        <Register tools={tools} mine={screen === "Mijn werk"} />
      )}
    </section>
  )
}
