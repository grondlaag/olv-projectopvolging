import { usePhone } from "../../design-system/components/use-phone"
import { useWorkspacePreferences } from "../../app/preferences/workspace-preferences"
import { PhoneProject } from "./phone-project"
import { projectGroups } from "../../application/queries/project-groups"
import { FieldTypes } from "../custom-fields/field-types"
import type { ProjectField } from "../../application/services/project-fields"
import {
  SelectionPanel,
  sharedValue,
} from "../../design-system/components/selection-panel"
import {
  insertStructureNode,
  groupsOf,
  groupParent,
  moveNode,
  orderBefore,
} from "../../application/services/group-tree"
import { GroupEntry } from "./group-entry"
import { structureModes, structureMode } from "../structure/structure-mode"
import { StructureExplorer } from "../structure/explorer"
import { budgetEnabled } from "../../config/features"
import { portfolioReturn, type PortfolioReturn } from "./portfolio-return"
import { WorkspaceBar } from "../../design-system/components/workspace-bar"
import { Icon } from "../../design-system/components/icon"
import { ColumnPicker } from "./column-picker"
import { customization } from "../../application/services/customization-service"
import "./workspace.css"
import {
  Fragment,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type KeyboardEvent,
  type CSSProperties,
} from "react"
import { useNavigate, Link, useLocation } from "react-router-dom"
import { useAppStore } from "../../app/state/app-store"
import {
  projectStatuses,
  projectSizes,
  type UUID,
  type PortfolioView,
  type CustomFieldDefinition,
  type CustomFieldType,
} from "../../domain"
import { columnValue } from "../../application/queries/custom-portfolio-query"
import { type PortfolioProjectRow as Row } from "../../application/queries"
import {
  editPortfolio,
  editable,
  type Change,
} from "../../application/services/portfolio-edit"
import {
  saveField,
  fieldsFor,
  valueLabel,
} from "../../application/services/customization-service"
import type { NormalizedDomainState } from "../../application/services"
import {
  widths,
  labelOverrides,
  layoutKey,
  readLayout,
  saveLayout,
} from "./grid-layout"
import "./grid.css"

