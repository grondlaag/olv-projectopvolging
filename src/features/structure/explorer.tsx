import { revealInspector } from "../../design-system/components/reveal-inspector"
import { InspectorDismiss } from "../../design-system/components/inspector-dismiss"
import { useLocation, useNavigationType } from "react-router-dom"
import { ProjectSelection } from "./project-selection"
import { structureModes, type StructureMode } from "./structure-mode"
import { useUnsavedFormGuard } from "../../design-system/patterns/use-unsaved-form-guard"
import {
  SelectionPanel,
  sharedValue,
} from "../../design-system/components/selection-panel"
import { useRef, useState, useMemo, useEffect, type DragEvent } from "react"
import { ProjectInspector } from "../projects/project-inspector"
import { CustomFieldInputs } from "../custom-fields/custom-field-inputs"
import {
  fieldsFor,
  saveCustomValues,
} from "../../application/services/customization-service"
import type { CustomFieldValues } from "../../domain"
const draftId = "draft" as UUID

import { useAppStore } from "../../app/state/app-store"
import {
  insertStructureNode,
  orderBefore,
  renameNode,
  moveNode,
  groupParent,
  groupsOf,
  retireGroup,
} from "../../application/services/group-tree"
import type { NormalizedDomainState as State } from "../../application/services"
import type { PortfolioProjectRow } from "../../application/queries/portfolio-query"
import type { UUID } from "../../domain"
import "./explorer.css"

