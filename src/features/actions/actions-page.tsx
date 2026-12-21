import { usePhone } from "../../design-system/components/use-phone"
import { groupRows, views, type ViewMode } from "./action-groups"
import { useActionGrouping } from "./use-action-grouping"
import { PhoneActionList } from "./phone-action-list"
import { revealInspector } from "../../design-system/components/reveal-inspector"
import { OptionalField } from "../custom-fields/native-fields"
import {
  SelectionPanel,
  sharedValue,
} from "../../design-system/components/selection-panel"
import { ScheduleAction } from "./schedule-action"
import { useLocalDay } from "./use-local-day"
import { useEffect, useMemo, useState, useRef } from "react"
import {
  Link,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router-dom"
import {
  addLocalDateDays,
  buildActionListItems,
  filterActionListItems,
  personalPeriods,
  upcomingActionMeetings,
  isActionOpen,
  isActionOverdue,
  type ActionFilters,
  type ActionListItem,
} from "../../application/queries"
import {
  changeAction,
  type ActionContextType,
} from "../../application/services"
import { safeReturnTo } from "../../app/routing"
import { useAppStore } from "../../app/state/app-store"
import {
  Button,
  EmptyState,
  FilterPanel,
  KpiStrip,
  PageHeader,
  ModuleHeading,
  SavedViewsControl,
  TableDisplayControl,
} from "../../design-system/components"
import { useWorkspacePreferences } from "../../app/preferences/workspace-preferences"
import {
  actionStatuses,
  priorities,
  type ActionStatus,
  type UUID,
} from "../../domain"
import { formatLocalDate, todayAsLocalDate } from "../../utils"
import { ActionField } from "./action-field"
import { ActionPanel } from "./action-panel"
import "./actions-page.css"

type OperationalView = "all" | "mine" | "open" | "overdue" | "week" | "waiting"

const scopes = {
  mine: "Mijn acties",
  open: "Alle open acties",
  overdue: "Achterstallig",
  week: "Deze week",
  waiting: "Wacht op beslissing",
  all: "Alles",
} as const
const pageSize = 50

function sourcePath({ action, project, cluster, topic }: ActionListItem) {
  if (action.objectType === "Meeting") return "/meetings/" + action.objectId
  if (project) return "/projects/" + project.id + "/journal?bron=" + action.id
  if (cluster)
    return "/clusters/" + cluster.id + (topic ? "/topics/" + topic.id : "")
  return undefined
}

// Retain only the last departure in this tab, keyed by the router history entry.
let lastSource: { key: string; id: UUID; dataset: string } | undefined
function SourceLink({ item }: { item: ActionListItem }) {
  const location = useLocation()
  const dataset = useAppStore(
    (s) => s.session?.state.records.config[0]?.dataSetId,
  )
  const path = sourcePath(item)
  const label =
    item.action.objectType === "Meeting"
      ? "Overleg · " + item.contextLabel
      : item.project
        ? item.projectLabel
        : (item.cluster?.title ?? item.contextLabel)
  if (!path || !dataset) return <>{label}</>
  return (
    <Link
      className="action-source"
      id={"source-" + item.action.id}
      title={label}
      aria-label={"Open bron van " + item.action.title}
      to={path}
      state={{
        actionsReturn: {
          dataset,
          route: location.pathname + location.search,
          key: location.key,
        },
      }}
      onClick={(event) => {
        if (
          !event.ctrlKey &&
          !event.metaKey &&
          !event.shiftKey &&
          !event.altKey
        )
          lastSource = { key: location.key, id: item.action.id, dataset }
      }}
    >
      {label}
    </Link>
  )
}

interface ActionTableProps {
  items: readonly ActionListItem[]
  onEdit: (actionId: UUID) => void
  onSaved: (message: string) => void
  selectedIds: ReadonlySet<UUID>
  onToggleSelected: (actionId: UUID, extend: boolean) => void
  onToggleAll: (selected: boolean) => void
  hiddenColumns: ReadonlySet<string>
  density: "comfortable" | "compact"
}

const actionTableColumns = [
  { id: "action", label: "Actie", required: true },
  { id: "context", label: "Project / context" },
  { id: "topic", label: "Topic" },
  { id: "owner", label: "Eigenaar" },
  { id: "deadline", label: "Deadline" },
  { id: "followUpDate", label: "Opvolgdatum" },
  { id: "status", label: "Status" },
  { id: "priority", label: "Prioriteit" },
] as const

function ActionTable({
  items,
  onEdit,
  onSaved,
  selectedIds,
  onToggleSelected,
  onToggleAll,
  hiddenColumns,
  density,
}: ActionTableProps) {
  const location = useLocation()
  const [detail, showDetail] = useState<UUID | undefined>(() =>
    lastSource &&
    (location.key === lastSource.key ||
      location.state?.actionsKey === lastSource.key) &&
    useAppStore.getState().session?.state.records.config[0]?.dataSetId ===
      lastSource.dataset
      ? lastSource.id
      : undefined,
  )
  const today = todayAsLocalDate()
  const allSelected =
    items.length > 0 && items.every((item) => selectedIds.has(item.action.id))
  return (
    <div className="actions-table-wrap">
      <table className="actions-table" data-density={density}>
        <thead>
          <tr>
            <th className="actions-table__selection">
              <input
                type="checkbox"
                aria-label="Selecteer alle zichtbare acties"
                checked={allSelected}
                onChange={(event) => onToggleAll(event.target.checked)}
              />
            </th>
            <th>Actie</th>
            {!hiddenColumns.has("context") ? <th>Project / context</th> : null}
            {!hiddenColumns.has("topic") ? <th>Topic</th> : null}
            {!hiddenColumns.has("owner") ? (
              <th data-field="owner">Eigenaar</th>
            ) : null}
            {!hiddenColumns.has("deadline") ? (
              <th data-field="deadline">Deadline</th>
            ) : null}
            {!hiddenColumns.has("followUpDate") && (
              <th data-field="followUpDate">Opvolgdatum</th>
            )}
            {!hiddenColumns.has("status") ? (
              <th data-field="status">Status</th>
            ) : null}
            {!hiddenColumns.has("priority") ? (
              <th data-field="priority">Prioriteit</th>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr
              key={item.action.id}
              data-details={detail === item.action.id}
              className={
                isActionOverdue(item.action, today) ? "is-overdue" : undefined
              }
            >
              <td className="actions-table__selection">
                <input
                  type="checkbox"
                  aria-label={`Selecteer ${item.action.title}`}
                  checked={selectedIds.has(item.action.id)}
                  onChange={(e) =>
                    onToggleSelected(
                      item.action.id,
                      (e.nativeEvent as MouseEvent).shiftKey,
                    )
                  }
                />
              </td>
              <td className="action-title">
                <div className="action-title-line">
                  <button type="button" onClick={() => onEdit(item.action.id)}>
                    <strong>{item.action.title}</strong>
                    <small>{item.action.code}</small>
                  </button>
                  {isActionOpen(item.action) && (
                    <ScheduleAction action={item.action} onSaved={onSaved} />
                  )}
                  <button
                    type="button"
                    className="action-expand"
                    aria-label={"Details van " + item.action.title}
                    aria-expanded={detail === item.action.id}
                    onClick={() =>
                      showDetail(
                        detail === item.action.id ? undefined : item.action.id,
                      )
                    }
                  >
                    {detail === item.action.id ? "Minder" : "Details"}
                  </button>
                </div>
                <span className="action-brief">
                  {[
                    !hiddenColumns.has("owner") && item.owner?.displayName,
                    !hiddenColumns.has("status") && item.action.status,
                    !hiddenColumns.has("deadline") &&
                      item.action.deadline &&
                      "Deadline " + formatLocalDate(item.action.deadline),
                    !hiddenColumns.has("followUpDate") &&
                      item.action.followUpDate &&
                      "Opvolgen " + formatLocalDate(item.action.followUpDate),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </td>
              {!hiddenColumns.has("context") ? (
                <td className="action-context">
                  <SourceLink item={item} />
                </td>
              ) : null}
              {!hiddenColumns.has("topic") ? (
                <td className="action-topic">
                  {item.topic?.title ??
                    (item.action.objectType === "Project"
                      ? "T-000 · Algemeen"
                      : "—")}
                </td>
              ) : null}
              {!hiddenColumns.has("owner") && (
                <td className="action-owner" data-label="Eigenaar">
                  <ActionField
                    action={item.action}
                    field="ownerActorId"
                    onSaved={onSaved}
                  />
                </td>
              )}
              {!hiddenColumns.has("deadline") && (
                <td className="action-deadline" data-label="Deadline">
                  <ActionField
                    action={item.action}
                    field="deadline"
                    onSaved={onSaved}
                  />
                </td>
              )}
              {!hiddenColumns.has("followUpDate") && (
                <td className="action-follow-up" data-label="Opvolgdatum">
                  <ActionField
                    action={item.action}
                    field="followUpDate"
                    onSaved={onSaved}
                  />
                </td>
              )}
              {!hiddenColumns.has("status") && (
                <td className="action-status" data-label="Status">
                  <ActionField
                    action={item.action}
                    field="status"
                    onSaved={onSaved}
                  />
                </td>
              )}
              {!hiddenColumns.has("priority") && (
                <td className="action-priority" data-label="Prioriteit">
                  <ActionField
                    action={item.action}
                    field="priority"
                    onSaved={onSaved}
                  />
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function ActionsPage() {
  const navigate = useNavigate()
  const [searchParameters, setSearchParameters] = useSearchParams()
  const session = useAppStore((state) => state.session)
  const setImportPanelOpen = useAppStore((state) => state.setImportPanelOpen)
  const filters = useMemo<ActionFilters>(() => {
    const status = searchParameters.get("status") ?? ""
    const priority = searchParameters.get("prioriteit") ?? ""
    const dateScope = searchParameters.get("timing") ?? ""
    return {
      meetingId: searchParameters.get("overleg") ?? "",
      search: searchParameters.get("zoeken") ?? "",
      ownerActorId: searchParameters.get("eigenaar") ?? "",
      projectId: searchParameters.get("project") ?? "",
      clusterId: searchParameters.get("cluster") ?? "",
      status: (actionStatuses as readonly string[]).includes(status)
        ? (status as ActionFilters["status"])
        : "",
      priority: (priorities as readonly string[]).includes(priority)
        ? (priority as ActionFilters["priority"])
        : "",
      dateScope: [
        ...Object.keys(personalPeriods),
        "thisWeek",
        "next14",
      ].includes(dateScope)
        ? (dateScope as ActionFilters["dateScope"])
        : "",
    }
  }, [searchParameters])
  const phone = usePhone()
  const [preferred, remember] = useActionGrouping("register")
  const modes = phone
    ? { ...views, deadline: "Per deadline", priority: "Per prioriteit" }
    : views
  const groupBy = searchParameters.get("groep")
  const view: ViewMode =
    groupBy && Object.hasOwn(modes, groupBy)
      ? (groupBy as ViewMode)
      : phone
        ? preferred
        : "list"
  const requestedOperationalView = searchParameters.get("scope")
  const operationalView: OperationalView =
    requestedOperationalView && Object.hasOwn(scopes, requestedOperationalView)
      ? (requestedOperationalView as OperationalView)
      : "open"
  const editingId = (searchParameters.get("actie") || undefined) as
    UUID | undefined
  const requestedObjectType = searchParameters.get("objectType")
  const newObjectType = ["Project", "Cluster", "Topic", "Meeting"].includes(
    requestedObjectType ?? "",
  )
    ? (requestedObjectType as ActionContextType)
    : undefined
  const newObjectId = (searchParameters.get("objectId") || undefined) as
    UUID | undefined
  const newActionContext =
    searchParameters.get("nieuw") === "1" && newObjectType && newObjectId
      ? { objectType: newObjectType, objectId: newObjectId }
      : undefined
  const [statusMessage, setStatusMessage] = useState("")
  const lastChecked = useRef<UUID | undefined>(undefined)
  const [selectedIds, setSelectedIds] = useState<Set<UUID>>(new Set())
  const [bulkStatus, setBulkStatus] = useState<"" | ActionStatus>("")
  const [bulkOwnerId, setBulkOwnerId] = useState("")
  const preferences = useWorkspacePreferences()
  const tablePreference = preferences.tables.actions ?? {
    density: "comfortable" as const,
    hiddenColumns: [],
  }
  const hiddenColumns = useMemo(
    () =>
      new Set([
        ...tablePreference.hiddenColumns,
        ...(
          session?.state.records.config[0]?.customization?.inactiveFields ?? []
        )
          .filter((f) => f.entity === "actions")
          .map((f) => f.key),
      ]),
    [tablePreference.hiddenColumns, session],
  )
  const items = useMemo(
    () => (session ? buildActionListItems(session.state) : []),
    [session],
  )
  const todayKey = useLocalDay()
  const counts = useMemo(
    () =>
      items.reduce(
        (sum, { action }) => {
          if (isActionOpen(action)) sum.open++
          if (isActionOverdue(action, todayKey)) sum.overdue++
          if (action.status === "Wacht op beslissing") sum.waiting++
          return sum
        },
        { open: 0, overdue: 0, waiting: 0 },
      ),
    [items, todayKey],
  )
  const agenda = useMemo(
    () =>
      session ? upcomingActionMeetings(session.state, todayKey) : undefined,
    [session, todayKey],
  )
  const filtered = useMemo(
    () => filterActionListItems(items, filters, todayKey, agenda),
    [filters, items, todayKey, agenda],
  )
  const currentActorId = session?.state.records.config[0]?.currentActorId
  const visible = useMemo(() => {
    const today = todayKey
    return filtered.filter((item) => {
      if (operationalView === "all") return true
      if (operationalView === "mine")
        return (
          isActionOpen(item.action) &&
          item.action.ownerActorId === currentActorId
        )
      if (operationalView === "open") return isActionOpen(item.action)
      if (operationalView === "overdue")
        return isActionOverdue(item.action, today)
      if (operationalView === "waiting")
        return item.action.status === "Wacht op beslissing"
      const day = new Date(`${today}T00:00:00Z`).getUTCDay()
      const endOfWeek = addLocalDateDays(today, day === 0 ? 0 : 7 - day)
      return (
        isActionOpen(item.action) &&
        Boolean(item.action.deadline) &&
        item.action.deadline! >= today &&
        item.action.deadline! <= endOfWeek
      )
    })
  }, [currentActorId, filtered, operationalView, todayKey])
  const location = useLocation()
  const dataset = session?.state.records.config[0]?.dataSetId
  const pageCount = Math.ceil(visible.length / pageSize)
  const page = Math.max(
    1,
    Math.min(
      pageCount,
      Math.trunc(Number(searchParameters.get("pagina"))) || 1,
    ),
  )
  const sorted = useMemo(
    () =>
      phone || view === "list"
        ? visible
        : groupRows(visible, view).flatMap((g) => g.actions),
    [visible, view, phone],
  )
  const pageItems = useMemo(
    () => sorted.slice((page - 1) * pageSize, page * pageSize),
    [sorted, page],
  )
  const groups = useMemo(
    () => (phone || view === "list" ? [] : groupRows(pageItems, view)),
    [pageItems, view, phone],
  )
  const visibleSelectedIds = useMemo(
    () =>
      new Set(
        pageItems
          .filter((item) => selectedIds.has(item.action.id))
          .map((item) => item.action.id),
      ),
    [selectedIds, pageItems],
  )
  useEffect(() => {
    const key =
      location.key === lastSource?.key
        ? location.key
        : location.state?.actionsKey
    if (!lastSource || lastSource.key !== key || lastSource.dataset !== dataset)
      return
    const target = document.getElementById(
      (phone ? "phone-action-" : "source-") + lastSource.id,
    )
    if (target) {
      target.focus({ preventScroll: true })
      target.scrollIntoView?.({ block: "center" })
    }
  }, [location.key, location.state, dataset, phone])

  if (!session) {
    return (
      <div className="actions-page">
        <PageHeader
          eyebrow="Opvolging"
          title="Acties"
          description="Alle verantwoordelijkheden over projecten, clusters, topics en overleg."
        />
        <EmptyState
          title="Open eerst een projectgegevensbestand"
          description="Na import verschijnt hier de volledige actielijst."
          action={
            <Button onClick={() => setImportPanelOpen(true)}>
              JSON openen of nieuw starten
            </Button>
          }
        />
      </div>
    )
  }

  const activeActors = session.state.records.actors.filter(
    (actor) => actor.active && actor.audit.active,
  )
  const activeProjects = session.state.records.projects.filter(
    (project) => project.audit.active,
  )
  const activeClusters = session.state.records.clusters.filter(
    (cluster) => cluster.audit.active,
  )
  const newActionContextLabel =
    newActionContext?.objectType === "Project"
      ? session.state.indices.projectById.get(newActionContext.objectId)?.title
      : newActionContext?.objectType === "Cluster"
        ? session.state.indices.clusterById.get(newActionContext.objectId)
            ?.title
        : newActionContext?.objectType === "Topic"
          ? session.state.indices.topicById.get(newActionContext.objectId)
              ?.title
          : newActionContext?.objectType === "Meeting"
            ? session.state.indices.meetingById.get(newActionContext.objectId)
                ?.title
            : undefined

  const updateFilter = <K extends keyof ActionFilters>(
    field: K,
    value: ActionFilters[K],
  ) => {
    const parameters = new URLSearchParams(searchParameters)
    parameters.delete("pagina")
    const keys: Record<keyof ActionFilters, string> = {
      search: "zoeken",
      meetingId: "overleg",
      ownerActorId: "eigenaar",
      projectId: "project",
      clusterId: "cluster",
      status: "status",
      priority: "prioriteit",
      dateScope: "timing",
    }
    if (value) parameters.set(keys[field], value)
    else parameters.delete(keys[field])
    setSearchParameters(parameters, { replace: true })
  }

  function selectOperationalView(nextView: OperationalView) {
    const parameters = new URLSearchParams(searchParameters)
    parameters.delete("pagina")
    if (nextView === "open") parameters.delete("scope")
    else parameters.set("scope", nextView)
    setSearchParameters(parameters, { replace: true })
  }

  function selectView(nextView: ViewMode) {
    const parameters = new URLSearchParams(searchParameters)
    parameters.delete("pagina")
    if (phone) remember(nextView)
    if (phone || nextView !== "list") parameters.set("groep", nextView)
    else parameters.delete("groep")
    setSearchParameters(parameters, { replace: true })
  }

  function resetFilters() {
    const parameters = new URLSearchParams(searchParameters)
    parameters.delete("pagina")
    for (const key of [
      "zoeken",
      "overleg",
      "eigenaar",
      "project",
      "cluster",
      "status",
      "prioriteit",
      "timing",
      "scope",
    ])
      parameters.delete(key)
    setSearchParameters(parameters, { replace: true })
  }

  const activeFilters = [
    ...(filters.meetingId
      ? [
          {
            id: "overleg",
            label:
              "Overleg · " +
              (session.state.indices.meetingById.get(filters.meetingId as UUID)
                ?.title ?? "Onbekend"),
            onRemove: () => updateFilter("meetingId", ""),
          },
        ]
      : []),
    ...(filters.search
      ? [
          {
            id: "search",
            label: `Zoeken: ${filters.search}`,
            onRemove: () => updateFilter("search", ""),
          },
        ]
      : []),
    ...(filters.ownerActorId
      ? [
          {
            id: "owner",
            label: `Eigenaar: ${session.state.indices.actorById.get(filters.ownerActorId as UUID)?.displayName ?? "Onbekend"}`,
            onRemove: () => updateFilter("ownerActorId", ""),
          },
        ]
      : []),
    ...(filters.projectId
      ? [
          {
            id: "project",
            label: `Project: ${session.state.indices.projectById.get(filters.projectId as UUID)?.code ?? "Onbekend"}`,
            onRemove: () => updateFilter("projectId", ""),
          },
        ]
      : []),
    ...(filters.clusterId
      ? [
          {
            id: "cluster",
            label: `Cluster: ${session.state.indices.clusterById.get(filters.clusterId as UUID)?.title ?? "Onbekend"}`,
            onRemove: () => updateFilter("clusterId", ""),
          },
        ]
      : []),
    ...(filters.status
      ? [
          {
            id: "status",
            label: `Status: ${filters.status}`,
            onRemove: () => updateFilter("status", ""),
          },
        ]
      : []),
    ...(filters.priority
      ? [
          {
            id: "priority",
            label: `Prioriteit: ${filters.priority}`,
            onRemove: () => updateFilter("priority", ""),
          },
        ]
      : []),
    ...(filters.dateScope
      ? [
          {
            id: "timing",
            label: {
              ...personalPeriods,
              thisWeek: "Deze week",
              next14: "Komende 14 dagen",
            }[filters.dateScope],
            onRemove: () => updateFilter("dateScope", ""),
          },
        ]
      : []),
    ...(operationalView !== "open"
      ? [
          {
            id: "scope",
            label: scopes[operationalView],
            onRemove: () => selectOperationalView("open"),
          },
        ]
      : []),
  ]

  function openAction(actionId: UUID) {
    if (editingId === actionId) {
      revealInspector(
        document.querySelector(
          ".app-shell__main .action-panel.record-inspector",
        ),
      )
      return
    }
    const next = new URLSearchParams(searchParameters)
    next.delete("record")
    next.set("actie", actionId)
    setSearchParameters(next)
  }

  function closeAction() {
    if (newActionContext) {
      navigate(safeReturnTo(searchParameters.get("returnTo"), "/actions"))
      return
    }
    const next = new URLSearchParams(searchParameters)
    next.delete("actie")
    setSearchParameters(next, { replace: true })
  }

  function goToPage(page: number) {
    const params = new URLSearchParams(searchParameters)
    params.set("pagina", String(page))
    setSelectedIds(new Set())
    setSearchParameters(params, { replace: true })
  }
  function toggleSelected(actionId: UUID, extend = false) {
    setBulkStatus("")
    setBulkOwnerId("")
    const start = pageItems.findIndex(
      (x) => x.action.id === lastChecked.current,
    )
    const end = pageItems.findIndex((x) => x.action.id === actionId)
    if (extend && start >= 0 && end >= 0) {
      setSelectedIds(
        (prev) =>
          new Set([
            ...prev,
            ...pageItems
              .slice(Math.min(start, end), Math.max(start, end) + 1)
              .map((x) => x.action.id),
          ]),
      )
      return
    }
    lastChecked.current = actionId
    setSelectedIds((current) => {
      const next = new Set(current)
      if (next.has(actionId)) next.delete(actionId)
      else next.add(actionId)
      return next
    })
  }

  function applyBulkChange() {
    if (!visibleSelectedIds.size || (!bulkStatus && !bulkOwnerId)) return
    let state = useAppStore.getState().session!.state
    try {
      for (const actionId of visibleSelectedIds) {
        state = changeAction(state, actionId, {
          ...(bulkOwnerId ? { ownerActorId: bulkOwnerId as UUID } : {}),
          ...(bulkStatus ? { status: bulkStatus } : {}),
        })
      }
      useAppStore.getState().replaceDomainState(state)
      setStatusMessage(
        `${visibleSelectedIds.size} acties bijgewerkt · back-up nodig`,
      )
      setSelectedIds(new Set())
      setBulkStatus("")
      setBulkOwnerId("")
    } catch (error) {
      setStatusMessage(
        error instanceof Error
          ? error.message
          : "De geselecteerde acties konden niet worden bijgewerkt.",
      )
    }
  }

  const filterFields = (
    <>
      <label>
        <span>Eigenaar</span>
        <select
          value={filters.ownerActorId}
          onChange={(event) => updateFilter("ownerActorId", event.target.value)}
        >
          <option value="">Alle eigenaars</option>
          {session.state.records.actors
            .filter(
              (a) => a.active || session.state.indices.actionsByOwner.has(a.id),
            )
            .map((actor) => (
              <option key={actor.id} value={actor.id}>
                {actor.displayName}
              </option>
            ))}
        </select>
      </label>
      <label>
        <span>Project</span>
        <select
          value={filters.projectId}
          onChange={(event) => updateFilter("projectId", event.target.value)}
        >
          <option value="">Alle projecten</option>
          {activeProjects.map((project) => (
            <option key={project.id} value={project.id}>
              {project.code} · {project.title}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span>Cluster</span>
        <select
          value={filters.clusterId}
          onChange={(event) => updateFilter("clusterId", event.target.value)}
        >
          <option value="">Alle clusters</option>
          {activeClusters.map((cluster) => (
            <option key={cluster.id} value={cluster.id}>
              {cluster.title}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span>Status</span>
        <select
          value={filters.status}
          onChange={(event) =>
            updateFilter(
              "status",
              event.target.value as ActionFilters["status"],
            )
          }
        >
          <option value="">Alle statussen</option>
          {actionStatuses.map((status) => (
            <option key={status}>{status}</option>
          ))}
        </select>
      </label>
      <OptionalField entity="actions" name="priority">
        <label>
          <span>Prioriteit</span>
          <select
            value={filters.priority}
            onChange={(event) =>
              updateFilter(
                "priority",
                event.target.value as ActionFilters["priority"],
              )
            }
          >
            <option value="">Alle prioriteiten</option>
            {priorities.map((priority) => (
              <option key={priority}>{priority}</option>
            ))}
          </select>
        </label>
      </OptionalField>
      <label>
        <span>Overleg</span>
        <select
          value={filters.meetingId}
          onChange={(e) => updateFilter("meetingId", e.target.value)}
        >
          <option value="">Alle acties</option>
          {agenda?.selectableMeetings.map((m) => (
            <option key={m.id} value={m.id}>
              {formatLocalDate(m.date)} · {m.title}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span>Timing</span>
        <select
          value={filters.dateScope}
          onChange={(event) =>
            updateFilter(
              "dateScope",
              event.target.value as ActionFilters["dateScope"],
            )
          }
        >
          <option value="">Alle deadlines</option>
          <option value="discussion">Te bespreken</option>
          <option value="followUp">Opvolgen</option>
          <option value="overdue">Achterstallig</option>
          <option value="today">Vandaag</option>
          <option value="laterThisWeek">Later deze week</option>
          <option value="thisWeek">Deze week</option>
          <option value="next14">Komende 14 dagen</option>
          <option value="noDeadline">Zonder deadline</option>
          <option value="waitingDecision">Wacht op beslissing</option>
        </select>
      </label>
    </>
  )
  function groupTable(group: (typeof groups)[number]) {
    return (
      <ActionTable
        items={group.actions}
        onEdit={openAction}
        onSaved={setStatusMessage}
        selectedIds={visibleSelectedIds}
        onToggleSelected={toggleSelected}
        onToggleAll={(selected) =>
          setSelectedIds((current) => {
            const next = new Set(current)
            for (const item of group.actions) {
              if (selected) next.add(item.action.id)
              else next.delete(item.action.id)
            }
            return next
          })
        }
        hiddenColumns={hiddenColumns}
        density={tablePreference.density}
      />
    )
  }
  return (
    <div className="actions-page workspace-page">
      {phone ? (
        <PhoneActionList
          key={[dataset, currentActorId].join(":")}
          today={todayKey}
          visible={visible}
          view={view}
          changeView={selectView}
          groupKey={JSON.stringify([operationalView, filters])}
          filtered={activeFilters.length > 0}
          agenda={agenda}
          query={filters.search}
          setQuery={(text) => updateFilter("search", text)}
          returnId={
            lastSource &&
            lastSource.dataset === dataset &&
            (lastSource.key === location.key ||
              lastSource.key === location.state?.actionsKey)
              ? lastSource.id
              : undefined
          }
          onSaved={setStatusMessage}
          onEdit={openAction}
          source={(item) => <SourceLink item={item} />}
          quick={
            <>
              <button
                aria-pressed={operationalView === "open"}
                onClick={() => selectOperationalView("open")}
              >
                Open {counts.open}
              </button>
              <button
                aria-pressed={operationalView === "overdue"}
                onClick={() =>
                  selectOperationalView(
                    operationalView === "overdue" ? "open" : "overdue",
                  )
                }
              >
                Achterstallig {counts.overdue}
              </button>
              <button
                aria-pressed={operationalView === "waiting"}
                onClick={() =>
                  selectOperationalView(
                    operationalView === "waiting" ? "open" : "waiting",
                  )
                }
              >
                Beslissing {counts.waiting}
              </button>
            </>
          }
          chips={activeFilters
            .filter(
              (f) =>
                f.id !== "search" &&
                !(
                  f.id === "scope" &&
                  ["overdue", "waiting"].includes(operationalView)
                ),
            )
            .map((f) => (
              <button key={f.id} onClick={f.onRemove}>
                {f.label} ×
              </button>
            ))}
          filters={(close) => (
            <>
              <button
                className="phone-option"
                onClick={() => {
                  resetFilters()
                  close()
                }}
              >
                Alle filters wissen
              </button>
              <label>
                Snelle selectie
                <select
                  value={operationalView}
                  onChange={(e) =>
                    selectOperationalView(e.target.value as OperationalView)
                  }
                >
                  {(Object.keys(scopes) as OperationalView[]).map((value) => (
                    <option key={value} value={value}>
                      {scopes[value]}
                    </option>
                  ))}
                </select>
              </label>
              {filterFields}
              <SavedViewsControl page="actions" />
            </>
          )}
        />
      ) : (
        <>
          <ModuleHeading title="Acties" />

          <KpiStrip
            ariaLabel="Actieoverzicht"
            items={[
              {
                id: "visible",
                label: "Zichtbare acties",
                value: visible.length,
                supportingText: `van ${items.length} acties`,
              },
              {
                id: "open",
                label: "Open",
                value: counts.open,
                supportingText: "alle contexten",
              },
              {
                id: "overdue",
                label: "Achterstallig",
                value: counts.overdue,
                supportingText: "aandacht vereist",
                tone: "attention",
              },
              {
                id: "waiting",
                label: "Wacht op beslissing",
                value: counts.waiting,
                supportingText: "open besluitvorming",
              },
            ]}
          />

          {statusMessage ? (
            <p className="actions-status-message" role="status">
              {statusMessage}
            </p>
          ) : null}

          <FilterPanel
            quick={
              <label>
                <span>Zoeken</span>
                <input
                  type="search"
                  value={filters.search}
                  onChange={(event) =>
                    updateFilter("search", event.target.value)
                  }
                  placeholder="Zoek actie of project…"
                />
              </label>
            }
            views={
              <div className="actions-toolbar">
                <fieldset>
                  <legend>Weergave</legend>
                  {(Object.keys(modes) as ViewMode[]).map((key) => (
                    <Button
                      key={key}
                      aria-pressed={view === key}
                      variant={view === key ? "secondary" : "tertiary"}
                      onClick={() => selectView(key)}
                    >
                      {key === "priority" ? "Per prioriteit" : modes[key]}
                    </Button>
                  ))}
                </fieldset>
              </div>
            }
            activeFilters={activeFilters}
            onClear={resetFilters}
            actions={
              <>
                <SavedViewsControl page="actions" />
                <TableDisplayControl
                  table="actions"
                  columns={actionTableColumns}
                />
              </>
            }
          >
            <fieldset className="filter-panel__scope">
              <legend>Snelle selecties</legend>
              {(Object.keys(scopes) as OperationalView[]).map((value) => (
                <Button
                  key={value}
                  variant={operationalView === value ? "secondary" : "tertiary"}
                  onClick={() => selectOperationalView(value)}
                >
                  {scopes[value]}
                </Button>
              ))}
            </fieldset>

            {filterFields}
          </FilterPanel>

          {pageCount > 1 && (
            <nav aria-label="Actiepagina" className="action-pages">
              <Button
                variant="tertiary"
                disabled={page === 1}
                onClick={() => goToPage(page - 1)}
              >
                ← Vorige
              </Button>
              <span>
                {(page - 1) * pageSize + 1}–
                {Math.min(page * pageSize, visible.length)} van {visible.length}
              </span>
              <Button
                variant="tertiary"
                disabled={page === pageCount}
                onClick={() => goToPage(page + 1)}
              >
                Volgende →
              </Button>
            </nav>
          )}
          {visibleSelectedIds.size ? (
            <SelectionPanel
              label="Bulkacties"
              count={visibleSelectedIds.size}
              clear={() => setSelectedIds(new Set())}
            >
              <small>
                Huidige status ·{" "}
                {sharedValue(
                  pageItems
                    .filter((x) => visibleSelectedIds.has(x.action.id))
                    .map((x) => x.action.status),
                )}
              </small>
              <small>
                Huidige eigenaar ·{" "}
                {sharedValue(
                  pageItems
                    .filter((x) => visibleSelectedIds.has(x.action.id))
                    .map(
                      (x) =>
                        session.state.indices.actorById.get(
                          x.action.ownerActorId,
                        )?.displayName ?? "",
                    ),
                )}
              </small>
              <label>
                <span>Status</span>
                <select
                  value={bulkStatus}
                  onChange={(event) =>
                    setBulkStatus(event.target.value as "" | ActionStatus)
                  }
                >
                  <option value="">Ongewijzigd</option>
                  {actionStatuses.map((status) => (
                    <option key={status}>{status}</option>
                  ))}
                </select>
              </label>
              <label>
                <span>Eigenaar</span>
                <select
                  value={bulkOwnerId}
                  onChange={(event) => setBulkOwnerId(event.target.value)}
                >
                  <option value="">Ongewijzigd</option>
                  {activeActors.map((actor) => (
                    <option value={actor.id} key={actor.id}>
                      {actor.displayName}
                    </option>
                  ))}
                </select>
              </label>
              <Button
                onClick={applyBulkChange}
                disabled={!bulkStatus && !bulkOwnerId}
              >
                Wijziging toepassen
              </Button>
              <Button
                variant="tertiary"
                onClick={() => setSelectedIds(new Set())}
              >
                Selectie wissen
              </Button>
            </SelectionPanel>
          ) : null}

          {visible.length ? (
            view !== "list" ? (
              <div className="action-owner-groups">
                {groups.map((group) => (
                  <section key={group.id}>
                    <header>
                      <h2>{group.title}</h2>
                      <span>
                        {group.actions.length}{" "}
                        {group.actions.length === 1 ? "actie" : "acties"}
                      </span>
                    </header>
                    {groupTable(group)}
                  </section>
                ))}
              </div>
            ) : (
              <ActionTable
                items={pageItems}
                onEdit={openAction}
                onSaved={setStatusMessage}
                selectedIds={visibleSelectedIds}
                onToggleSelected={toggleSelected}
                onToggleAll={(selected) =>
                  setSelectedIds(
                    selected
                      ? new Set(pageItems.map((item) => item.action.id))
                      : new Set(),
                  )
                }
                hiddenColumns={hiddenColumns}
                density={tablePreference.density}
              />
            )
          ) : (
            <EmptyState
              title={
                items.length
                  ? "Geen acties binnen deze selectie"
                  : "Nog geen acties"
              }
              description={
                items.length
                  ? "Wis of verruim de filters om andere verantwoordelijkheden te zien."
                  : "Maak een actie aan vanuit een project, topic of overleg. Ze verschijnt hier automatisch."
              }
            />
          )}
        </>
      )}
      {phone && statusMessage && (
        <span className="sr-only" role="status">
          {statusMessage}
        </span>
      )}
      {editingId || (newActionContext && newActionContextLabel) ? (
        <ActionPanel
          key={editingId ?? "new"}
          {...(editingId ? { actionId: editingId } : {})}
          {...(newActionContext
            ? {
                objectType: newActionContext.objectType,
                objectId: newActionContext.objectId,
                ...(phone &&
                currentActorId &&
                searchParameters.get("returnTo")?.split("?")[0] === "/dashboard"
                  ? { initialOwner: currentActorId }
                  : {}),
              }
            : {})}
          contextLabel={newActionContextLabel ?? "Globale actielijst"}
          onClose={closeAction}
        />
      ) : null}
    </div>
  )
}
