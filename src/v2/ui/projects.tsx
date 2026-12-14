import { useEffect, useMemo, useRef, useState, type FormEvent } from "react"
import { current, write, type Project, type Workspace } from "../domain/journal"
import { capture } from "../application/workspace"
import { saveProject, suggestCode } from "../application/projects"
import { newId, type Session } from "../infrastructure/local"

function ProjectForm({
  w,
  project,
  onSave,
  onCancel,
  busy,
}: {
  w: Workspace
  project: Project | undefined
  onSave: (input: FormData) => void
  onCancel: () => void
  busy: boolean
}) {
  const [code, setCode] = useState(() => project?.code ?? suggestCode(w))
  const [chapter, setChapter] = useState(
    () =>
      w.chapters.get((project ?? w.projects.get(w.inboxId)!).chapterId) ?? "",
  )
  return (
    <form
      className="editor"
      aria-label={project ? "Project bewerken" : "Nieuw project"}
      onKeyDown={(e) => {
        if (e.key === "Escape" && !busy) onCancel()
      }}
      onSubmit={(e) => {
        e.preventDefault()
        onSave(new FormData(e.currentTarget))
      }}
    >
      <div className="line">
        <input
          className="title"
          autoFocus
          aria-label="Projectnaam"
          name="title"
          defaultValue={project?.title}
          placeholder="Projectnaam"
          required
          autoComplete="off"
        />
        <button className="primary" disabled={busy}>
          {project ? "Bewaren" : "Aanmaken"}
        </button>
      </div>
      <div className="secondary">
        <details open={!!project}>
          <summary>
            {project ? "Projectgegevens" : "Meer opties"}{" "}
            <span>
              {!project && [code, chapter].filter(Boolean).join(" · ")}
            </span>
          </summary>
          <div className="fields">
            <label>
              Projectcode
              <input
                name="code"
                value={code}
                onChange={(event) => setCode(event.target.value)}
              />
            </label>
            <label>
              Hoofdstuk
              <input
                name="chapter"
                list="chapters"
                placeholder="Kies of typ een nieuw hoofdstuk"
                value={chapter}
                onChange={(event) => setChapter(event.target.value)}
                onFocus={(e) => e.target.select()}
              />
            </label>
            <datalist id="chapters">
              {Array.from(w.chapters, ([id, title]) => (
                <option key={id} value={title} />
              ))}
            </datalist>
            <label>
              Locatie
              <input
                name="location"
                defaultValue={project?.location}
                placeholder="Gebouw of afdeling"
              />
            </label>
          </div>
        </details>
        <button
          className="cancel"
          type="button"
          disabled={busy}
          onClick={onCancel}
        >
          Annuleren
        </button>
      </div>
    </form>
  )
}

