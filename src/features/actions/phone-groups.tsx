import { useState, type ReactNode } from "react"
import { Link, useLocation } from "react-router-dom"
import { Icon } from "../../design-system/components/icon"
import type { groupRows, ViewMode } from "./action-groups"
import "./phone-groups.css"

type Groups = ReturnType<typeof groupRows>
export function PhoneGroups({
  groups,
  view,
  children,
  tools,
}: {
  groups: Groups
  view: ViewMode
  children: (group: Groups[number]) => ReactNode
  tools?: ReactNode
}) {
  const location = useLocation()
  const [folded, setFolded] = useState(new Set<string>())
  const allFolded = groups.every((g) => folded.has(g.id))
  return (
    <div className="phone-groups">
      <div className="phone-tools">
        <button
          onClick={() =>
            setFolded(new Set(allFolded ? [] : groups.map((g) => g.id)))
          }
        >
          {allFolded ? "Alles uitklappen" : "Alles inklappen"}
        </button>
        {tools}
      </div>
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
