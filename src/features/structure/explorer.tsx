import { useRef, useState, useMemo, useEffect, type DragEvent } from "react"
import { useNavigate } from "react-router-dom"
import { useAppStore } from "../../app/state/app-store"
import {
  editGroup,
  moveNode,
  groupParent,
  groupsOf,
  retireGroup,
} from "../../application/services/group-tree"
import type { NormalizedDomainState as State } from "../../application/services"
import type { PortfolioProjectRow } from "../../application/queries/portfolio-query"
import type { UUID } from "../../domain"
import "./explorer.css"

type Item = {
  id: UUID
  parent: UUID | null
  code: string
  title: string
  project: boolean
  order: number
  count: number
  actions: number
  late: number
  owner: string
  status: string
}
type Position = Item & { x: number; y: number; depth: number; branch: boolean }
function model(state: State, rows: readonly PortfolioProjectRow[]) {
  const items = new Map<UUID, Item>()
  const children = new Map<UUID | null, Item[]>()
  function add(item: Item) {
    items.set(item.id, item)
    if (!children.has(item.parent)) children.set(item.parent, [])
    children.get(item.parent)!.push(item)
  }
  const groups = groupsOf(state.records)
  const general = state.records.chapters.find((g) => g.code === "H-000")?.id
  for (const g of groups.values())
    if (g.audit.active && g.id !== general) {
      const parent = groupParent(g)
      add({
        id: g.id,
        parent: parent === general ? null : parent,
        title: g.title,
        code: g.code,
        order: g.order,
        project: false,
        count: 0,
        actions: 0,
        late: 0,
        status: "",
        owner: "",
      })
    }
  for (const list of children.values()) list.sort((a, b) => a.order - b.order)
  for (const r of rows) {
    const p = r.project
    const parent = p.clusterId ?? p.chapterId
    add({
      id: p.id,
      parent: items.has(parent) ? parent : null,
      title: p.title,
      code: p.code,
      order: 0,
      project: true,
      count: 1,
      actions: r.openActionCount,
      late: r.overdueActionCount,
      status: p.status,
      owner: r.coordinator?.displayName ?? "Niet toegewezen",
    })
    let group = items.get(parent)
    for (let i = 0; group && i < 6; i++) {
      group.count++
      group.late += r.overdueActionCount
      group.actions += r.openActionCount
      group = group.parent ? items.get(group.parent) : undefined
    }
  }
  return { items, children }
}
function layout(
  children: Map<UUID | null, Item[]>,
  fold: Set<UUID>,
  vertical: boolean,
  root: UUID | null,
) {
  const result: Position[] = []
  let leaf = 0
  function visit(item: Item, depth: number): number {
    const branch = !!children.get(item.id)?.length
    const node = { ...item, depth, x: 0, y: 0, branch }
    result.push(node)
    const slots = fold.has(item.id)
      ? []
      : (children.get(item.id) ?? []).map((child) => visit(child, depth + 1))
    const slot = slots.length
      ? (slots[0]! + slots[slots.length - 1]!) / 2
      : leaf++
    node.x = 30 + (vertical ? slot * 244 : depth * 278)
    node.y = 30 + (vertical ? depth * 136 : slot * 102)
    return slot
  }
  for (const item of children.get(root) ?? []) visit(item, 0)
  return result
}
export function StructureExplorer({
  rows,
  initialGraph = false,
  table,
}: {
  rows: readonly PortfolioProjectRow[]
  initialGraph?: boolean
  table?: () => void
}) {
  const state = useAppStore((s) => s.session!.state)
  const replace = useAppStore((s) => s.replaceDomainState)
  const navigate = useNavigate()
  const [graph, setGraph] = useState(initialGraph)
  const [vertical, setVertical] = useState(false)
  const [zoom, setZoom] = useState(1)
  const [fold, setFold] = useState(new Set<UUID>())
  const [query, setQuery] = useState("")
  const [selected, select] = useState<UUID>()
  const [focus, setFocus] = useState<UUID | null>(null)
  const [edit, setEdit] = useState<{
    id?: UUID
    parent: UUID | null
    name: string
    code: string
  }>()
  const [error, setError] = useState("")
  const [destination, setDestination] = useState<UUID | null>(null)
  const [layer, setLayer] = useState("Structuur")
  const [undo, setUndo] = useState<{ previous: State; next: State }>()
  const viewport = useRef<HTMLDivElement>(null)
  const { items, children } = useMemo(() => model(state, rows), [state, rows])
  const active = selected && items.get(selected)
  const root = focus && items.has(focus) ? focus : null
  const nodes = useMemo(
    () => layout(children, fold, vertical, root),
    [children, fold, vertical, root],
  )
  const positions = new Map(nodes.map((n) => [n.id, n]))
  const width = Math.max(300, ...nodes.map((n) => n.x + 250))
  const height = Math.max(140, ...nodes.map((n) => n.y + 110))
  function change(run: () => State) {
    try {
      const next = run()
      replace(next)
      setUndo({ previous: state, next })
      setError("")
      setEdit(undefined)
      return true
    } catch (e) {
      setError(e instanceof Error ? e.message : "Wijziging mislukt.")
      return false
    }
  }
  function toggle(id: UUID) {
    const next = new Set(fold)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setFold(next)
  }
  function pick(item: Item) {
    select(item.id)
    setDestination(item.parent)
    setError("")
    setEdit(undefined)
  }
  function start(parent: UUID | null, item?: Item) {
    setError("")
    setEdit(
      item
        ? { parent, id: item.id, name: item.title, code: item.code }
        : { parent, name: "", code: "" },
    )
  }
  function drop(event: DragEvent, parent: UUID | null, before?: UUID) {
    event.preventDefault()
    event.stopPropagation()
    event.currentTarget.classList.remove("drop-here")
    const id = event.dataTransfer.getData("application/x-olv") as UUID
    if (!items.has(id) || before === id) return
    if (change(() => moveNode(state, id, parent, before))) {
      setDestination(parent)
      setFold(new Set())
      select(id)
    }
  }
  function fit() {
    const el = viewport.current
    if (el) {
      setZoom(Math.min(1.25, el.clientWidth / width, el.clientHeight / height))
      el.scrollTo(0, 0)
    }
  }
  function search() {
    const term = query.trim().toLowerCase()
    const hits = [...items.values()].filter((n) =>
      (n.code + " " + n.title).toLowerCase().includes(term),
    )
    const item =
      hits[(hits.findIndex((n) => n.id === selected) + 1) % hits.length]
    if (!item) {
      setError("Geen resultaten binnen de selectie.")
      return
    }
    setFocus(null)
    setFold(new Set())
    pick(item)
    requestAnimationFrame(() =>
      viewport.current
        ?.querySelector('[data-node="' + item.id + '"]')
        ?.scrollIntoView({ block: "center", inline: "center" }),
    )
  }
  useEffect(() => {
    const el = viewport.current
    if (!graph || !el) return
    function wheel(e: WheelEvent) {
      if (!el) return
      e.preventDefault()
      const box = el.getBoundingClientRect()
      const x = e.clientX - box.left,
        y = e.clientY - box.top
      const next = Math.min(
        2,
        Math.max(0.08, zoom * Math.exp(-e.deltaY * 0.0015)),
      )
      const left = ((el.scrollLeft + x) * next) / zoom - x,
        top = ((el.scrollTop + y) * next) / zoom - y
      setZoom(next)
      requestAnimationFrame(() => el.scrollTo(left, top))
    }
    el.addEventListener("wheel", wheel, { passive: false })
    return () => el.removeEventListener("wheel", wheel)
  }, [zoom, graph])
  const pinch = useRef(0)
  const pan = useRef<{ x: number; y: number } | undefined>(undefined)
  function detail(n: Item) {
    if (layer === "Acties") return n.actions + " open · " + n.late + " te laat"
    if (!n.project) return n.count + (n.count === 1 ? " project" : " projecten")
    if (graph && zoom > 1.2)
      return n.status + " · " + n.owner + " · " + n.actions + " acties"
    return layer === "Eigenaar" ? n.owner : n.status
  }
  function card(n: Position) {
    return (
      <div
        key={n.id}
        data-node={n.id}
        className={
          "org-node" +
          (n.project ? " project" : "") +
          (selected === n.id ? " chosen" : "") +
          (layer === "Acties" && n.late ? " late" : "")
        }
        style={
          graph
            ? { left: n.x, top: n.y }
            : { paddingLeft: "min(" + (8 + n.depth * 19) + "px, 22vw)" }
        }
        draggable
        onDragStart={(e) => {
          e.dataTransfer.setData("application/x-olv", n.id)
        }}
        onDragOver={(e) => {
          if (!n.project) {
            e.preventDefault()
            e.currentTarget.classList.add("drop-here")
          }
        }}
        onDragLeave={(e) => e.currentTarget.classList.remove("drop-here")}
        onDrop={(e) => {
          if (!n.project) drop(e, n.id)
        }}
        onClick={() => pick(n)}
        onDoubleClick={() =>
          n.project ? navigate("/projects/" + n.id) : start(n.parent, n)
        }
      >
        {n.branch ? (
          <button
            aria-label={
              (fold.has(n.id) ? "Uitklappen " : "Inklappen ") + n.title
            }
            onClick={(e) => {
              e.stopPropagation()
              toggle(n.id)
            }}
          >
            {fold.has(n.id) ? "▸" : "▾"}
          </button>
        ) : (
          <span className="org-dot">{n.project ? "●" : "◇"}</span>
        )}
        <button
          className="org-title"
          title={n.title}
          onKeyDown={(e) => {
            if (e.key === "F2" && !n.project) {
              e.preventDefault()
              start(n.parent, n)
            }
            if (e.key === "Enter" && n.project) navigate("/projects/" + n.id)
          }}
        >
          <small>{n.code}</small> {n.title}
        </button>
        <span className="org-info">
          {graph && zoom < 0.65 && n.project ? "" : detail(n)}
        </span>
        {!n.project && (
          <button
            title="Subgroep toevoegen"
            aria-label={"Subgroep onder " + n.title}
            onClick={(e) => {
              e.stopPropagation()
              pick(n)
              start(n.id)
            }}
          >
            ＋
          </button>
        )}
      </div>
    )
  }
  return (
    <div
      className="org"
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          setEdit(undefined)
          setError("")
        }
      }}
    >
      <div className="org-bar">
        {table && <button onClick={table}>Tabel</button>}
        <button aria-pressed={!graph} onClick={() => setGraph(false)}>
          Boom
        </button>
        <button aria-pressed={graph} onClick={() => setGraph(true)}>
          Grafisch
        </button>
        <input
          type="search"
          placeholder="Zoek in structuur…"
          aria-label="Zoek in structuur"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") search()
          }}
        />
        <button onClick={search}>Zoek</button>
        <button onClick={() => start(null)}>＋ Groep</button>
        <button onClick={() => setFold(new Set(fold.size ? [] : items.keys()))}>
          {fold.size ? "Uitklappen" : "Inklappen"}
        </button>
        <select
          aria-label="Informatielaag"
          value={layer}
          onChange={(e) => setLayer(e.target.value)}
        >
          {["Structuur", "Eigenaar", "Acties"].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
        {graph && (
          <>
            <button onClick={() => setVertical(!vertical)}>
              {vertical ? "Horizontaal" : "Verticaal"}
            </button>
            <button onClick={() => setZoom(Math.max(0.08, zoom / 1.2))}>
              −
            </button>
            <button onClick={fit}>Passend</button>
            <button onClick={() => setZoom(Math.min(2, zoom * 1.2))}>＋</button>
            <button onClick={() => setZoom(1)}>
              {Math.round(zoom * 100)}%
            </button>
          </>
        )}
        {root && <button onClick={() => setFocus(null)}>Alle takken</button>}
        {undo?.next === state && (
          <button
            onClick={() => {
              replace(undo.previous)
              setUndo(undefined)
              setError("")
              select(undefined)
            }}
          >
            Ongedaan maken
          </button>
        )}
      </div>
      {edit ? (
        <form
          className="org-bar"
          onSubmit={(e) => {
            e.preventDefault()
            if (
              change(() =>
                editGroup(state, edit.name, edit.parent, edit.id, edit.code),
              )
            ) {
              setFold(new Set())
              if (!edit.id) setEdit({ ...edit, name: "" })
            }
          }}
        >
          <span>
            {edit.parent ? items.get(edit.parent)?.title : "Hoogste niveau"} /
          </span>
          {edit.id && (
            <input
              aria-label="Groepscode"
              value={edit.code}
              onChange={(e) => setEdit({ ...edit, code: e.target.value })}
            />
          )}
          <input
            autoFocus
            required
            aria-label="Groepsnaam"
            placeholder="Groepsnaam"
            value={edit.name}
            onChange={(e) => setEdit({ ...edit, name: e.target.value })}
          />
          <button type="submit">{edit.id ? "Bewaren" : "Toevoegen"}</button>
          <button type="button" onClick={() => setEdit(undefined)}>
            Klaar
          </button>
        </form>
      ) : (
        active && (
          <div className="org-bar org-selection">
            <strong>{active.title}</strong>
            {active.project ? (
              <button onClick={() => navigate("/projects/" + active.id)}>
                Journaal openen
              </button>
            ) : (
              <>
                <button
                  onClick={() => navigate("/projects/new?groep=" + active.id)}
                >
                  ＋ Project
                </button>
                <button onClick={() => start(active.parent, active)}>
                  Hernoemen
                </button>
                <button onClick={() => setFocus(active.id)}>Isoleer tak</button>
                <button
                  onClick={() => {
                    const list = children.get(active.parent) ?? []
                    const prev = list[list.indexOf(active) - 1]
                    if (prev)
                      change(() =>
                        moveNode(state, active.id, active.parent, prev.id),
                      )
                  }}
                >
                  Omhoog
                </button>
              </>
            )}
            <select
              aria-label="Bestemming"
              value={destination ?? ""}
              onChange={(e) => setDestination((e.target.value as UUID) || null)}
            >
              <option value="">Hoogste niveau</option>
              {[...items.values()]
                .filter((g) => !g.project && g.id !== active.id)
                .map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.code} · {g.title}
                  </option>
                ))}
            </select>
            <button
              onClick={() => {
                if (change(() => moveNode(state, active.id, destination)))
                  setFold(new Set())
              }}
            >
              Verplaatsen
            </button>
            {!active.project && (
              <button
                onClick={() => {
                  if (
                    window.confirm(
                      "Groep archiveren en inhoud verplaatsen naar " +
                        (destination
                          ? items.get(destination)?.title
                          : "het hoogste niveau") +
                        "? " +
                        active.count +
                        " zichtbare projecten. Ook verborgen inhoud verhuist mee.",
                    )
                  )
                    if (
                      change(() => retireGroup(state, active.id, destination))
                    )
                      select(undefined)
                }}
              >
                Verplaatsen en archiveren
              </button>
            )}
          </div>
        )
      )}
      {error && <p role="alert">{error}</p>}
      <div
        className="org-root"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => drop(e, null)}
      >
        {" "}
        {root ? items.get(root)?.title : "Hoogste niveau"} · {nodes.length}{" "}
        zichtbare rijen
      </div>
      {graph && nodes.length > 18 && (
        <svg
          className="org-map"
          aria-label="Minikaart"
          viewBox={"0 0 " + width + " " + height}
          preserveAspectRatio="none"
          onClick={(e) => {
            const el = viewport.current
            if (!el) return
            const box = e.currentTarget.getBoundingClientRect()
            el.scrollTo(
              ((e.clientX - box.left) * width * zoom) / box.width -
                el.clientWidth / 2,
              ((e.clientY - box.top) * height * zoom) / box.height -
                el.clientHeight / 2,
            )
          }}
        >
          {nodes.map((n) => (
            <rect
              key={n.id}
              x={n.x}
              y={n.y}
              width="220"
              height="80"
              fill={
                n.id === selected
                  ? "#daa400"
                  : n.project
                    ? "#aaa99e"
                    : "#464641"
              }
            />
          ))}
        </svg>
      )}
      <div
        ref={viewport}
        onTouchStart={(e) => {
          const [a, b] = Array.from(e.touches)
          if (a && b)
            pinch.current = Math.hypot(
              a.clientX - b.clientX,
              a.clientY - b.clientY,
            )
        }}
        onTouchMove={(e) => {
          const [a, b] = Array.from(e.touches)
          if (graph && a && b && pinch.current) {
            const distance = Math.hypot(
              a.clientX - b.clientX,
              a.clientY - b.clientY,
            )
            const ratio = distance / pinch.current
            setZoom((v) => Math.max(0.08, Math.min(2, v * ratio)))
            pinch.current = distance
          }
        }}
        className={graph ? "org-graph" : "org-list"}
        onPointerDown={(e) => {
          if (
            graph &&
            e.pointerType === "mouse" &&
            !(e.target as Element).closest(".org-node")
          ) {
            const el = e.currentTarget
            pan.current = {
              x: el.scrollLeft + e.clientX,
              y: el.scrollTop + e.clientY,
            }
            el.setPointerCapture(e.pointerId)
          }
        }}
        onPointerMove={(e) => {
          if (pan.current)
            e.currentTarget.scrollTo(
              pan.current.x - e.clientX,
              pan.current.y - e.clientY,
            )
        }}
        onLostPointerCapture={() => {
          pan.current = undefined
        }}
      >
        {!nodes.length ? (
          <button onClick={() => start(root)}>＋ Groep toevoegen</button>
        ) : graph ? (
          <div
            style={{
              width: width * zoom,
              height: height * zoom,
              overflow: "hidden",
            }}
          >
            <div
              style={{
                transform: "scale(" + zoom + ")",
                transformOrigin: "top left",
                position: "relative",
                width,
                height,
              }}
            >
              <svg width={width} height={height} aria-hidden="true">
                {nodes.map((n) => {
                  const p = n.parent && positions.get(n.parent)
                  if (!p) return null
                  const path = vertical
                    ? "M" +
                      (p.x + 110) +
                      " " +
                      (p.y + 80) +
                      "v28H" +
                      (n.x + 110) +
                      "V" +
                      n.y
                    : "M" +
                      (p.x + 220) +
                      " " +
                      (p.y + 40) +
                      "h29V" +
                      (n.y + 40) +
                      "H" +
                      n.x
                  return (
                    <path
                      key={n.id}
                      d={path}
                      fill="none"
                      stroke="#92938e"
                      strokeWidth="1.5"
                    />
                  )
                })}
              </svg>
              {nodes.map(card)}
            </div>
          </div>
        ) : (
          nodes.map(card)
        )}
      </div>
    </div>
  )
}