export function Projects({
  session,
  save,
}: {
  session: Session
  save: (s: Session) => Promise<Session>
}) {
  const [data, setData] = useState(session)
  const w = data.workspace
  const [id, select] = useState<string>()
  const project = id ? w.projects.get(id) : undefined
  const [editor, edit] = useState(w.projects.size === 1)
  const [query, search] = useState("")
  const [busy, saving] = useState(false)
  const lock = useRef(false)
  const [error, warn] = useState("")
  const [drafts, draft] = useState<Record<string, string>>({})
  const [editing, revise] = useState<string>()
  const field = useRef<HTMLTextAreaElement>(null)
  const createButton = useRef<HTMLButtonElement>(null)
  const projects = useMemo(
    () =>
      Array.from(w.projects.values())
        .reverse()
        .filter((p) =>
          [p.code, p.title, p.location, w.chapters.get(p.chapterId)]
            .join(" ")
            .toLowerCase()
            .includes(query.trim().toLowerCase()),
        ),
    [w, query],
  )
  const entries = useMemo(
    () =>
      Array.from(w.entries.values())
        .reverse()
        .filter((e) => current(e).topicId === project?.generalTopicId),
    [w, project],
  )
  async function commit(change: () => Workspace, done: () => void) {
    if (lock.current) return
    lock.current = true
    saving(true)
    warn("")
    try {
      const saved = await save({ ...data, workspace: change() })
      setData(saved)
      done()
    } catch (e) {
      warn(e instanceof Error ? e.message : "Opslaan mislukt. Probeer opnieuw.")
    } finally {
      lock.current = false
      saving(false)
    }
  }
  function open(next?: string) {
    if (lock.current) return
    edit(false)
    select(next)
    revise(undefined)
    warn("")
  }
  function submit(input: FormData) {
    const value = (key: string) => String(input.get(key) ?? "")
    let next: string
    void commit(
      () => {
        const result = saveProject(
          w,
          {
            title: value("title"),
            code: value("code"),
            chapter: value("chapter"),
            location: value("location"),
          },
          newId,
          id,
        )
        next = result.project.id
        return result.workspace
      },
      () => {
        edit(false)
        select(next)
        requestAnimationFrame(() => field.current?.focus())
      },
    )
  }
  const draftKey = editing ?? id ?? ""
  const text =
    drafts[draftKey] ?? (editing ? current(w.entries.get(editing)!).text : "")
  const unsaved = Object.values(drafts).some((t) => t.trim())
  useEffect(() => {
    if (!unsaved) return
    function protect(e: BeforeUnloadEvent) {
      e.preventDefault()
      e.returnValue = true
    }
    window.addEventListener("beforeunload", protect)
    return () => window.removeEventListener("beforeunload", protect)
  }, [unsaved])
  function post(event: FormEvent) {
    event.preventDefault()
    if (editor || !project || !text.trim()) return
    const change = { at: new Date().toISOString(), authorId: data.authorId }
    void commit(
      () => {
        if (editing) {
          const entry = w.entries.get(editing)!
          return write(
            w,
            editing,
            { ...current(entry), ...change, text },
            entry.history.length,
          )
        }
        return capture(w, {
          ...change,
          projectId: project.id,
          id: newId(),
          content: { kind: "update", text },
        })
      },
      () => {
        draft((old) => {
          const copy = { ...old }
          delete copy[draftKey]
          return copy
        })
        revise(undefined)
        requestAnimationFrame(() => field.current?.focus())
      },
    )
  }
  return (
    <>
      <header>
        <div className="brand">
          <b>OLV</b> Projectopvolging <span>v2 · Proefversie</span>
        </div>
        <small role="status">
          {busy
            ? "Bewaren…"
            : unsaved
              ? "Concept"
              : data.version
                ? "Lokaal bewaard"
                : "Lokale test"}
        </small>
      </header>
      <main>
        {project ? (
          <>
            <button className="back" onClick={() => open()} disabled={busy}>
              ← Projecten
            </button>
            <div className="bar">
              <h1>
                <span>{project.code}</span> {project.title}
              </h1>
              {!editor && id !== w.inboxId && (
                <button
                  className="outline"
                  disabled={busy}
                  onClick={() => {
                    warn("")
                    edit(true)
                  }}
                >
                  Bewerken
                </button>
              )}
            </div>
            <p className="meta">
              {[w.chapters.get(project.chapterId), project.location]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </>
        ) : (
          <div className="bar">
            <h1>
              Projecten <span>{w.projects.size}</span>
            </h1>
            {!editor && (
              <button
                ref={createButton}
                className="primary"
                onClick={() => {
                  warn("")
                  edit(true)
                }}
              >
                ＋ Project
              </button>
            )}
          </div>
        )}
        {editor && (
          <ProjectForm
            key={id ?? "new"}
            project={project}
            w={w}
            busy={busy}
            onSave={submit}
            onCancel={() => {
              edit(false)
              warn("")
              requestAnimationFrame(() => createButton.current?.focus())
            }}
          />
        )}
        {error && <p role="alert">{error}</p>}
        {project ? (
          <section>
            <div className="section">
              <h2>Journaal</h2>
              <span>000 · Algemeen</span>
            </div>
            <form onSubmit={post} className="compose">
              <textarea
                ref={field}
                rows={2}
                aria-label="Update"
                placeholder="Schrijf een update…"
                value={text}
                readOnly={busy || editor}
                onChange={(e) =>
                  draft({ ...drafts, [draftKey]: e.target.value })
                }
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
              <div className="line">
                {editing && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      draft((old) => {
                        const next = { ...old }
                        delete next[editing]
                        return next
                      })
                      revise(undefined)
                    }}
                  >
                    Annuleren
                  </button>
                )}
                <button
                  disabled={busy || !text.trim() || editor}
                  className="primary"
                >
                  {editing ? "Bewaren" : "Toevoegen"}
                </button>
              </div>
            </form>
            {entries.map((entry) => {
              const item = current(entry)
              return (
                <article key={entry.id}>
                  <time dateTime={item.at}>
                    {new Date(item.at).toLocaleString("nl-BE", {
                      day: "2-digit",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </time>
                  <div>{item.text}</div>
                  <button
                    disabled={busy || editor}
                    onClick={() => {
                      revise(entry.id)
                      field.current?.focus()
                    }}
                  >
                    Wijzig
                  </button>
                </article>
              )
            })}
          </section>
        ) : (
          <>
            {w.projects.size > 5 && (
              <input
                type="search"
                aria-label="Projecten zoeken"
                placeholder="Zoek op naam, code of locatie…"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
            )}
            <div className="grid head">
              <span>Code</span>
              <span>Project</span>
              <span>Hoofdstuk</span>
              <span>Locatie</span>
            </div>
            {projects.map((p) => (
              <button
                key={p.id}
                className="grid row"
                disabled={busy}
                onClick={() => open(p.id)}
              >
                <span>{p.code}</span>
                <strong>{p.title}</strong>
                <span>
                  {w.chapters.get(p.chapterId)}
                  {p.location && (
                    <span className="mobile-location"> · {p.location}</span>
                  )}
                </span>
                <span>{p.location ?? "—"}</span>
              </button>
            ))}
            {!projects.length && <p>Geen projecten gevonden.</p>}
          </>
        )}
        <footer>Alleen in deze browser · Gebruik testgegevens</footer>
      </main>
    </>
  )
}
