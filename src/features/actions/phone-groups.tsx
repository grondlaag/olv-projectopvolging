import { useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { Link, useLocation } from "react-router-dom"
import { Icon } from "../../design-system/components/icon"
import { groupRows, type ViewMode } from "./action-groups"
import "./phone-groups.css"

const modes = {
  project: "Per project",
  deadline: "Deadline",
  priority: "Prioriteit",
  eigenaar: "Eigenaar",
}
type Group = ReturnType<typeof groupRows>[number]
export function PhoneGroups({
  items,
  view,
  changeView,
  personal,
  collapsed,
  returnId,
  scopes,
  chips,
  children,
}: {
  items: Group["actions"]
  view: ViewMode
  changeView: (view: ViewMode) => void
  personal: boolean
  collapsed: boolean
  returnId: string | undefined
  scopes: ReactNode
  chips: ReactNode
  children: (group: Group) => ReactNode
}) {
  const location = useLocation()
  const ref = useRef<HTMLDivElement>(null)
  const groups = useMemo(
    () => (view === "list" ? [] : groupRows(items, view)),
    [items, view],
  )
  const [folded, setFolded] = useState(
    () =>
      new Set(
        collapsed
          ? groups
              .filter(
                (g) =>
                  !returnId || !g.actions.some((i) => i.action.id === returnId),
              )
              .map((g) => g.id)
          : [],
      ),
  )
  const allFolded = groups.every((g) => folded.has(g.id))
  useEffect(() => {
    // A changed scope or grouping starts at the first result. Returning
    // from a source instead restores focus on the original action.
    if (!returnId && window.scrollY) window.scrollTo(0, 0)
    const list = ref.current!
    const toolbar = list.querySelector<HTMLElement>(".phone-toolbar")!
    const observer = new ResizeObserver(() =>
      list.style.setProperty("--tools-height", toolbar.offsetHeight + "px"),
    )
    observer.observe(toolbar)
    let last = window.scrollY
    function scroll() {
      const y = Math.max(0, window.scrollY)
      if (y > toolbar.offsetHeight && Math.abs(y - last) < 10) return
      list.toggleAttribute("data-compact", y > toolbar.offsetHeight && y > last)
      last = y
    }
    window.addEventListener("scroll", scroll, { passive: true })
    return () => {
      observer.disconnect()
      window.removeEventListener("scroll", scroll)
    }
  }, [returnId])
  const foldLabel = allFolded ? "Alles uitklappen" : "Alles inklappen"
  return (
    <div className="phone-groups" ref={ref}>
      <div className="phone-toolbar">
        <div
          className="phone-scopes"
          role="group"
          aria-label={personal ? "Persoonlijke selectie" : "Snelle selecties"}
        >
          {scopes}
        </div>
        <div className="phone-modes" role="group" aria-label="Groeperen">
          {(Object.keys(modes) as (keyof typeof modes)[])
            .filter((mode) => !personal || mode !== "eigenaar")
            .map((mode) => (
              <button
                key={mode}
                aria-pressed={view === mode}
                onClick={() => changeView(mode)}
              >
                {modes[mode]}
              </button>
            ))}
          {view === "list" ? (
            <button aria-pressed="true" onClick={() => changeView("list")}>
              Lijst
            </button>
          ) : (
            <button
              className="phone-fold"
              aria-label={foldLabel}
              title={foldLabel}
              disabled={!groups.length}
              onClick={() =>
                setFolded(new Set(allFolded ? [] : groups.map((g) => g.id)))
              }
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path
                  d={
                    allFolded
                      ? "M7 8l5-5 5 5M7 16l5 5 5-5"
                      : "M7 4l5 5 5-5M7 20l5-5 5 5"
                  }
                />
              </svg>
            </button>
          )}
        </div>
      </div>
      <div className="phone-chips">{chips}</div>
      {view === "list" && (
        <div className="phone-group">
          {children({ id: "list", title: "Lijst", actions: items })}
        </div>
      )}
      {groups.map((group) => {
        const open = !folded.has(group.id)
        const project =
          view === "project" ? group.actions[0]?.project : undefined
        return (
          <section key={group.id} className="phone-group">
            <div className="phone-group-head">
              <h2>
                <button
                  aria-expanded={open}
                  onClick={() => {
                    const next = new Set(folded)
                    if (!next.delete(group.id)) next.add(group.id)
                    setFolded(next)
                  }}
                >
                  <span aria-hidden="true" className="phone-caret" />
                  <span>{group.title}</span>
                  <b>{group.actions.length}</b>
                </button>
              </h2>
              {project && (
                <>
                  <Link
                    aria-label={"Open project " + project.code}
                    to={"/projects/" + project.id}
                  >
                    <Icon name="portfolio" />
                  </Link>
                  <Link
                    aria-label={"Actie toevoegen aan " + project.code}
                    to={
                      "/actions?" +
                      new URLSearchParams({
                        nieuw: "1",
                        objectType: "Project",
                        objectId: project.id,
                        returnTo: location.pathname + location.search,
                      })
                    }
                  >
                    <Icon name="plus" />
                  </Link>
                </>
              )}
            </div>
            {open && children(group)}
          </section>
        )
      })}
    </div>
  )
}
