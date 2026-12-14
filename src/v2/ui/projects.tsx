import { Navigation } from "./navigation"
import { Details, Inspect, Inspector } from "./inspector"
import { NotesContext, useNotes, useTabData } from "./drafts"
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { type Project, type Workspace } from "../domain/journal"
import { Work, type Screen } from "./work"
import { rows } from "../application/work"
import { Journal, type Drafts } from "./journal"
import { indexTopics } from "../application/topics"
import { PortfolioRow } from "./portfolio-row"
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
  const [screen, navigate] = useState<Screen>("Projecten")
  const list = useMemo(() => rows(w), [w])
  const [id, select] = useState<string>()
  const project = id ? w.projects.get(id) : undefined
  const [editor, edit] = useState(w.projects.size === 1)
  const [query, search] = useState("")
  const [busy, saving] = useState(false)
  const lock = useRef(false)
  const [error, warn] = useState("")
  const [destination, setDestination] = useState<string>()
  const scope = "olv2:" + data.authorId
  const [drafts, draft, failed] = useTabData<Drafts>(scope + ":journal", {})
  const notes = useNotes(scope)
  const [detail, inspect] = useState("")
  const [recent, remember] = useTabData<string[]>(scope + ":recent", [])
  const [favorites, star] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(scope + ":favorites") ?? "[]")
    } catch {
      return []
    }
  })
  const [expanded, expand] = useState<string[]>([])
  const positions = useRef(new Map<string, number>())
  const locationKey = id ?? screen
  const rememberPosition = () =>
    positions.current.set(locationKey, window.scrollY)
  const [jump, setJump] = useState(0)
  useLayoutEffect(() => {
    if (editor) return
    if (id && destination) {
      document
        .getElementById("topic-" + destination)
        ?.scrollIntoView({ block: "start" })
    } else window.scrollTo(0, id ? 0 : (positions.current.get(screen) ?? 0))
  }, [id, screen, destination, editor, jump])
  function favorite(key: string) {
    const next = favorites.includes(key)
      ? favorites.filter((x) => x !== key)
      : [key, ...favorites]
    star(next)
    try {
      localStorage.setItem(scope + ":favorites", JSON.stringify(next))
    } catch {
      warn("Favorieten blijven enkel tijdens deze sessie beschikbaar.")
    }
  }
  function go(label: Screen) {
    if (lock.current) return
    rememberPosition()
    inspect("")
    select(undefined)
    setDestination(undefined)
    warn("")
    navigate(label)
    edit(label === "Projecten" && w.projects.size === 1)
  }

  const topics = useMemo(() => indexTopics(w), [w])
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
  function open(next?: string, topic?: string) {
    if (lock.current) return
    rememberPosition()
    inspect("")
    if (next)
      remember((old) => [next, ...old.filter((x) => x !== next)].slice(0, 8))
    setJump((n) => n + 1)
    edit(false)
    select(next)
    setDestination(topic)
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
        if (!id) rememberPosition()
        inspect("")
        edit(false)
        select(next)
        setDestination(undefined)
      },
    )
  }
  const unsaved = [
    ...Object.values(drafts),
    ...Object.values(notes.notes),
  ].some((t) => t.text.trim())
  const tools = { w, busy, authorId: data.authorId, open, commit, list, screen }

  useEffect(() => {
    if (!unsaved) return
    function protect(e: BeforeUnloadEvent) {
      e.preventDefault()
      e.returnValue = true
    }
    window.addEventListener("beforeunload", protect)
    return () => window.removeEventListener("beforeunload", protect)
  }, [unsaved])
  return (
    <NotesContext.Provider value={notes}>
      <Inspect.Provider value={inspect}>
        <div className={"shell" + (detail ? " has-detail" : "")}>
          <Navigation
            w={w}
            busy={busy}
            list={list}
            active={project ? "Projecten" : screen}
            open={open}
            go={go}
            recent={recent}
            favorites={favorites}
            create={() => {
              go("Projecten")
              edit(true)
              window.scrollTo(0, 0)
            }}
            status={
              busy
                ? "Bewaren…"
                : unsaved
                  ? "Concept"
                  : data.version
                    ? "Lokaal bewaard"
                    : "Lokale test"
            }
          />
          <main>
            {(failed || notes.failed) && (
              <p role="alert">
                Concepten blijven alleen op deze pagina. Kopieer de tekst vóór
                herladen.
              </p>
            )}
            {error && <p role="alert">{error}</p>}
            {screen !== "Projecten" && (
              <div hidden={!!project}>
                <Work screen={screen} key={screen} tools={tools} />
              </div>
            )}
            {(screen === "Projecten" || project) && (
              <>
                {project ? (
                  <>
                    <div className="project-title">
                      <button
                        className="back"
                        onClick={() => open()}
                        disabled={busy}
                      >
                        ← {screen}
                      </button>
                      <div className="bar">
                        <h1>
                          <span>{project.code}</span> {project.title}
                        </h1>
                        <button
                          className="star"
                          aria-label="Favoriet project"
                          aria-pressed={favorites.includes(project.id)}
                          onClick={() => favorite(project.id)}
                        >
                          {favorites.includes(project.id) ? "★" : "☆"}
                        </button>
                        <Details id={project.id} name={project.title} />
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
                    </div>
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

                {project ? (
                  <Journal
                    key={project.id + jump}
                    w={w}
                    topics={topics.get(project.id) ?? []}
                    initial={destination ?? project.generalTopicId}
                    authorId={data.authorId}
                    busy={busy || editor}
                    commit={commit}
                    drafts={drafts}
                    setDraft={(key, content) =>
                      draft((old) => {
                        const next = { ...old }
                        if (content) next[key] = content
                        else delete next[key]
                        return next
                      })
                    }
                  />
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
                      <PortfolioRow
                        key={p.id}
                        p={p}
                        expanded={expanded.includes(p.id)}
                        toggle={(value) =>
                          expand((old) =>
                            value
                              ? [...old, p.id]
                              : old.filter((x) => x !== p.id),
                          )
                        }
                        topics={topics.get(p.id) ?? []}
                        chapter={w.chapters.get(p.chapterId) ?? ""}
                        busy={busy}
                        open={(topic) => open(p.id, topic)}
                      />
                    ))}
                    {!projects.length && <p>Geen projecten gevonden.</p>}
                  </>
                )}
              </>
            )}
            <footer>Alleen in deze browser · Gebruik testgegevens</footer>
          </main>
          {detail && (
            <Inspector tools={tools} id={detail} close={() => inspect("")} />
          )}
        </div>
      </Inspect.Provider>
    </NotesContext.Provider>
  )
}