interface Props {
  rows: readonly Row[]
  total: number
  view: PortfolioView
  setView: (v: PortfolioView) => void
  fields: CustomFieldDefinition[] | readonly CustomFieldDefinition[]
  definitions: ProjectField[]
  labels: Map<string, string>
  inspect: (id: UUID, snapshot: PortfolioReturn, follow?: boolean) => void
  filterCount: number
  search: string
  onSearch: (s: string) => void
  clear: () => void
  presets: ReactNode
  children: ReactNode
  settings: (filters: Record<string, string>) => ReactNode
  chooseView: (id?: UUID) => void
}
type Cell = { id: UUID; key: string }
type Section = {
  depth: number
  kind: "chapter" | "cluster"
  id: UUID
  title: string
  code: string
  rows: readonly Row[]
  link?: string
}
type Line = Section | { kind: "project"; row: Row }
const counts = ["actions", "overdue", "topics"]
function text(row: Row, key: string) {
  const v = columnValue(row, key)
  if (v === undefined) return ""
  if (key.endsWith("Date"))
    return String(v).replace(/^(\d+)-(\d+)-(\d+)$/, "$3/$2/$1")
  if (key === "progressPercent") return String(v).replace(".", ",") + "%"
  return valueLabel(v)
}
const cellId = (c: Cell) => "cell-" + c.id + "-" + c.key
function focus(c: Cell) {
  requestAnimationFrame(() => document.getElementById(cellId(c))?.focus())
}
function same(c: Cell | undefined, id: UUID, key: string) {
  return c?.id === id && c.key === key
}
function selectionRange(
  active: Cell | undefined,
  anchor: Cell | undefined,
  projects: Row[],
  columns: string[],
) {
  if (!active) return
  const start = anchor ?? active
  const a = projects.findIndex((r) => r.project.id === start.id),
    b = projects.findIndex((r) => r.project.id === active.id)
  const x = columns.indexOf(start.key),
    y = columns.indexOf(active.key)
  if (Math.min(a, b, x, y) < 0) return
  return {
    top: Math.min(a, b),
    bottom: Math.max(a, b),
    left: Math.min(x, y),
    right: Math.max(x, y),
  }
}
function aggregate(rows: readonly Row[], key: string) {
  if (!counts.includes(key)) return ""
  return rows.reduce((v, r) => v + Number(columnValue(r, key)), 0) || ""
}
export function PortfolioGrid({
  rows,
  total,
  view,
  setView,
  fields,
  definitions,
  labels,
  inspect: openProject,
  filterCount,
  search,
  onSearch,
  clear,
  presets,
  children,
  settings,
  chooseView,
}: Props) {
  const navigate = useNavigate()
  const state = useAppStore((s) => s.session!.state)
  const replace = useAppStore((s) => s.replaceDomainState)
  const dataset = state.records.config[0]!.dataSetId
  const location = useLocation()
  const [back] = useState(() => portfolioReturn(location.state, dataset))
  const views = customization(state.records).portfolioViews
  const saved = views.find((v) => v.id === view.id)
  const [template] = useState(() => (!saved && view.name ? view.name : ""))
  const pref =
    layoutKey(dataset) +
    (saved ? "." + saved.id : template ? "." + template : "")
  const closePanel = (id: string) => document.getElementById(id)?.hidePopover()
  const [menu, setMenu] = useState<{ key: string; x: number; y: number }>()
  useEffect(() => {
    if (!menu) return
    const close = () => setMenu(undefined)
    const escape = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") close()
    }
    window.addEventListener("click", close)
    window.addEventListener("keydown", escape)
    return () => {
      window.removeEventListener("click", close)
      window.removeEventListener("keydown", escape)
    }
  }, [menu])
  const [layout, setLayout] = useState(() => readLayout(pref))
  const [level, setLevel] = useState(back?.level ?? 3)
  const [kanban, setKanban] = useState(back?.kanban ?? false)
  const [exceptions, setExceptions] = useState(
    new Set<string>(back?.exceptions),
  )
  const [selected, setSelected] = useState(new Set<UUID>())
  const [active, setActive] = useState<Cell>()
  const [anchor, setAnchor] = useState<Cell>()
  const [editing, setEditing] = useState<Cell & { value: string }>()
  const [fieldFilter, setFieldFilter] = useState<Record<string, string>>(() =>
    back?.filters
      ? Object.fromEntries(
          Object.entries(back.filters).filter(([k]) => labels.has(k)),
        )
      : Object.fromEntries(
          Object.entries(view.filters)
            .filter(([k]) => k.startsWith("column.") && labels.has(k.slice(7)))
            .map(([k, v]) => [k.slice(7), v]),
        ),
  )
  const [filterKey, setFilterKey] = useState("")
  const [error, setError] = useState("")
  const [context, setContext] = useState<{ x: number; y: number; cell: Cell }>()
  const [bulk, setBulk] = useState("")
  const [adding, setAdding] = useState(false)
  const [fieldType, setFieldType] = useState<CustomFieldType>("text")
  const [drag, setDrag] = useState("")
  const [drop, setDrop] = useState("")
  const [card, setCard] = useState<UUID>()
  const history = useRef<
    { before: NormalizedDomainState; after: NormalizedDomainState }[]
  >([])
  const grid = useRef<HTMLDivElement>(null)
  const editor = useRef<HTMLInputElement | HTMLSelectElement | null>(null)
  const [small, setSmall] = useState(
    () =>
      typeof window.matchMedia === "function" &&
      window.matchMedia("(max-width: 640px)").matches,
  )
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return
    const m = window.matchMedia("(max-width: 640px)")
    const change = () => setSmall(m.matches)
    m.addEventListener?.("change", change)
    return () => m.removeEventListener?.("change", change)
  }, [])
  useEffect(() => {
    if (!context) return
    const close = () => setContext(undefined)
    window.addEventListener("click", close)
    return () => window.removeEventListener("click", close)
  }, [context])
  useEffect(() => {
    saveLayout(pref, {
      ...layout,
      order: view.columns,
      sort: view.sortBy,
      direction: view.sortDirection,
    })
  }, [layout, pref, view])
  const available = [...labels.keys()].filter(
    (k) => !["project", "code", "title"].includes(k),
  )
  const phone = (layout.phone ?? ["coordinator", "status"]).filter((k) =>
    available.includes(k),
  )
  const free = view.columns.filter((k) => available.includes(k))
  const pinned = free.filter((k) => layout.pinned?.includes(k))
  const cols = [
    "code",
    "title",
    ...pinned,
    ...free.filter((k) => !pinned.includes(k)),
  ]
  function changeColumns(next: string[]) {
    setView({ ...view, columns: ["project", ...next] })
    setFieldFilter(
      Object.fromEntries(
        Object.entries(fieldFilter).filter(([k]) =>
          ["code", "title", ...next].includes(k),
        ),
      ),
    )
  }
  function freeze(key: string) {
    setLayout({
      ...layout,
      pinned: pinned.includes(key)
        ? pinned.filter((k) => k !== key)
        : [...pinned, key],
    })
  }
  function sticky(k: string): CSSProperties | undefined {
    if (!pinned.includes(k)) return
    return {
      position: "sticky",
      left: cols
        .slice(0, cols.indexOf(k))
        .reduce((sum, c) => sum + width(c), 32),
    }
  }
  const title = (k: string) => labelOverrides[k] ?? labels.get(k) ?? k
  const width = (k: string) => layout.widths[k] ?? widths[k] ?? 128
  function resize(k: string, w: number) {
    const next = {
      ...layout,
      widths: {
        ...layout.widths,
        [k]: Math.min(560, Math.max(k === "title" ? 145 : 60, Math.round(w))),
      },
    }
    setLayout(next)
  }
  const narrow = usePhone()
  const [phoneTab, setTab] = useState(back?.phoneTab ?? "Alle projecten")
  const [selectMode, setSelectMode] = useState(false)
  const personal =
    narrow && !kanban && !structureMode(new URLSearchParams(location.search))
  const tab = personal ? phoneTab : "Alle projecten"
  const links = useWorkspacePreferences().links
  const recent = useMemo(
    () =>
      new Map(
        links
          .filter((l) => l.kind === "Project" && l.dataSetId === dataset)
          .sort((a, b) => b.visitedAt.localeCompare(a.visitedAt))
          .map((l, i) => [
            l.route.split("/")[2],
            { favorite: l.favorite, index: i },
          ]),
      ),
    [links, dataset],
  )
  const baseRows = useMemo(
    () =>
      rows.filter((r) =>
        Object.entries(fieldFilter).every(
          ([k, s]) => !s || text(r, k).toLowerCase().includes(s.toLowerCase()),
        ),
      ),
    [rows, fieldFilter],
  )
  const filtered =
    tab === "Favorieten"
      ? baseRows.filter((r) => recent.get(r.project.id)?.favorite)
      : tab === "Recent"
        ? baseRows
            .filter((r) => recent.has(r.project.id))
            .sort(
              (a, b) =>
                recent.get(a.project.id)!.index -
                recent.get(b.project.id)!.index,
            )
            .slice(0, 12)
        : baseRows
  const expanded = (id: string, min: number) =>
    level >= min !== exceptions.has(id)
  function toggle(id: string) {
    const next = new Set(exceptions)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setExceptions(next)
  }
  const query = new URLSearchParams(location.search)
  query.delete("record")
  const filterTotal =
    filterCount + Object.values(fieldFilter).filter(Boolean).length
  const restricted = filterTotal > (query.get("weergave") === "all" ? 1 : 0)
  const lines: Line[] = []
  function projects(items: readonly Row[]) {
    for (const row of items) lines.push({ kind: "project", row })
  }
  if (tab === "Recent" || view.grouping === "none") projects(filtered)
  else {
    const groups = groupsOf(state.records)
    const parentOf = (id: UUID) => {
      const parent = groupParent(groups.get(id)!)
      return parent && groups.get(parent)?.code === "H-000" ? null : parent
    }
    const branches = new Map<UUID | null, UUID[]>()
    const direct = new Map<UUID | null, Row[]>()
    const totals = new Map<UUID, Row[]>()
    function include(id: UUID) {
      const parent = parentOf(id)
      if (!totals.has(id)) {
        totals.set(id, [])
        if (!branches.has(parent)) branches.set(parent, [])
        branches.get(parent)!.push(id)
      }
      return parent
    }
    for (const row of filtered) {
      let id: UUID | null = row.project.clusterId ?? row.project.chapterId
      if (groups.get(id)?.code === "H-000") id = null
      if (!direct.has(id)) direct.set(id, [])
      direct.get(id)!.push(row)
      for (let depth = 0; id && depth < 6; depth++) {
        if (!groups.has(id)) break
        const parent = include(id)
        totals.get(id)!.push(row)
        id = parent
      }
    }
    // Empty groups remain available for the first project, except in filtered results.
    if (!restricted && tab !== "Favorieten") {
      for (const g of groups.values()) {
        if (!g.audit.active || g.code === "H-000" || totals.has(g.id)) continue
        include(g.id)
      }
    }
    function visit(parent: UUID | null, depth: number) {
      for (const id of (branches.get(parent) ?? []).sort(
        (a, b) => groups.get(a)!.order - groups.get(b)!.order,
      )) {
        const g = groups.get(id)!
        lines.push({
          kind: depth ? "cluster" : "chapter",
          depth,
          id,
          title: g.title,
          code: g.code,
          rows: totals.get(id)!,
          ...("chapterId" in g ? { link: "/clusters/" + id } : {}),
        })
        if (expanded(id, 3)) visit(id, depth + 1)
      }
      projects(direct.get(parent) ?? [])
    }
    visit(null, 0)
  }
  const visible = lines.flatMap((l) => (l.kind === "project" ? [l.row] : []))
  const mobileList = useRef<HTMLDivElement>(null)
  const restored = useRef(false)
  useLayoutEffect(() => {
    if (!back || restored.current) return
    const list = grid.current ?? mobileList.current
    if (!list || back.route !== "/portfolio" + (query.size ? "?" + query : ""))
      return
    list.scrollTop = back.top
    list.scrollLeft = back.left
    restored.current = true
  })
  function returnContext() {
    const list = grid.current ?? mobileList.current
    const portfolio: PortfolioReturn = {
      dataset,
      route: "/portfolio" + (query.size ? "?" + query : ""),
      ids: (kanban ? filtered : visible).map((r) => r.project.id),
      view,
      top: list?.scrollTop ?? 0,
      left: list?.scrollLeft ?? 0,
      level,
      exceptions: [...exceptions],
      kanban,
      ...(personal ? { phoneTab } : {}),
      filters: fieldFilter,
    }
    return portfolio
  }
  function newProject() {
    const group = query.get("cluster") || query.get("groep")
    const suffix =
      group && group !== "ungrouped"
        ? "?groep=" + encodeURIComponent(group)
        : ""
    navigate("/projects/new" + suffix, {
      state: { portfolio: returnContext() },
    })
  }
  function inspect(id: UUID, direct = false) {
    setSelected(new Set())
    const portfolio = returnContext()
    if (direct) navigate("/projects/" + id, { state: { portfolio } })
    else openProject(id, portfolio)
  }
  const indices = new Map(visible.map((r, i) => [r.project.id, i]))
  const [moveTarget, setMoveTarget] = useState("")
  const checked = visible.filter((r) => selected.has(r.project.id))
  const range = selectionRange(active, anchor, visible, cols)
  const canUndo = history.current.at(-1)?.after === state
  function publish(next: NormalizedDomainState) {
    if (!canUndo) history.current = []
    history.current = [
      ...history.current.slice(-9),
      { before: state, after: next },
    ]
    replace(next)
    setError("")
  }
  function undo() {
    if (!canUndo) return
    const prev = history.current.pop()!
    replace(prev.before)
    const valid = new Set(
      fieldsFor(prev.before.records, "projects").map((f) => "custom:" + f.id),
    )
    const keep = (k: string) => !k.startsWith("custom:") || valid.has(k)
    if (!view.columns.every(keep) || !keep(view.sortBy)) {
      setView({
        ...view,
        columns: view.columns.filter(keep),
        sortBy: keep(view.sortBy) ? view.sortBy : "project",
      })
      setFieldFilter(
        Object.fromEntries(
          Object.entries(fieldFilter).filter(([k]) => keep(k)),
        ),
      )
    }
    setError("")
    setEditing(undefined)
  }
  function commit(changes: Change[]) {
    if (!changes.length) return false
    if (
      changes.length > 1 &&
      !window.confirm(
        `${changes.length} cellen wijzigen in ${new Set(changes.map((c) => c.id)).size} projecten?`,
      )
    )
      return false
    try {
      publish(editPortfolio(state, changes))
      return true
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ongeldige wijziging.")
      return false
    }
  }
  function followCell(c: Cell, requested = false) {
    if (checked.length || !indices.has(c.id)) return
    const shell = grid.current?.closest<HTMLElement>(".app-shell")
    if (
      !requested &&
      (!(shell?.dataset.dock === "open" || shell?.dataset.dock === "full") ||
        window.innerWidth < 960)
    )
      return
    if (
      new URLSearchParams(location.search).get("record") !==
      "project:" + c.id
    )
      openProject(c.id, returnContext(), true)
  }
  useEffect(() => {
    const shell = grid.current?.closest(".app-shell")
    if (!shell || !active) return
    const request = () => followCell(active, true)
    shell.addEventListener("inspector-request", request)
    return () => shell.removeEventListener("inspector-request", request)
  })
  function choose(c: Cell, extend = false, follow = true) {
    if (!extend && follow) followCell(c)
    setAnchor(extend ? (anchor ?? active ?? c) : c)
    setActive(c)
    setContext(undefined)
  }
  function begin(c: Cell, initial?: string) {
    const row = state.indices.projectById.get(c.id)
    if (!row || !editable(c.key)) return
    const raw =
      c.key === "coordinator"
        ? row.coordinatorActorId
        : columnValue(visible[indices.get(c.id)!]!, c.key)
    choose(c)
    setError("")
    setEditing({ ...c, value: initial ?? String(raw ?? "") })
  }
  function end(save: boolean, next?: Cell) {
    if (!editing) return
    const row = state.indices.projectById.get(editing.id)
    if (!row || !indices.has(editing.id)) {
      setEditing(undefined)
      return
    }
    const old =
      editing.key === "coordinator"
        ? row?.coordinatorActorId
        : columnValue(visible[indices.get(editing.id)!]!, editing.key)
    if (
      save &&
      editing.value !== String(old ?? "") &&
      !commit([{ id: editing.id, column: editing.key, value: editing.value }])
    ) {
      requestAnimationFrame(() => editor.current?.focus())
      return
    }
    const target = next ?? editing
    setEditing(undefined)
    setError("")
    if (next || !save) {
      choose(target)
      focus(target)
    }
  }
  function neighbor(c: Cell, dx: number, dy: number, wrap = false) {
    let x = cols.indexOf(c.key) + dx,
      y = (indices.get(c.id) ?? 0) + dy
    if (wrap && x === cols.length) {
      x = 0
      y++
    }
    if (wrap && x < 0) {
      x = cols.length - 1
      y--
    }
    const row = visible[y],
      key = cols[x]
    return row && key ? { id: row.project.id, key } : c
  }
  function moveKey(e: KeyboardEvent, c: Cell) {
    if (e.key === "Escape") {
      e.preventDefault()
      end(false)
      return
    }
    if (e.key === "Enter" || e.key === "Tab") {
      e.preventDefault()
      const delta = e.shiftKey ? -1 : 1
      end(
        true,
        e.key === "Enter" ? neighbor(c, 0, delta) : neighbor(c, delta, 0, true),
      )
    }
  }
  function keyDown(e: KeyboardEvent, c: Cell) {
    if (editing) return
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
      e.preventDefault()
      undo()
      return
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return
    const delta: Record<string, [number, number]> = {
      ArrowDown: [0, 1],
      ArrowUp: [0, -1],
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      Tab: [e.shiftKey ? -1 : 1, 0],
      Enter: [0, 1],
    }
    if (e.key === "Enter" && c.key === "code") {
      e.preventDefault()
      inspect(c.id)
      return
    }
    const d = delta[e.key]
    if (d) {
      const to = neighbor(c, d[0], d[1], e.key === "Tab")
      if (e.key === "Tab" && to === c) return
      e.preventDefault()
      choose(to, e.shiftKey && e.key.startsWith("Arrow"))
      focus(to)
    } else if (e.key === "Escape") {
      setContext(undefined)
      setAnchor(c)
      setError("")
    } else if (e.key === "F2" || e.key.length === 1) {
      e.preventDefault()
      begin(c, e.key === "F2" ? undefined : e.key)
    }
  }
  function options(key: string): [string, string][] | undefined {
    if (key === "coordinator")
      return state.records.actors
        .filter((a) => a.active)
        .map((a) => [a.id, a.displayName])
    const configured = definitions.find((f) => f.column === key)
    if (configured?.strict) return configured.options.map((v) => [v, v])
    const field = fields.find((f) => "custom:" + f.id === key)
    const list =
      key === "status"
        ? projectStatuses
        : key === "size"
          ? projectSizes
          : field?.type === "choice"
            ? field.options
            : field?.type === "boolean"
              ? ["true", "false"]
              : undefined
    return list?.map((x) => [
      x,
      field?.type === "boolean" ? (x === "true" ? "Ja" : "Nee") : x,
    ])
  }
  function input(key: string, cell?: Cell) {
    const opts = options(key)
    const field = definitions.find((f) => f.column === key)
    const suggestions =
      !opts && field?.options.length ? field.options : undefined
    const listId = "portfolio-options-" + (cell ? "cell" : "bulk")
    const props = {
      "aria-label": "Wijzig " + title(key),
      value: cell ? editing!.value : bulk,
      onChange: (
        e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>,
      ) => {
        if (cell) setEditing({ ...cell, value: e.target.value })
        else setBulk(e.target.value)
      },
      ...(cell
        ? {
            autoFocus: true,
            onBlur: () => end(true),
            onKeyDown: (e: KeyboardEvent) => moveKey(e, cell),
          }
        : {}),
    }
    const ref = (el: HTMLInputElement | HTMLSelectElement | null) => {
      if (cell) editor.current = el
    }
    return opts ? (
      <select {...props} ref={ref}>
        {key !== "status" ? (
          <option value="">—</option>
        ) : (
          !cell && (
            <option disabled value="">
              Kies status…
            </option>
          )
        )}
        {cell &&
          field?.strict &&
          props.value &&
          !opts.some(([v]) => v === props.value) && (
            <option value={props.value}>
              {props.value} (bestaande waarde)
            </option>
          )}
        {opts.map(([v, label]) => (
          <option value={v} key={v}>
            {label}
          </option>
        ))}
      </select>
    ) : (
      <>
        <input
          list={suggestions ? listId : undefined}
          {...props}
          ref={ref}
          type={
            key.endsWith("Date") ||
            fields.some((f) => "custom:" + f.id === key && f.type === "date")
              ? "date"
              : "text"
          }
        />
        {suggestions && (
          <datalist id={listId}>
            {suggestions.map((v) => (
              <option key={v} value={v} />
            ))}
          </datalist>
        )}
      </>
    )
  }
  function copy() {
    if (!range) return ""
    return visible
      .slice(range.top, range.bottom + 1)
      .map((r) =>
        cols
          .slice(range.left, range.right + 1)
          .map((k) => text(r, k).replace(/[\r\n\t]/g, " "))
          .join("\t"),
      )
      .join("\n")
  }
  function paste(value: string) {
    if (!active || !range) return
    const changes: Change[] = []
    const matrix = value
      .replace(/\r/g, "")
      .replace(/\n$/, "")
      .split("\n")
      .map((line) => line.split("\t"))
    for (const [dy, line] of matrix.entries())
      for (const [dx, v] of line.entries()) {
        const row = visible[range.top + dy],
          key = cols[range.left + dx]
        if (!row || !key || line.length !== matrix[0]!.length) {
          setError("Het plakbereik past niet in de tabel.")
          return
        }
        changes.push({ id: row.project.id, column: key, value: v })
      }
    commit(changes)
  }
  function select(id: UUID, extend: boolean, toggleOnly: boolean) {
    setBulk("")
    setMoveTarget("")
    const ids = new Set(toggleOnly ? selected : [])
    const start = active ? indices.get(active.id) : undefined
    const to = indices.get(id)!
    if (extend && start !== undefined)
      for (const r of visible.slice(
        Math.min(start, to),
        Math.max(start, to) + 1,
      ))
        ids.add(r.project.id)
    else if (ids.has(id)) ids.delete(id)
    else ids.add(id)
    setSelected(ids)
  }
  function add(data: FormData) {
    const name = String(data.get("name")).trim()
    const id = crypto.randomUUID() as UUID
    try {
      if (
        [...labels.values()].some((l) => l.toLowerCase() === name.toLowerCase())
      )
        throw Error("Deze kolom bestaat al.")
      const next = saveField(state, {
        entity: "projects",
        id,
        type: fieldType,
        name,
        required: false,
        options: String(data.get("options") ?? "")
          .split(";")
          .map((s) => s.trim())
          .filter(Boolean),
        description: "",
        showInDetail: true,
        availableInPortfolio: true,
        order: fields.length,
        archived: false,
      })
      publish(next)
      setView({ ...view, columns: [...view.columns, "custom:" + id] })
      setAdding(false)
      requestAnimationFrame(() => {
        if (grid.current) grid.current.scrollLeft = grid.current.scrollWidth
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : "Controleer het veld.")
    }
  }
  function reorder(target: string) {
    if (
      !drag ||
      drag === target ||
      !view.columns.includes(drag) ||
      !view.columns.includes(target)
    )
      return
    const columns = [...view.columns]
    const end = columns.indexOf(target)
    columns.splice(columns.indexOf(drag), 1)
    columns.splice(end, 0, drag)
    setView({ ...view, columns })
  }
  const canvas = structureMode(query)
  const previousScroll = useRef<{ top: number; left: number } | undefined>(
    undefined,
  )
  const [entry, setEntry] = useState<UUID>()
  const entryInput = useRef<HTMLInputElement>(null)
  const [created, setCreated] = useState<UUID[]>([])
  useEffect(() => {
    setCreated([])
  }, [location.search, fieldFilter])
  function added(ids: UUID[]) {
    setCreated(restricted ? ids : [])
  }
  const hiddenCreation = created.some((id) =>
    state.indices.projectById.has(id)
      ? !filtered.some((row) => row.project.id === id)
      : !canvas &&
        groupsOf(state.records).has(id) &&
        !lines.some((line) => line.kind !== "project" && line.id === id),
  )
  useLayoutEffect(() => {
    if (canvas) {
      setEntry(undefined)
      return
    }
    const list = grid.current ?? mobileList.current
    if (list && previousScroll.current) {
      list.scrollTop = previousScroll.current.top
      list.scrollLeft = previousScroll.current.left
      previousScroll.current = undefined
    }
  }, [canvas])
  function switchMode(mode: string) {
    if (mode.startsWith("/")) {
      navigate(mode)
      return
    }
    const next = structureModes.find(([k]) => k === mode)?.[0]
    if (next !== canvas) {
      const params = new URLSearchParams(query)
      if (next) {
        params.set("structuur", next)
        const list = grid.current ?? mobileList.current
        if (list)
          previousScroll.current = {
            top: list.scrollTop,
            left: list.scrollLeft,
          }
      } else params.delete("structuur")
      navigate(
        { pathname: location.pathname, search: params.toString() },
        { replace: true },
      )
    }
    if (next || mode === "overview") return
    setKanban(mode === "board")
    if (mode !== "board")
      setView({ ...view, grouping: mode === "flat" ? "none" : "hierarchy" })
  }
  function addButton(line: Section) {
    return (
      <button
        className="group-add"
        aria-label={"Toevoegen onder " + line.title}
        title="Project of subgroep toevoegen"
        onClick={() => {
          if (
            entry !== line.id &&
            entry &&
            entryInput.current?.value.trim() &&
            !window.confirm("Niet-bewaarde invoer verwerpen?")
          )
            return
          setEntry(line.id)
          if (!expanded(line.id, 3)) toggle(line.id)
        }}
      >
        ＋
      </button>
    )
  }
  function quickEntry(line: Section) {
    return (
      <GroupEntry
        input={entryInput}
        parent={line.title}
        cancel={() => setEntry(undefined)}
        save={(title, project) => {
          const result = insertStructureNode(state, line.id, title, project)
          publish(result.state)
          setEntry(undefined)
          added([result.id])
        }}
      />
    )
  }
  const mode =
    canvas || (kanban ? "board" : view.grouping === "none" ? "flat" : "tree")
  const bulkKey = active && editable(active.key) ? active.key : "status"
  const reset = () => {
    clear()
    setFieldFilter({})
    setFilterKey("")
  }
  return (
    <div
      className="portfolio-page sheet"
      style={
        {
          "--rh": layout.height + "px",
          "--code": width("code") + "px",
          "--name": width("title") + "px",
        } as CSSProperties
      }
    >
      <h1 className="sr-only">Portfolio</h1>
      <WorkspaceBar>
        <div className={"work-tools" + (personal ? " pp-tools" : "")}>
          <button
            className="switch-view"
            popoverTarget="view-list"
            aria-label="Portfolio weergaven"
          >
            {personal ? "Projecten" : "Portfolio"}{" "}
            <span>
              {canvas
                ? structureModes.find(([key]) => key === canvas)?.[1]
                : (saved?.name ?? template)}
            </span>{" "}
            ⌄
          </button>
          <div id="view-list" className="work-panel" popover="auto">
            {personal && (
              <>
                <button
                  onClick={() => {
                    setSelectMode(!selectMode && !selected.size)
                    setSelected(new Set())
                    closePanel("view-list")
                  }}
                >
                  {selectMode || selected.size
                    ? "Selectie wissen"
                    : "Projecten selecteren"}
                </button>
                <button popoverTarget="column-menu">Kolommen</button>
                <button popoverTarget="view-settings">
                  Weergave instellen
                </button>
                <button
                  onClick={() => {
                    closePanel("view-list")
                    switchMode("boom")
                  }}
                >
                  Structuur beheren
                </button>
              </>
            )}
            <strong>Weergaven</strong>
            <div className="mode-buttons">
              {[
                ["tree", "Structuur"],
                ["flat", "Tabel"],
                ["board", "Kanban"],
              ].map(([key, name]) => (
                <button
                  key={key}
                  aria-pressed={mode === key}
                  onClick={() => {
                    switchMode(key!)
                    closePanel("view-list")
                  }}
                >
                  {name}
                </button>
              ))}
            </div>
            {mode === "tree" && (
              <div className="level-list">
                {["Groepen", "Projecten", "Onderwerpen"]
                  .slice(0, small ? 2 : 3)
                  .map((v, index) => {
                    const i = index === 0 ? 0 : index + 1
                    return (
                      <button
                        key={v}
                        aria-pressed={level === i + 1}
                        aria-label={"Toon " + v}
                        onClick={() => {
                          setLevel(i + 1)
                          setExceptions(new Set())
                          closePanel("view-list")
                        }}
                      >
                        {v}
                      </button>
                    )
                  })}
              </div>
            )}
            <strong>Structuur beheren</strong>
            <div className="mode-buttons">
              {structureModes.map(([key, label]) => (
                <button
                  key={key}
                  aria-pressed={mode === key}
                  onClick={() => {
                    switchMode(key)
                    closePanel("view-list")
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
            {!canvas && (
              <>
                <strong>Projectoverzicht</strong>
                <button
                  onClick={() => {
                    chooseView()
                    closePanel("view-list")
                  }}
                >
                  Standaard
                </button>
                {presets}
                <button
                  onClick={() => switchMode("/planning?weergave=capaciteit")}
                >
                  Teamplanning ↗
                </button>
                {budgetEnabled && (
                  <button onClick={() => switchMode("/budget")}>
                    Financieel ↗
                  </button>
                )}
                {views.length > 0 && <strong>Opgeslagen weergaven</strong>}
                {views.map((v) => (
                  <button
                    key={v.id}
                    aria-pressed={saved?.id === v.id}
                    onClick={() => {
                      chooseView(v.id)
                      closePanel("view-list")
                    }}
                  >
                    {v.name}
                  </button>
                ))}
                <button popoverTarget="view-settings">
                  Weergaven beheren…
                </button>
              </>
            )}
          </div>
          <label className={"context-search" + (search ? " filled" : "")}>
            <Icon name="search" />
            <input
              type="search"
              aria-label="Zoekterm"
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  onSearch("")
                  e.currentTarget.blur()
                }
              }}
              placeholder={
                personal ? "Project, code of locatie…" : "Zoek in portfolio…"
              }
              value={search}
              onChange={(e) => onSearch(e.target.value)}
            />
          </label>
          {!canvas && canUndo && (
            <button
              title="Ongedaan maken (Ctrl+Z)"
              aria-label="Ongedaan maken"
              onClick={undo}
            >
              <Icon name="undo" />
            </button>
          )}
          <button
            aria-label="Filters"
            title="Filters"
            popoverTarget="filter-menu"
          >
            <Icon name="filter" />
            <span>Filters</span>
            {filterTotal > 0 && <b>{filterTotal}</b>}
          </button>
          <div className="work-panel" popover="auto" id="filter-menu">
            <strong>Filters</strong>
            {small && (
              <button
                className="panel-done"
                popoverTarget="filter-menu"
                popoverTargetAction="hide"
              >
                Gereed
              </button>
            )}
            {children}
            {Object.entries(fieldFilter).map(
              ([k, v]) =>
                v && (
                  <button
                    key={k}
                    onClick={() => setFieldFilter({ ...fieldFilter, [k]: "" })}
                  >
                    {title(k)} · {v} ×
                  </button>
                ),
            )}
            {filterTotal > 0 && (
              <button className="reset-all" onClick={reset}>
                Alles wissen
              </button>
            )}
          </div>
          {!canvas && !kanban && (
            <>
              <button
                aria-label="Kolommen"
                popoverTarget="column-menu"
                title="Kolommen"
              >
                <Icon name="columns" />
                <span>Kolommen</span>
              </button>
              <div className="work-panel" popover="auto" id="column-menu">
                <strong>{small ? "Mobiele velden" : "Kolommen"}</strong>
                {small && (
                  <button
                    className="panel-done"
                    popoverTarget="column-menu"
                    popoverTargetAction="hide"
                  >
                    Gereed
                  </button>
                )}
                <ColumnPicker
                  columns={cols.slice(2)}
                  available={available}
                  title={title}
                  mobile={small}
                  phone={phone}
                  setPhone={(phone) => setLayout({ ...layout, phone })}
                  change={changeColumns}
                  freeze={freeze}
                  pinned={pinned}
                  reset={() => setLayout({ ...layout, pinned: [], widths: {} })}
                  add={() => {
                    closePanel("column-menu")
                    setAdding(true)
                  }}
                />
              </div>
            </>
          )}
          <button
            aria-label={canvas ? "Terug naar overzicht" : "Structuur beheren"}
            title={canvas ? "Terug naar overzicht" : "Structuur beheren"}
            onClick={() => switchMode(canvas ? "overview" : "boom")}
          >
            <Icon name={canvas ? "back" : "structure"} />
            <span>{canvas ? "Terug naar overzicht" : "Structuur beheren"}</span>
          </button>
          {!canvas && (
            <>
              <button
                aria-label="Weergave instellen"
                popoverTarget="view-settings"
                title="Weergave instellen"
              >
                <Icon name="sliders" />
                <span>Weergave</span>
              </button>
              <div className="work-panel" popover="auto" id="view-settings">
                <strong>Weergave instellen</strong>
                {small && (
                  <button
                    className="panel-done"
                    popoverTarget="view-settings"
                    popoverTargetAction="hide"
                  >
                    Gereed
                  </button>
                )}
                {!small && !canvas && (
                  <label>
                    Rijhoogte
                    <select
                      aria-label="Rijhoogte"
                      value={layout.height}
                      onChange={(e) =>
                        setLayout({ ...layout, height: Number(e.target.value) })
                      }
                    >
                      <option value={26}>Compact</option>
                      <option value={32}>Standaard</option>
                      <option value={40}>Ruim</option>
                    </select>
                  </label>
                )}
                {settings(
                  Object.fromEntries(
                    Object.entries(fieldFilter)
                      .filter(([, v]) => v)
                      .map(([k, v]) => ["column." + k, v]),
                  ),
                )}
              </div>
            </>
          )}
          {!canvas && (total > 0 || lines.length > 0) && (
            <button
              className="add-project"
              aria-label={total ? "+ Nieuw project" : "Eerste project aanmaken"}
              title="Nieuw project"
              onClick={newProject}
            >
              <Icon name="plus" />
              <span>Project</span>
            </button>
          )}
        </div>
      </WorkspaceBar>

      {personal && (
        <div className="pp-tabs">
          {["Alle projecten", "Recent", "Favorieten"].map((label) => (
            <button
              key={label}
              aria-pressed={tab === label}
              onClick={() => {
                setTab(label)
                setSelected(new Set())
                setSelectMode(false)
                mobileList.current?.scrollTo(0, 0)
              }}
            >
              {label}
            </button>
          ))}
          {(selectMode || !!selected.size) && (
            <button
              onClick={() => {
                setSelectMode(false)
                setSelected(new Set())
              }}
            >
              Klaar
            </button>
          )}
        </div>
      )}
      {menu && (
        <div className="grid-context" style={{ left: menu.x, top: menu.y }}>
          <button
            onClick={() =>
              setView({ ...view, sortBy: menu.key, sortDirection: "asc" })
            }
          >
            Oplopend sorteren
          </button>
          <button
            onClick={() =>
              setView({ ...view, sortBy: menu.key, sortDirection: "desc" })
            }
          >
            Aflopend sorteren
          </button>
          <button onClick={() => setFilterKey(menu.key)}>Kolom filteren</button>
          {available.includes(menu.key) && (
            <>
              <button onClick={() => freeze(menu.key)}>
                {pinned.includes(menu.key)
                  ? "Kolom losmaken"
                  : "Kolom vastzetten"}
              </button>
              <button
                onClick={() =>
                  changeColumns(free.filter((k) => k !== menu.key))
                }
              >
                Kolom verbergen
              </button>
            </>
          )}
          <button onClick={() => setAdding(true)}>Kolom toevoegen</button>
        </div>
      )}
      {error && (
        <div role="alert" className="sheet-error">
          {error}
          <button
            onClick={() => {
              setError("")
              setEditing(undefined)
            }}
          >
            Sluiten
          </button>
        </div>
      )}
      {filterKey && (
        <div className="sheet-edit">
          <label>
            Filter op {title(filterKey)}{" "}
            <input
              autoFocus
              value={fieldFilter[filterKey] ?? ""}
              onChange={(e) =>
                setFieldFilter({ ...fieldFilter, [filterKey]: e.target.value })
              }
              onKeyDown={(e) => {
                if (e.key === "Escape" || e.key === "Enter") setFilterKey("")
              }}
            />
          </label>
          <button onClick={() => setFilterKey("")}>Gereed</button>
          <button
            onClick={() => {
              setFieldFilter({ ...fieldFilter, [filterKey]: "" })
              setFilterKey("")
            }}
          >
            Wissen
          </button>
        </div>
      )}
      {adding && (
        <form
          className="sheet-edit"
          onSubmit={(e) => {
            e.preventDefault()
            add(new FormData(e.currentTarget))
          }}
        >
          <input
            name="name"
            aria-label="Kolomnaam"
            required
            autoFocus
            placeholder="Kolomnaam"
          />
          <FieldTypes value={fieldType} onChange={setFieldType} />
          {fieldType === "choice" && (
            <input
              name="options"
              required
              placeholder="Opties met ; scheiden"
            />
          )}
          <button>Toevoegen</button>
          <button type="button" onClick={() => setAdding(false)}>
            Annuleren
          </button>
        </form>
      )}
      {checked.length > 0 && !canvas && !kanban && (
        <SelectionPanel
          label="Projectselectie"
          count={checked.length}
          clear={() => setSelected(new Set())}
        >
          <small>{sharedValue(checked.map((r) => r.project.title))}</small>
          <select
            aria-label="Kolom voor selectie"
            value={bulkKey}
            onChange={(e) => {
              setBulk("")
              choose({ id: checked[0]!.project.id, key: e.target.value })
            }}
          >
            {cols.filter(editable).map((k) => (
              <option value={k} key={k}>
                {title(k)}
              </option>
            ))}
          </select>
          <span>
            Huidige waarde · {sharedValue(checked.map((r) => text(r, bulkKey)))}
          </span>
          {input(bulkKey)}
          <button
            onClick={() => {
              if (
                commit(
                  checked.map((r) => ({
                    id: r.project.id,
                    column: bulkKey,
                    value: bulk,
                  })),
                )
              )
                setSelected(new Set())
            }}
          >
            Toepassen
          </button>
          <select
            aria-label="Selectie naar groep"
            value={moveTarget}
            onChange={(e) => setMoveTarget(e.target.value)}
          >
            <option value="">Naar groep…</option>
            <option value="top">Hoogste niveau</option>
            {projectGroups(state.records).map((g) => (
              <option key={g.id} value={g.id}>
                {g.label}
              </option>
            ))}
          </select>
          <button
            disabled={!moveTarget}
            onClick={() => {
              try {
                const target =
                  moveTarget === "top" ? null : (moveTarget as UUID)
                let next = state
                for (const { project } of checked)
                  next = orderBefore(
                    moveNode(next, project.id, target),
                    project.id,
                    target,
                  )
                publish(next)
                setSelected(new Set())
                setMoveTarget("")
              } catch (e) {
                setError(
                  e instanceof Error ? e.message : "Verplaatsen mislukt.",
                )
              }
            }}
          >
            Verplaatsen
          </button>
          <button onClick={() => setSelected(new Set())}>
            Selectie opheffen
          </button>
        </SelectionPanel>
      )}
      {hiddenCreation && (
        <div className="sheet-edit" role="status">
          Toegevoegd buiten de huidige selectie.{" "}
          <button
            onClick={() => {
              setCreated([])
              reset()
            }}
          >
            Filters wissen
          </button>
          <button onClick={() => setCreated([])} aria-label="Melding sluiten">
            ×
          </button>
        </div>
      )}
      {canvas ? (
        <StructureExplorer
          rows={filtered}
          mode={canvas}
          onMode={switchMode}
          onAdded={added}
        />
      ) : !total && (!lines.length || kanban) ? (
        <div className="portfolio-first">
          <h2>Nog geen projecten</h2>
          <button className="button button--primary" onClick={newProject}>
            Eerste project aanmaken
          </button>
        </div>
      ) : personal && !filtered.length && tab !== "Alle projecten" ? (
        <div className="sheet-edit">
          {tab === "Favorieten"
            ? "Geen favorieten in deze selectie. Tik op een ster bij Alle projecten."
            : "Geen recent geopende projecten in deze selectie."}
          <button onClick={() => setTab("Alle projecten")}>
            Alle projecten
          </button>
        </div>
      ) : !filtered.length && (!lines.length || kanban) ? (
        <div className="sheet-edit">
          Geen projecten binnen deze selectie{" "}
          <button onClick={reset}>Filters wissen</button>
        </div>
      ) : kanban ? (
        <div ref={mobileList} className="board">
          {projectStatuses.map((status) => {
            const items = filtered.filter((r) => r.project.status === status)
            return (
              <section
                key={status}
                onDragOver={(e) => {
                  if (card) {
                    e.preventDefault()
                    setDrop(status)
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault()
                  if (card)
                    commit([{ id: card, column: "status", value: status }])
                  setCard(undefined)
                  setDrop("")
                }}
                className={drop === status ? "drop" : ""}
              >
                <h2>
                  {status} · {items.length}
                </h2>
                {items.map(({ project: p, coordinator }) => (
                  <article
                    key={p.id}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData("text/plain", p.code)
                      setCard(p.id)
                    }}
                    onDragEnd={() => {
                      setCard(undefined)
                      setDrop("")
                    }}
                  >
                    <button onClick={() => inspect(p.id)}>
                      <b>{p.code}</b> {p.title}
                    </button>
                    {labels.has("coordinator") && (
                      <small>{coordinator?.displayName ?? "—"}</small>
                    )}
                    <select
                      aria-label={"Verplaats " + p.code}
                      value={status}
                      onChange={(e) =>
                        commit([
                          { id: p.id, column: "status", value: e.target.value },
                        ])
                      }
                    >
                      {projectStatuses.map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                  </article>
                ))}
              </section>
            )
          })}
        </div>
      ) : small ? (
        <div
          ref={mobileList}
          className={personal ? "mobile-projects pp-list" : "mobile-projects"}
        >
          {lines.map((line) =>
            line.kind !== "project" ? (
              <Fragment key={line.id}>
                <div className={"mobile-group " + line.kind}>
                  <button
                    className={line.kind}
                    onClick={() => toggle(line.id)}
                    aria-expanded={expanded(line.id, 3)}
                  >
                    {expanded(line.id, 3) ? "▾" : "▸"} {line.title} ·{" "}
                    {line.rows.length}
                  </button>
                  {addButton(line)}
                </div>
                {entry === line.id && quickEntry(line)}
              </Fragment>
            ) : personal ? (
              <PhoneProject
                key={line.row.project.id}
                row={line.row}
                dataSetId={dataset}
                fields={phone
                  .filter((k) => k !== "actions" && k !== "overdue")
                  .map((k) => text(line.row, k))
                  .filter(Boolean)}
                favorite={!!recent.get(line.row.project.id)?.favorite}
                selecting={selectMode || !!selected.size}
                selected={selected.has(line.row.project.id)}
                open={() => inspect(line.row.project.id, true)}
                inspect={() => inspect(line.row.project.id)}
                toggle={() => select(line.row.project.id, false, true)}
              />
            ) : (
              <div className="mobile-selection" key={line.row.project.id}>
                <input
                  type="checkbox"
                  aria-label={line.row.project.code + " selecteren"}
                  checked={selected.has(line.row.project.id)}
                  onChange={() => select(line.row.project.id, false, true)}
                />
                <button
                  className="mobile-row"
                  onClick={() => inspect(line.row.project.id, true)}
                  aria-label={
                    line.row.project.code +
                    " " +
                    line.row.project.title +
                    " journaal openen"
                  }
                >
                  <strong>
                    {line.row.project.code} · {line.row.project.title}
                  </strong>
                  <span>
                    {phone
                      .map((k) => text(line.row, k))
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                  {!phone.includes("overdue") &&
                    line.row.overdueActionCount > 0 && (
                      <b>{line.row.overdueActionCount} te laat</b>
                    )}
                </button>
              </div>
            ),
          )}
        </div>
      ) : (
        <div
          className="sheet-scroll"
          ref={grid}
          role="region"
          aria-label="Projecttabel"
          onCopy={(e) => {
            if (!editing && range && !(e.target instanceof HTMLInputElement)) {
              e.preventDefault()
              e.clipboardData.setData("text/plain", copy())
            }
          }}
          onPaste={(e) => {
            if (!editing && range && !(e.target instanceof HTMLInputElement)) {
              e.preventDefault()
              paste(e.clipboardData.getData("text/plain"))
            }
          }}
        >
          <table style={{ width: cols.reduce((sum, k) => sum + width(k), 68) }}>
            <colgroup>
              <col style={{ width: 32 }} />
              {cols.map((k) => (
                <col
                  key={k}
                  style={{ width: k === "title" ? undefined : width(k) }}
                />
              ))}
              <col style={{ width: 36 }} />
            </colgroup>
            <thead>
              <tr>
                <th>
                  <input
                    type="checkbox"
                    aria-label="Alle zichtbare projecten selecteren"
                    checked={
                      !!visible.length && checked.length === visible.length
                    }
                    onChange={(e) =>
                      setSelected(
                        new Set(e.target.checked ? indices.keys() : []),
                      )
                    }
                  />
                </th>
                {cols.map((k, i) => {
                  const sorted =
                    view.sortBy === k ||
                    (view.sortBy === "project" && k === "code")
                  return (
                    <th
                      key={k}
                      data-col={k}
                      style={sticky(k)}
                      onContextMenu={(e) => {
                        e.preventDefault()
                        setMenu({
                          key: k,
                          x: Math.min(e.clientX, window.innerWidth - 205),
                          y: Math.min(e.clientY, window.innerHeight - 225),
                        })
                      }}
                      className={drop === k ? "drop" : ""}
                      aria-sort={
                        sorted
                          ? view.sortDirection === "asc"
                            ? "ascending"
                            : "descending"
                          : "none"
                      }
                      onDragOver={(e) => {
                        if (i > 1 && drag) {
                          e.preventDefault()
                          setDrop(k)
                        }
                      }}
                      onDrop={(e) => {
                        e.preventDefault()
                        reorder(k)
                        setDrag("")
                        setDrop("")
                      }}
                    >
                      <div>
                        <button
                          draggable={i > 1}
                          onDragStart={(e) => {
                            e.dataTransfer.setData("text/plain", k)
                            setDrag(k)
                          }}
                          onDragEnd={() => {
                            setDrag("")
                            setDrop("")
                          }}
                          title={
                            i > 1
                              ? title(k) +
                                " · klik om te sorteren, sleep om te verplaatsen"
                              : title(k) + " · sorteren"
                          }
                          onClick={() =>
                            setView({
                              ...view,
                              sortBy: k,
                              sortDirection:
                                sorted && view.sortDirection === "asc"
                                  ? "desc"
                                  : "asc",
                            })
                          }
                        >
                          {title(k)}
                          {sorted
                            ? view.sortDirection === "asc"
                              ? " ↑"
                              : " ↓"
                            : ""}
                        </button>
                        <button
                          className={
                            "column-filter" +
                            (fieldFilter[k] ? " filtered" : "")
                          }
                          title={"Filter op " + title(k)}
                          onClick={() => setFilterKey(filterKey === k ? "" : k)}
                        >
                          ▾
                        </button>
                        <span
                          role="separator"
                          aria-label={"Breedte " + title(k)}
                          aria-orientation="vertical"
                          aria-valuenow={width(k)}
                          tabIndex={0}
                          className="resize"
                          onDoubleClick={() => resize(k, widths[k] ?? 128)}
                          onKeyDown={(e) => {
                            if (
                              e.key === "ArrowLeft" ||
                              e.key === "ArrowRight"
                            ) {
                              e.preventDefault()
                              resize(
                                k,
                                width(k) + (e.key === "ArrowRight" ? 10 : -10),
                              )
                            }
                          }}
                          onPointerDown={(e) => {
                            e.preventDefault()
                            e.currentTarget.setPointerCapture(e.pointerId)
                            e.currentTarget.dataset.origin = String(
                              width(k) - e.clientX,
                            )
                          }}
                          onPointerMove={(e) => {
                            if (e.currentTarget.hasPointerCapture(e.pointerId))
                              resize(
                                k,
                                e.clientX +
                                  Number(e.currentTarget.dataset.origin),
                              )
                          }}
                        />
                      </div>
                    </th>
                  )
                })}
                <th>
                  <button
                    aria-label="Kolom toevoegen"
                    title="Kolom toevoegen"
                    onClick={() => setAdding(!adding)}
                  >
                    ＋
                  </button>
                </th>
              </tr>
            </thead>
            <tbody>
              {lines.map((line) => {
                if (line.kind !== "project") {
                  const open = expanded(line.id, 3)
                  return (
                    <Fragment key={line.id}>
                      <tr className={"group " + line.kind}>
                        <td
                          colSpan={3}
                          style={{ paddingLeft: 6 + line.depth * 15 }}
                        >
                          {addButton(line)}
                          <button
                            aria-expanded={open}
                            onClick={() => toggle(line.id)}
                          >
                            {open ? "▾" : "▸"} {line.code} {line.title}{" "}
                            <small>{line.rows.length}</small>
                          </button>
                          {line.link && (
                            <Link
                              to={line.link}
                              aria-label={
                                line.title + " groepsonderwerpen openen"
                              }
                              title="Groepsonderwerpen"
                            >
                              ↗
                            </Link>
                          )}
                        </td>
                        {cols.slice(2).map((k) => (
                          <td key={k} style={sticky(k)} className="numeric">
                            {aggregate(line.rows, k)}
                          </td>
                        ))}
                        <td />
                      </tr>
                      {entry === line.id && (
                        <tr className="inline-group">
                          <td colSpan={3}>{quickEntry(line)}</td>
                          <td colSpan={cols.length - 1} />
                        </tr>
                      )}
                    </Fragment>
                  )
                }
                const row = line.row,
                  p = row.project,
                  id = p.id,
                  index = indices.get(id)!
                const topics =
                  state.indices.topicsByProject
                    .get(id)
                    ?.filter((t) => t.audit.active) ?? []
                const open = expanded(id, 4)
                return (
                  <Fragment key={id}>
                    <tr
                      className={
                        "portfolio-row--project" +
                        (selected.has(id) ? " marked" : "")
                      }
                    >
                      <td>
                        <input
                          aria-label={p.code + " selecteren"}
                          type="checkbox"
                          checked={selected.has(id)}
                          onChange={(e) => {
                            select(
                              id,
                              (e.nativeEvent as MouseEvent).shiftKey,
                              true,
                            )
                            if (!(e.nativeEvent as MouseEvent).shiftKey)
                              choose(
                                { id, key: active?.key ?? "status" },
                                false,
                                false,
                              )
                          }}
                        />
                      </td>
                      {cols.map((key, i) => {
                        const cell = { id, key }
                        const current = same(active, id, key),
                          editingHere = same(editing, id, key)
                        const inRange =
                          range &&
                          index >= range.top &&
                          index <= range.bottom &&
                          i >= range.left &&
                          i <= range.right
                        const value = text(row, key)
                        return (
                          <td
                            key={key}
                            id={cellId(cell)}
                            data-col={key}
                            style={sticky(key)}
                            data-pinned={pinned.includes(key) || undefined}
                            title={value}
                            tabIndex={
                              current || (!range && !index && i === 1) ? 0 : -1
                            }
                            className={[
                              current ? "current" : inRange ? "range" : "",
                              counts.includes(key) || key === "progressPercent"
                                ? "numeric"
                                : "",
                              key === "overdue" && row.overdueActionCount
                                ? "late"
                                : "",
                            ].join(" ")}
                            onClick={(e) => {
                              if (editingHere) return
                              if (e.ctrlKey || e.metaKey)
                                select(id, false, true)
                              choose(cell, e.shiftKey, !e.ctrlKey && !e.metaKey)
                              e.currentTarget.focus()
                            }}
                            onDoubleClick={() => {
                              if (!editingHere) begin(cell)
                            }}
                            onKeyDown={(e) => {
                              if (e.target === e.currentTarget) keyDown(e, cell)
                            }}
                            onContextMenu={(e) => {
                              if (editingHere) return
                              e.preventDefault()
                              choose(cell)
                              e.currentTarget.focus()
                              setContext({
                                x: Math.min(e.clientX, innerWidth - 195),
                                y: Math.min(e.clientY, innerHeight - 191),
                                cell,
                              })
                            }}
                          >
                            {editingHere ? (
                              input(key, cell)
                            ) : key === "code" ? (
                              <button
                                className="code-link"
                                aria-label={
                                  p.code +
                                  " " +
                                  p.title +
                                  " eigenschappen openen"
                                }
                                onClick={(e) => {
                                  e.stopPropagation()
                                  choose(cell, false, false)
                                  inspect(id)
                                }}
                              >
                                {p.code}
                              </button>
                            ) : (
                              <>
                                {key === "title" &&
                                  mode === "tree" &&
                                  topics.length > 0 && (
                                    <button
                                      className="topic-toggle"
                                      aria-label={"Onderwerpen " + p.code}
                                      aria-expanded={open}
                                      onClick={(e) => {
                                        e.stopPropagation()
                                        toggle(id)
                                      }}
                                    >
                                      {open ? "▾" : "▸"}
                                    </button>
                                  )}
                                {key === "status" && (
                                  <i data-status={p.status} />
                                )}
                                {key === "title" ? (
                                  <span className="project-title-text">
                                    {value}
                                  </span>
                                ) : counts.includes(key) && value === "0" ? (
                                  ""
                                ) : (
                                  value
                                )}
                              </>
                            )}
                          </td>
                        )
                      })}
                      <td />
                    </tr>
                    {mode === "tree" &&
                      open &&
                      topics.map((t) => (
                        <tr className="topic-line" key={t.id}>
                          <td colSpan={2} aria-hidden="true" />
                          <td className="topic-info">
                            <Link to={"/projects/" + id + "/topics/" + t.id}>
                              {t.code} · {t.title}
                            </Link>{" "}
                            · {t.status}
                          </td>
                          <td colSpan={cols.length - 1} aria-hidden="true" />
                        </tr>
                      ))}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      {context && (
        <div
          className="grid-context"
          style={{ left: context.x, top: context.y }}
        >
          <button onClick={() => inspect(context.cell.id)}>
            Eigenschappen openen
          </button>
          <button
            disabled={!editable(context.cell.key)}
            onClick={() => begin(context.cell)}
          >
            Bewerken · F2
          </button>
          <button
            onClick={() => {
              navigator.clipboard
                ?.writeText(copy())
                .catch(() => setError("Gebruik Ctrl+C om te kopiëren."))
            }}
          >
            Kopiëren
          </button>
          <button onClick={() => setFilterKey(context.cell.key)}>
            Kolom filteren
          </button>
          <button onClick={undo} disabled={!canUndo}>
            Ongedaan maken
          </button>
        </div>
      )}
      <footer className="sheet-foot">
        <span>
          {filtered.length} van {total} projecten
        </span>
        {!canvas && checked.length > 0 && (
          <span>{checked.length} geselecteerd</span>
        )}
        {filterTotal > 0 && (
          <button onClick={reset}>{filterTotal} filters ×</button>
        )}
      </footer>
    </div>
  )
}
