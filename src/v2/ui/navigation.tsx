import { useState, useRef, useEffect } from "react"
import { Icon, type IconName } from "../../design-system/components/icon"
import type { Workspace } from "../domain/journal"
import type { Screen } from "./work"
import type { Row } from "../application/work"

const icons: Record<Screen, IconName> = {
  "Mijn werk": "dashboard",
  Projecten: "portfolio",
  Acties: "actions",
  Planning: "planning",
  Overleg: "meetings",
  Personen: "settings",
}
type Props = {
  w: Workspace
  list: Row[]
  busy: boolean
  active: Screen
  go: (s: Screen) => void
  open: (id: string, t?: string) => void
  create: () => void
  status: string
  recent: string[]
  favorites: string[]
}
export function Navigation({
  w,
  list,
  busy,
  active,
  go,
  open,
  create,
  status,
  recent,
  favorites,
}: Props) {
  const [collapsed, collapse] = useState(() => {
    try {
      return localStorage.getItem("olv2:rail") === "1"
    } catch {
      return false
    }
  })
  const [menu, show] = useState("")
  const [q, search] = useState("")
  const box = useRef<HTMLDivElement>(null)
  function close() {
    show("")
    search("")
  }
  function toggle(name: string) {
    if (menu === name) close()
    else {
      show(name)
      search("")
    }
  }
  useEffect(() => {
    function outside(e: Event) {
      if (!box.current?.contains(e.target as Node)) close()
    }
    function keys(e: KeyboardEvent) {
      if (e.key === "Escape") close()
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        show("Zoeken")
      }
    }
    document.addEventListener("pointerdown", outside)
    document.addEventListener("focusin", outside)
    document.addEventListener("keydown", keys)
    return () => {
      document.removeEventListener("pointerdown", outside)
      document.removeEventListener("focusin", outside)
      document.removeEventListener("keydown", keys)
    }
  }, [])
  function link(label: Screen, extra = false) {
    return (
      <button
        key={label}
        type="button"
        className={extra ? "extra" : ""}
        title={label}
        aria-label={label}
        aria-current={active === label ? "page" : undefined}
        disabled={busy}
        onClick={() => {
          close()
          go(label)
        }}
      >
        {label === "Personen" ? (
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            aria-hidden="true"
          >
            <circle cx="12" cy="7" r="4" />
            <path d="M4 21a8 8 0 0 1 16 0" />
          </svg>
        ) : (
          <Icon name={icons[label]} />
        )}
        <span>{label}</span>
      </button>
    )
  }
  const railLabel = collapsed ? "Navigatie uitklappen" : "Navigatie inklappen"
  const byId = (ids: string[]) =>
    ids.flatMap((id) => {
      const p = w.projects.get(id)
      return p
        ? [
            <button
              key={id}
              disabled={busy}
              onClick={() => {
                close()
                open(id)
              }}
            >
              {p.code} · {p.title}
            </button>,
          ]
        : []
    })
  const query = q.toLowerCase().trim()
  const results: { p: string; t?: string; name: string }[] = []
  if (menu === "Zoeken" && query) {
    for (const p of w.projects.values())
      if (
        [p.code, p.title, p.location, w.chapters.get(p.chapterId)]
          .join(" ")
          .toLowerCase()
          .includes(query)
      )
        results.push({ p: p.id, name: p.code + " · " + p.title })
    for (const t of w.topics.values())
      if ((t.code + " " + t.title).toLowerCase().includes(query))
        results.push({
          p: t.projectId,
          t: t.id,
          name:
            w.projects.get(t.projectId)!.title + " › " + t.code + " " + t.title,
        })
    for (const r of list)
      if (r.search.includes(query))
        results.push({
          p: r.project.id,
          t: r.topic.id,
          name: r.source + " · " + r.item.text.slice(0, 95),
        })
  }
  const links = (
    <>
      <strong>Favorieten</strong>
      {favorites.length ? (
        byId(favorites)
      ) : (
        <small>Gebruik de ster bij de projectnaam.</small>
      )}
      <strong>Recent geopend</strong>
      {byId(recent.filter((id) => !favorites.includes(id)))}
    </>
  )
  return (
    <div ref={box} className={"navigation" + (collapsed ? " compact" : "")}>
      <nav aria-label="Werkruimtes">
        <button
          className="fold-nav"
          title={railLabel}
          aria-label={railLabel}
          onClick={() => {
            collapse(!collapsed)
            try {
              localStorage.setItem("olv2:rail", collapsed ? "0" : "1")
            } catch {
              /* session only */
            }
          }}
        >
          <Icon name="panel" />
          <span>Werkruimtes</span>
        </button>
        {link("Mijn werk")}
        {link("Projecten")}
        {link("Acties")}
        {link("Planning", true)}
        {link("Overleg")}
        {link("Personen", true)}
        <button
          className="extra saved"
          title="Favorieten en recent"
          aria-label="Favorieten en recent"
          aria-expanded={menu === "Favorieten"}
          onClick={() => toggle("Favorieten")}
        >
          <Icon name="recent" />
          <span>Favorieten</span>
        </button>
        <button
          className="more"
          aria-label="Meer"
          aria-current={
            active === "Planning" || active === "Personen" ? "page" : undefined
          }
          aria-expanded={menu === "Meer"}
          onClick={() => toggle("Meer")}
        >
          <Icon name="sliders" />
          <span>Meer</span>
        </button>
        {menu === "Meer" && (
          <div className="popover mobile-menu">
            {link("Planning")}
            {link("Personen")}
            {links}
          </div>
        )}
      </nav>
      <header>
        <b>OLV</b>
        <button
          aria-label="Globaal zoeken"
          title="Zoeken (Ctrl+K)"
          onClick={() => toggle("Zoeken")}
        >
          <Icon name="search" />
          <span>Zoeken</span>
        </button>
        <button aria-label="Nieuw" onClick={() => toggle("Nieuw")}>
          <Icon name="plus" />
          Nieuw
        </button>
        <small role="status">{status}</small>
      </header>
      {menu && menu !== "Meer" && (
        <div className="popover" role="region" aria-label={menu}>
          {menu === "Nieuw" ? (
            <>
              {(["Projecten", "Acties", "Overleg", "Personen"] as const).map(
                (target, i) => (
                  <button
                    key={target}
                    disabled={busy}
                    onClick={() => {
                      close()
                      if (target === "Projecten") {
                        create()
                        return
                      }
                      go(target)
                      requestAnimationFrame(() => {
                        if (target === "Overleg")
                          document
                            .querySelector<HTMLButtonElement>(".minutes .back")
                            ?.click()
                        requestAnimationFrame(() =>
                          document
                            .querySelector<HTMLInputElement>(
                              "main .quick-entry textarea,main .meeting-create input,main input[aria-label=Naam]",
                            )
                            ?.focus(),
                        )
                      })
                    }}
                  >
                    {["Project", "Actie", "Overleg", "Persoon"][i]}
                  </button>
                ),
              )}
            </>
          ) : menu === "Favorieten" ? (
            links
          ) : (
            <>
              <input
                type="search"
                autoFocus
                aria-label="Zoek in OLV"
                placeholder="Project, topic, bijdrage of eigenaar…"
                value={q}
                onChange={(e) => search(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && results[0]) {
                    close()
                    open(results[0].p, results[0].t)
                  }
                }}
              />
              {query ? (
                results.length ? (
                  results.slice(0, 35).map((r, i) => (
                    <button
                      key={i}
                      disabled={busy}
                      onClick={() => {
                        close()
                        open(r.p, r.t)
                      }}
                    >
                      {r.name}
                    </button>
                  ))
                ) : (
                  <small>Geen resultaten</small>
                )
              ) : (
                links
              )}
            </>
          )}
        </div>
      )}
    </div>
  )
}