// A single history entry keeps the selected project on browser Back.
let lastVisit:
  | {
      key: string
      dataset: UUID
      id: UUID
      fold: Set<UUID>
    }
  | undefined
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
      order: p.structureOrder ?? Infinity,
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
  for (const list of children.values()) list.sort((a, b) => a.order - b.order)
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
  mode,
  onMode,
  onAdded,
}: {
  rows: readonly PortfolioProjectRow[]
  mode: StructureMode
  onMode: (mode: StructureMode) => void
  onAdded: (ids: UUID[]) => void
}) {
  const state = useAppStore((s) => s.session!.state)
  const replace = useAppStore((s) => s.replaceDomainState)

  const location = useLocation()
  const historyType = useNavigationType()
  const dataset = state.records.config[0]!.dataSetId
  const [restored] = useState(() =>
    historyType === "POP" &&
    lastVisit?.key === location.key &&
    lastVisit.dataset === dataset &&
    state.indices.projectById.has(lastVisit.id)
      ? lastVisit
      : undefined,
  )
  const graph = mode === "grafisch",
    table = mode === "tabel"
  const [bulkDirty, setBulkDirty] = useState(false)
  const [groupDirty, setGroupDirty] = useState(false)
  const [panel, setPanel] = useState(!!restored)
  const [values, setValues] = useState<CustomFieldValues>({})
  const [pending, setPending] = useState<UUID>()
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  const [vertical, setVertical] = useState(false)
  const [zoom, setZoom] = useState(1)

  const [fold, setFold] = useState(restored?.fold ?? new Set<UUID>())
  const [query, setQuery] = useState("")
  const [selected, select] = useState<UUID | undefined>(restored?.id)
  const [focus, setFocus] = useState<UUID | null>(null)
  const [edit, setEdit] = useState<{
    id?: UUID
    number?: boolean
    project: boolean
    before?: UUID | undefined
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
  useUnsavedFormGuard(!!(panel && active && !active.project && groupDirty))
  const previousMode = useRef(mode)
  useEffect(() => {
    if (previousMode.current === mode) return
    previousMode.current = mode
    clearTimeout(timer.current)
    setPanel(false)
    setEdit(undefined)
    setError("")
    setFocus(null)
    setQuery("")
    setBulkDirty(false)
  }, [mode])
  useEffect(() => {
    if (panel && active && active.project)
      lastVisit = {
        key: location.key,
        dataset,
        id: active.id,
        fold,
      }
    else if (lastVisit?.key === location.key) lastVisit = undefined
  }, [active, panel, location.key, dataset, fold])
  const root = focus && items.has(focus) ? focus : null
  const nodes = useMemo(() => {
    if (!edit || edit.id)
      return layout(children, table ? new Set() : fold, vertical, root)
    const tree = new Map(children)
    const list = [...(tree.get(edit.parent) ?? [])]
    const i = list.findIndex((n) => n.id === edit.before)
    list.splice(i < 0 ? list.length : i, 0, {
      id: draftId,
      parent: edit.parent,
      project: edit.project,
      title: "",
      code: "",
      order: 0,
      count: 0,
      late: 0,
      actions: 0,
      owner: "",
      status: "",
    })
    tree.set(edit.parent, list)
    return layout(tree, fold, vertical, root)
  }, [children, fold, vertical, root, edit, table])
  const group =
    active && !active.project
      ? groupsOf(state.records).get(active.id)
      : undefined
  const entity = group && "chapterId" in group ? "clusters" : "chapters"
  useEffect(() => {
    if (pending) {
      viewport.current
        ?.querySelector('[data-node="' + pending + '"]')
        ?.scrollIntoView?.({ block: "nearest", inline: "nearest" })
      requestAnimationFrame(() => setPending(undefined))
    }
  }, [pending])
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
  const explorer = useRef<HTMLDivElement>(null)
  function mayLeave() {
    return (
      !explorer.current?.querySelector(
        '.record-inspector form[data-dirty="true"]',
      ) || window.confirm("Niet-opgeslagen invoer in het paneel verwerpen?")
    )
  }
  function pick(item: Item) {
    lastChecked.current = item.id
    if (panel && selected === item.id) {
      revealInspector(
        explorer.current?.querySelector(".record-inspector") ?? null,
      )
      return
    }
    if (!mayLeave()) return
    mark(new Set())
    clearTimeout(timer.current)
    setValues(groupsOf(state.records).get(item.id)?.customFields ?? {})
    setPanel(true)
    setGroupDirty(false)
    select(item.id)
    setDestination(item.parent)
    setError("")
    setEdit(undefined)
  }
  function start(
    parent: UUID | null,
    item?: Item,
    number = false,
    project = false,
    before?: UUID,
  ) {
    clearTimeout(timer.current)
    if (!mayLeave()) return
    setPanel(false)
    select(undefined)
    setError("")
    if (parent && fold.has(parent)) toggle(parent)
    setPending(item?.id ?? draftId)
    setEdit(
      item
        ? {
            id: item.id,
            parent,
            name: item.title,
            code: item.code,
            project: item.project,
            number,
          }
        : { parent, name: "", code: "", project, before },
    )
  }
  function commit() {
    if (!edit) return
    if (!edit.name.trim() && !edit.id) {
      setEdit(undefined)
      return
    }
    const added: UUID[] = []
    if (
      change(() => {
        if (edit.id) return renameNode(state, edit.id, edit.name, edit.code)
        const result = insertStructureNode(
          state,
          edit.parent,
          edit.name,
          edit.project,
          {
            before: edit.before,
          },
        )
        added.push(result.id)
        return result.state
      })
    )
      onAdded(added)
  }

  useUnsavedFormGuard(table && bulkDirty)
  const [bulkParent, setBulkParent] = useState<UUID | null>(null)
  const [bulkType, setBulkType] = useState("Groep")
  const bulkInput = useRef<HTMLInputElement>(null)
  function addRows(raw: string) {
    if (!raw.trim()) return
    const added: UUID[] = []
    if (
      change(() => {
        let next = state
        for (const [index, line] of raw.split(/\r?\n/).entries()) {
          if (!line.trim()) continue
          try {
            const cells = line.split("\t").map((x) => x.trim())
            if (cells.length > 2) throw Error("Plak naam of nummer en naam.")
            const title = cells.pop()!,
              code = cells[0]
            if (!title) throw Error("Naam ontbreekt.")
            const result = insertStructureNode(
              next,
              bulkParent,
              title,
              bulkType === "Project",
              { code },
            )
            next = result.state
            added.push(result.id)
          } catch (e) {
            throw Error(
              "Rij " +
                (index + 1) +
                " · " +
                (e instanceof Error ? e.message : "Ongeldige invoer"),
              { cause: e },
            )
          }
        }
        return next
      })
    ) {
      if (bulkInput.current) bulkInput.current.value = ""
      setBulkDirty(false)
      onAdded(added)
      setFold((old) => {
        const next = new Set(old)
        for (let p = bulkParent; p; p = items.get(p)?.parent ?? null)
          next.delete(p)
        return next
      })
      setQuery("")
    }
  }
  function zone(e: DragEvent, n: Position) {
    const box = e.currentTarget.getBoundingClientRect()
    const y = (e.clientY - box.top) / box.height
    return y < (n.project ? 0.5 : 0.28)
      ? "before"
      : y > (n.project ? 0.5 : 0.72)
        ? "after"
        : "inside"
  }
  function landing(e: DragEvent, n: Position) {
    const side = zone(e, n)
    delete (e.currentTarget as HTMLElement).dataset.zone
    if (side === "inside") return drop(e, n.id)
    const siblings = children.get(n.parent) ?? []
    const next = siblings[siblings.findIndex((x) => x.id === n.id) + 1]
    drop(e, n.parent, side === "before" ? n.id : next?.id)
  }
  function drop(event: DragEvent, parent: UUID | null, before?: UUID) {
    event.preventDefault()
    event.stopPropagation()
    event.currentTarget.classList.remove("drop-here")
    const id = event.dataTransfer.getData("application/x-olv") as UUID
    if (!items.has(id) || before === id || id === parent) return
    relocate(marked.has(id) ? marked : new Set([id]), parent, before)
  }
  const [marked, mark] = useState(new Set<UUID>())
  // A filter must never leave hidden projects selected for a bulk move.
  if ([...marked].some((id) => !items.has(id)))
    mark(new Set([...marked].filter((id) => items.has(id))))
  if (selected && !items.has(selected)) {
    setPanel(false)
    select(undefined)
  }
  const [target, setTarget] = useState<UUID | null>(null)
  const lastChecked = useRef<UUID | undefined>(undefined)
  function chooseRows(n: Item, shift: boolean) {
    clearTimeout(timer.current)
    if (!mayLeave()) return
    const next = new Set(marked)
    const range = nodes.filter(
      (x) =>
        x.id !== draftId &&
        (!table ||
          (x.title + " " + x.code)
            .toLowerCase()
            .includes(query.trim().toLowerCase())),
    )
    const first = range.findIndex((x) => x.id === lastChecked.current)
    const last = range.findIndex((x) => x.id === n.id)
    if (shift && first >= 0 && last >= 0) {
      for (const row of range.slice(
        Math.min(first, last),
        Math.max(first, last) + 1,
      ))
        next.add(row.id)
    } else {
      lastChecked.current = n.id
      if (!next.delete(n.id)) next.add(n.id)
    }
    setPanel(false)
    select(undefined)
    setEdit(undefined)
    mark(next)
  }
  function check(n: Item) {
    return (
      <input
        type="checkbox"
        className="org-check"
        aria-label={"Selecteer " + n.code}
        checked={marked.has(n.id)}
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => chooseRows(n, (e.nativeEvent as MouseEvent).shiftKey)}
      />
    )
  }
  function relocate(ids: Set<UUID>, parent: UUID | null, before?: UUID) {
    const ordered = layout(children, new Set(), false, null).filter((n) => {
      if (!ids.has(n.id)) return false
      for (let p = n.parent; p; p = items.get(p)?.parent ?? null)
        if (ids.has(p)) return false
      return true
    })
    if (!ordered.length || (before && ids.has(before)) || !mayLeave()) return
    if (
      change(() => {
        let next = state
        for (const n of ordered) {
          if (n.parent !== parent) next = moveNode(next, n.id, parent)
          next = orderBefore(next, n.id, parent, before)
        }
        return next
      })
    ) {
      mark(new Set())
      setPanel(false)
      select(ordered[0]?.id)
      setDestination(parent)
      setFold((old) => {
        const next = new Set(old)
        for (let p = parent; p; p = items.get(p)?.parent ?? null) next.delete(p)
        return next
      })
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
    const editing = edit && (edit.id ?? draftId) === n.id
    return (
      <div
        key={n.id}
        data-node={n.id}
        className={
          "org-node" +
          (n.project ? " project" : n.depth ? " subgroup" : "") +
          (selected === n.id || marked.has(n.id) ? " chosen" : "") +
          (layer === "Acties" && n.late ? " late" : "")
        }
        style={
          graph
            ? { left: n.x, top: n.y }
            : { paddingLeft: "min(" + (8 + n.depth * 19) + "px, 22vw)" }
        }
        draggable={!editing}
        onDragStart={(e) => {
          e.dataTransfer.setData("application/x-olv", n.id)
        }}
        onDragOver={(e) => {
          if (editing) return
          e.preventDefault()
          e.currentTarget.dataset.zone = zone(e, n)
        }}
        onDragLeave={(e) => {
          delete e.currentTarget.dataset.zone
        }}
        onDrop={(e) => landing(e, n)}
        onClick={(e) => {
          if (!editing) {
            clearTimeout(timer.current)
            if (e.shiftKey || e.ctrlKey || e.metaKey) {
              if (!e.shiftKey && selected && !marked.size) {
                if (!mayLeave()) return
                mark(new Set([selected, n.id]))
                setPanel(false)
                select(undefined)
                lastChecked.current = n.id
                return
              }
              chooseRows(n, e.shiftKey)
              return
            }
            lastChecked.current = n.id
            timer.current = setTimeout(() => pick(n), 280)
          }
        }}
        onDoubleClick={(e) => {
          if (!editing)
            start(n.parent, n, !!(e.target as Element).closest("small"))
        }}
      >
        {editing && edit ? (
          <form
            className="org-inline"
            onSubmit={(e) => {
              e.preventDefault()
              commit()
            }}
          >
            {!edit.id && (
              <select
                aria-label="Soort"
                value={edit.project ? "project" : "groep"}
                onChange={(e) => {
                  setEdit({ ...edit, project: e.target.value === "project" })
                  e.currentTarget.form?.querySelector("input")?.focus()
                }}
              >
                <option value="groep">Groep</option>
                <option value="project">Project</option>
              </select>
            )}
            <input
              autoFocus
              aria-label={
                edit.number
                  ? "Nummer"
                  : edit.project
                    ? "Projectnaam"
                    : "Groepsnaam"
              }
              placeholder={
                edit.number
                  ? "Nummer"
                  : edit.project
                    ? "Projectnaam"
                    : "Groepsnaam"
              }
              value={edit.number ? edit.code : edit.name}
              onFocus={(e) => e.target.select()}
              onChange={(e) =>
                setEdit({
                  ...edit,
                  [edit.number ? "code" : "name"]: e.target.value,
                })
              }
              onBlur={(e) => {
                if (!e.currentTarget.form?.contains(e.relatedTarget)) commit()
              }}
            />
          </form>
        ) : (
          <>
            {check(n)}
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
                if (e.key === "F2") {
                  e.preventDefault()
                  start(n.parent, n)
                }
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
                  start(n.id)
                }}
              >
                ＋
              </button>
            )}
          </>
        )}
      </div>
    )
  }
  return (
    <div
      className="org"
      ref={explorer}
      onKeyDown={(e) => {
        if (e.key === "Escape" && !e.defaultPrevented) {
          if (panel) {
            e.preventDefault()
            if (!mayLeave()) return
          }
          setEdit(undefined)
          setPanel(false)
          setError("")
        }
      }}
    >
      <div className="org-bar">
        <div className="org-modes" role="group" aria-label="Structuurweergave">
          {structureModes.map(([key, label]) => (
            <button
              key={key}
              aria-pressed={mode === key}
              aria-label={"Structuur als " + label}
              onClick={() => onMode(key)}
            >
              {label}
            </button>
          ))}
        </div>
        <input
          type="search"
          placeholder={table ? "Filter rijen…" : "Spring naar naam of code…"}
          aria-label="Zoek in structuur"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (!table && e.key === "Enter") search()
          }}
        />
        {!table && <button onClick={search}>Zoek</button>}
        {!table && (
          <>
            <button onClick={() => start(root)}>＋ Groep</button>
            <button onClick={() => start(root, undefined, false, true)}>
              ＋ Project
            </button>
            <button
              onClick={() => setFold(new Set(fold.size ? [] : items.keys()))}
            >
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
          </>
        )}
        {root && <button onClick={() => setFocus(null)}>Alle takken</button>}
        {undo?.next === state && (
          <button
            onClick={() => {
              if (!mayLeave()) return
              replace(undo.previous)
              setUndo(undefined)
              mark(new Set())
              setTarget(null)
              setError("")
              select(undefined)
            }}
          >
            Ongedaan maken
          </button>
        )}
      </div>
      {marked.size > 0 && (
        <SelectionPanel
          label="Structuurselectie"
          count={marked.size}
          clear={() => {
            if (mayLeave()) mark(new Set())
          }}
        >
          <button
            onClick={() => {
              if (mayLeave()) mark(new Set())
            }}
          >
            Selectie wissen
          </button>
          <small>
            {sharedValue(
              [...marked].map((id) =>
                items.get(id)?.project ? "Project" : "Groep",
              ),
            )}
          </small>
          <select
            aria-label="Bestemming selectie"
            value={target ?? ""}
            onChange={(e) => setTarget((e.target.value || null) as UUID | null)}
          >
            <option value="">Hoogste niveau</option>
            {[...items.values()]
              .filter((g) => !g.project && !marked.has(g.id))
              .map((g) => (
                <option key={g.id} value={g.id}>
                  {g.code} · {g.title}
                </option>
              ))}
          </select>
          <button
            onClick={() =>
              relocate(
                marked,
                target,
                children.get(target)?.find((g) => !marked.has(g.id))?.id,
              )
            }
          >
            Bovenaan
          </button>
          <button onClick={() => relocate(marked, target)}>Onderaan</button>
          {error && <p role="alert">{error}</p>}
          {[...marked].every((id) => items.get(id)?.project) && (
            <ProjectSelection
              key={[...marked].join()}
              ids={[...marked]}
              change={change}
            />
          )}
        </SelectionPanel>
      )}
      {panel &&
        active &&
        (active.project ? (
          <ProjectInspector
            key={active.id}
            projectId={active.id}
            onClose={() => {
              if (!mayLeave()) return
              select(undefined)
              setPanel(false)
            }}
          />
        ) : (
          <aside
            key={active.id}
            className="project-inspector record-inspector org-panel"
            role="dialog"
            aria-label="Groep bewerken"
          >
            <header className="project-inspector__header">
              <strong>Groep</strong>
              <InspectorDismiss
                onClick={() => {
                  if (!mayLeave()) return
                  setPanel(false)
                  select(undefined)
                }}
              />
            </header>
            <form
              key={active.id}
              onChangeCapture={(e) => {
                e.currentTarget.dataset.dirty = "true"
                setGroupDirty(true)
              }}
              onSubmit={(e) => {
                e.preventDefault()
                const data = new FormData(e.currentTarget)
                if (
                  change(() => {
                    let next = renameNode(
                      state,
                      active.id,
                      String(data.get("name")),
                      String(data.get("code")),
                    )
                    if (destination !== active.parent)
                      next = moveNode(next, active.id, destination)
                    return fieldsFor(next.records, entity).length
                      ? saveCustomValues(next, entity, active.id, values)
                      : next
                  })
                )
                  setPanel(false)
              }}
            >
              <label>
                Nummer
                <input required name="code" defaultValue={active.code} />
              </label>
              <label>
                Naam
                <input required name="name" defaultValue={active.title} />
              </label>
              <CustomFieldInputs
                fields={fieldsFor(state.records, entity)}
                values={values}
                onChange={setValues}
              />
              <label>
                Bovenliggende groep
                <select
                  aria-label="Bestemming"
                  value={destination ?? ""}
                  onChange={(e) =>
                    setDestination((e.target.value as UUID) || null)
                  }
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
              </label>
              <button type="submit">Opslaan</button>
            </form>
            <div className="org-actions">
              <button onClick={() => start(active.id)}>＋ Groep</button>
              <button onClick={() => start(active.id, undefined, false, true)}>
                ＋ Project
              </button>
              <button
                onClick={() => {
                  if (!mayLeave()) return
                  setFocus(active.id)
                  setPanel(false)
                }}
              >
                Isoleer tak
              </button>
              <button
                onClick={() => {
                  const list = children.get(active.parent) ?? []
                  const prev =
                    list[list.findIndex((x) => x.id === active.id) - 1]
                  if (prev)
                    change(() =>
                      orderBefore(state, active.id, active.parent, prev.id),
                    )
                }}
              >
                Omhoog
              </button>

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
            </div>
            {error && <p role="alert">{error}</p>}
          </aside>
        ))}
      {error && !(panel && group) && <p role="alert">{error}</p>}
      <div className="org-stage">
        {graph && (
          <div className="org-zoom">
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
          </div>
        )}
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
          className={table ? "org-sheet" : graph ? "org-graph" : "org-list"}
          onPointerDown={(e) => {
            if (
              graph &&
              e.pointerType === "mouse" &&
              !(e.target as Element).closest(".org-node,button,select,input")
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
          {table ? (
            <div className="structure-table">
              <table>
                <thead>
                  <tr>
                    <th>Type</th>
                    <th>Nummer</th>
                    <th>Naam</th>
                    <th>Bovenliggende groep</th>
                    <th>Volgorde</th>
                  </tr>
                </thead>
                <tbody>
                  {nodes
                    .filter((n) =>
                      (n.title + " " + n.code)
                        .toLowerCase()
                        .includes(query.trim().toLowerCase()),
                    )
                    .map((n) => {
                      const list = children.get(n.parent) ?? [],
                        i = list.findIndex((x) => x.id === n.id)
                      return (
                        <tr
                          key={n.id}
                          data-node={n.id}
                          className={
                            (n.project ? "" : "group") +
                            (marked.has(n.id) ? " chosen" : "")
                          }
                          onClick={(e) => {
                            if (e.shiftKey) chooseRows(n, true)
                            else lastChecked.current = n.id
                          }}
                        >
                          <td>
                            {check(n)}
                            {n.project ? "Project" : "Groep"}
                          </td>
                          {(["code", "title"] as const).map((k) => (
                            <td
                              key={k}
                              style={{
                                paddingLeft: k === "title" ? n.depth * 12 : 0,
                              }}
                            >
                              <input
                                autoComplete="off"
                                key={n[k]}
                                aria-label={
                                  (k === "code" ? "Nummer " : "Naam ") + n.code
                                }
                                defaultValue={n[k]}
                                onKeyDown={(e) => {
                                  if (e.key === "Escape")
                                    e.currentTarget.value = n[k]
                                  if (e.key === "Enter" || e.key === "Escape")
                                    e.currentTarget.blur()
                                }}
                                onBlur={(e) => {
                                  const el = e.currentTarget
                                  if (
                                    el.value !== n[k] &&
                                    !change(() =>
                                      renameNode(
                                        state,
                                        n.id,
                                        k === "title" ? el.value : n.title,
                                        k === "code" ? el.value : n.code,
                                      ),
                                    )
                                  )
                                    el.value = n[k]
                                }}
                              />
                            </td>
                          ))}
                          <td>
                            <select
                              aria-label={"Groep van " + n.code}
                              value={n.parent ?? ""}
                              onChange={(e) => {
                                const target = (e.target.value ||
                                  null) as UUID | null
                                change(() =>
                                  orderBefore(
                                    moveNode(state, n.id, target),
                                    n.id,
                                    target,
                                  ),
                                )
                              }}
                            >
                              <option value="">Hoogste niveau</option>
                              {nodes
                                .filter((g) => !g.project && g.id !== n.id)
                                .map((g) => (
                                  <option key={g.id} value={g.id}>
                                    {g.code} · {g.title}
                                  </option>
                                ))}
                            </select>
                          </td>
                          <td>
                            <button
                              disabled={i === 0}
                              aria-label={"Omhoog " + n.code}
                              onClick={() =>
                                change(() =>
                                  orderBefore(
                                    state,
                                    n.id,
                                    n.parent,
                                    list[i - 1]?.id,
                                  ),
                                )
                              }
                            >
                              ↑
                            </button>
                            <button
                              disabled={i === list.length - 1}
                              aria-label={"Omlaag " + n.code}
                              onClick={() =>
                                change(() =>
                                  orderBefore(
                                    state,
                                    n.id,
                                    n.parent,
                                    list[i + 2]?.id,
                                  ),
                                )
                              }
                            >
                              ↓
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                </tbody>
              </table>
              <div className="bulk-entry">
                <select
                  aria-label="Nieuw type"
                  value={bulkType}
                  onChange={(e) => setBulkType(e.target.value)}
                >
                  <option>Groep</option>
                  <option>Project</option>
                </select>
                <select
                  aria-label="Toevoegen onder"
                  value={bulkParent ?? ""}
                  onChange={(e) =>
                    setBulkParent((e.target.value || null) as UUID | null)
                  }
                >
                  <option value="">Hoogste niveau</option>
                  {nodes
                    .filter((g) => !g.project)
                    .map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.code} · {g.title}
                      </option>
                    ))}
                </select>
                <input
                  autoComplete="off"
                  ref={bulkInput}
                  onChange={(e) => setBulkDirty(!!e.target.value.trim())}
                  aria-label="Snel toevoegen"
                  placeholder="Naam + Enter of plak Excel-rijen (nummer en naam)"
                  onPaste={(e) => {
                    const raw = e.clipboardData.getData("text/plain")
                    if (/[\t\n]/.test(raw)) {
                      e.preventDefault()
                      addRows(raw)
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") addRows(e.currentTarget.value)
                  }}
                />
                <button
                  onClick={() => {
                    addRows(bulkInput.current?.value ?? "")
                    bulkInput.current?.focus()
                  }}
                >
                  ＋ Toevoegen
                </button>
              </div>
            </div>
          ) : !nodes.length ? (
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
            <>
              {nodes.map((n) => (
                <div key={n.id} className="org-row">
                  <button
                    className="org-between"
                    aria-label={"Invoegen voor " + n.title}
                    onClick={() =>
                      start(n.parent, undefined, false, false, n.id)
                    }
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => drop(e, n.parent, n.id)}
                  >
                    ＋
                  </button>
                  {card(n)}
                </div>
              ))}
              <div className="org-row org-end">
                <button
                  className="org-between"
                  aria-label="Invoegen na de laatste rij"
                  onClick={() => start(root)}
                >
                  ＋
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
