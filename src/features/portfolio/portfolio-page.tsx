import { StructureExplorer } from "../structure/explorer"
import { portfolioReturn, type PortfolioReturn } from "./portfolio-return"
import { PortfolioGrid } from "./portfolio-grid"
import { readLayout, layoutKey } from "./grid-layout"
import { sortAndFilterRows } from "../../application/queries/custom-portfolio-query"
import {
  customization,
  fieldsFor,
  portfolioColumns,
  selectPortfolioView,
} from "../../application/services/customization-service"
import { emptyPortfolioView, PortfolioViewControls } from "./portfolio-views"
import { useDeferredValue, useEffect, useMemo, useState, useRef } from "react"
import { useSearchParams, useLocation } from "react-router-dom"
import {
  buildPortfolioRows,
  defaultPortfolioFilters,
  filterPortfolioRows,
  getPortfolioFilterOptions,
  type PortfolioFilters,
  type PortfolioScope,
} from "../../application/queries"
import { useAppStore } from "../../app/state/app-store"
import {
  Button,
  EmptyState,
  FilterPanel,
  PageHeader,
} from "../../design-system/components"
import type { UUID } from "../../domain"
import { todayAsLocalDate } from "../../utils"
import "./portfolio-page.css"

const parameterNames: Record<keyof PortfolioFilters, string> = {
  search: "zoek",
  scope: "weergave",
  chapterId: "hoofdstuk",
  clusterId: "cluster",
  status: "status",
  phase: "fase",
  site: "site",
  location: "locatie",
  department: "afdeling",
  coordinatorActorId: "coordinator",
}

function scope(value: string | null): PortfolioScope {
  return value === "closed" || value === "all" ? value : "open"
}

function filtersFromParameters(parameters: URLSearchParams): PortfolioFilters {
  return {
    search: parameters.get(parameterNames.search) ?? "",
    scope: scope(parameters.get(parameterNames.scope)),
    chapterId: parameters.get(parameterNames.chapterId) ?? "",
    clusterId: parameters.get(parameterNames.clusterId) ?? "",
    status: parameters.get(parameterNames.status) ?? "",
    phase: parameters.get(parameterNames.phase) ?? "",
    site: parameters.get(parameterNames.site) ?? "",
    location: parameters.get(parameterNames.location) ?? "",
    department: parameters.get(parameterNames.department) ?? "",
    coordinatorActorId: parameters.get(parameterNames.coordinatorActorId) ?? "",
  }
}

function parametersFromFilters(filters: PortfolioFilters): URLSearchParams {
  const parameters = new URLSearchParams()
  for (const [key, parameterName] of Object.entries(parameterNames) as [
    keyof PortfolioFilters,
    string,
  ][]) {
    const value = filters[key]
    if (!value || value === defaultPortfolioFilters[key]) continue
    parameters.set(parameterName, value)
  }
  return parameters
}

interface FilterSelectProps {
  label: string
  value: string
  options: readonly { value: string; label: string }[]
  onChange: (value: string) => void
}

function FilterSelect({ label, value, options, onChange }: FilterSelectProps) {
  return (
    <label>
      <span>{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">Alle</option>
        {options.map((option) => (
          <option value={option.value} key={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  )
}

export function PortfolioPage() {
  const dataSetId = useAppStore(
    (s) => s.session?.state.records.config[0]?.dataSetId,
  )
  return <PortfolioWorkspace key={dataSetId ?? "empty"} />
}

function PortfolioWorkspace() {
  const session = useAppStore((state) => state.session)
  const filters = useAppStore((state) => state.portfolioFilters)
  const setFilters = useAppStore((state) => state.setPortfolioFilters)
  const setImportPanelOpen = useAppStore((state) => state.setImportPanelOpen)
  const [searchParameters, setSearchParameters] = useSearchParams()
  const parameterString = searchParameters.toString()
  const location = useLocation()
  const [initialView] = useState(() => {
    const back =
      session &&
      portfolioReturn(
        location.state,
        session.state.records.config[0]!.dataSetId,
      )
    if (back) return back.view
    const data = session ? customization(session.state.records) : undefined
    const saved = data?.portfolioViews.find(
      (v) => v.id === data.selectedPortfolioViewId,
    )
    if (saved) return saved
    const base = emptyPortfolioView()
    if (!session) return base
    const local = readLayout(
      layoutKey(session.state.records.config[0]!.dataSetId),
    )
    return {
      ...base,
      columns: local.order?.length ? local.order : base.columns,
      sortBy: local.sort ?? base.sortBy,
      sortDirection: local.direction ?? base.sortDirection,
    }
  })
  const [view, setView] = useState(initialView)
  const firstLoad = useRef(true)
  useEffect(() => {
    const parameters = new URLSearchParams(parameterString)
    const hasExplicitFilters = Object.values(parameterNames).some((name) =>
      parameters.has(name),
    )
    if (firstLoad.current && !hasExplicitFilters && initialView.name) {
      const restored = {
        ...defaultPortfolioFilters,
        ...initialView.filters,
      } as PortfolioFilters
      setFilters(restored)
      const restoredParameters = parametersFromFilters(restored)
      const record = parameters.get("record")
      if (record) restoredParameters.set("record", record)
      setSearchParameters(restoredParameters, { replace: true })
    } else
      setFilters(filtersFromParameters(new URLSearchParams(parameterString)))
    firstLoad.current = false
  }, [parameterString, setFilters, initialView, setSearchParameters])
  const customFields = useMemo(
    () => (session ? fieldsFor(session.state.records, "projects") : []),
    [session],
  )
  const columnLabels = new Map([
    ...Object.entries(portfolioColumns),
    ...customFields
      .filter((f) => !f.archived && f.availableInPortfolio)
      .map((f) => [`custom:${f.id}`, f.name] as [string, string]),
  ])
  const rows = useMemo(
    () =>
      session ? buildPortfolioRows(session.state, todayAsLocalDate()) : [],
    [session],
  )
  const filterOptions = useMemo(() => getPortfolioFilterOptions(rows), [rows])
  const deferredSearch = useDeferredValue(filters.search)
  const filteredRows = useMemo(
    () =>
      sortAndFilterRows(
        filterPortfolioRows(rows, { ...filters, search: deferredSearch }),
        view,
        customFields,
      ),
    [deferredSearch, filters, rows, view, customFields],
  )
  const currentActorId = session?.state.records.config[0]?.currentActorId
  const activeFilterEntries = useMemo(() => {
    if (!session) return []
    const labels: Partial<Record<keyof PortfolioFilters, string | undefined>> =
      {
        chapterId: session.state.indices.chapterById.get(
          filters.chapterId as UUID,
        )?.title,
        clusterId:
          filters.clusterId === "without-cluster"
            ? "Zonder cluster"
            : session.state.indices.clusterById.get(filters.clusterId as UUID)
                ?.title,
        status: filters.status,
        phase: filters.phase,
        site: filters.site,
        location: filters.location,
        department: filters.department,
        coordinatorActorId: session.state.indices.actorById.get(
          filters.coordinatorActorId as UUID,
        )?.displayName,
      }
    return (
      [
        "chapterId",
        "clusterId",
        "status",
        "phase",
        "site",
        "location",
        "department",
        "coordinatorActorId",
      ] as const
    ).flatMap((key) =>
      filters[key] ? [{ key, label: labels[key] ?? filters[key] }] : [],
    )
  }, [filters, session])

  function updateFilters(patch: Partial<PortfolioFilters>) {
    const next = { ...filters, ...patch }
    setFilters(next)
    const parameters = parametersFromFilters(next)
    const selectedRecord = searchParameters.get("record")
    if (selectedRecord) parameters.set("record", selectedRecord)
    setSearchParameters(parameters, { replace: true })
  }

  function chooseView(id?: UUID) {
    const current = useAppStore.getState().session?.state
    if (!current) return
    const selected =
      customization(current.records).portfolioViews.find((v) => v.id === id) ??
      emptyPortfolioView()
    if (!id) {
      const local = readLayout(layoutKey(current.records.config[0]!.dataSetId))
      if (local.order?.length) selected.columns = local.order
      selected.sortBy = local.sort ?? selected.sortBy
      selected.sortDirection = local.direction ?? selected.sortDirection
    }
    setView(selected)
    updateFilters({
      ...defaultPortfolioFilters,
      ...selected.filters,
    } as PortfolioFilters)
    if (customization(current.records).selectedPortfolioViewId !== id)
      useAppStore
        .getState()
        .replaceDomainState(selectPortfolioView(current, id))
  }

  function inspectProject(projectId: UUID, portfolio: PortfolioReturn) {
    const next = new URLSearchParams(searchParameters)
    next.set("record", `project:${projectId}`)
    setSearchParameters(next, { state: { portfolio } })
  }

  const activeFilters = [
    ...customFields
      .filter(
        (f) =>
          !f.archived && f.availableInPortfolio && view.customFilters[f.id],
      )
      .map((f) => ({
        id: `custom:${f.id}`,
        label: `${f.name}: ${view.customFilters[f.id]}`,
        onRemove: () =>
          setView({
            ...view,
            customFilters: { ...view.customFilters, [f.id]: "" },
          }),
      })),
    ...(filters.search
      ? [
          {
            id: "search",
            label: `Zoeken: ${filters.search}`,
            onRemove: () => updateFilters({ search: "" }),
          },
        ]
      : []),
    ...(filters.scope !== defaultPortfolioFilters.scope
      ? [
          {
            id: "scope",
            label: `Projecten: ${filters.scope === "closed" ? "Gesloten" : "Alles"}`,
            onRemove: () =>
              updateFilters({ scope: defaultPortfolioFilters.scope }),
          },
        ]
      : []),
    ...activeFilterEntries.map((entry) => ({
      id: entry.key,
      label: entry.label,
      onRemove: () => updateFilters({ [entry.key]: "" }),
    })),
  ]

  if (!session) {
    return (
      <div className="portfolio-page">
        <PageHeader
          eyebrow="Projectstructuur"
          title="Portfolio"
          description="Hoofdstukken, clusters en projecten in één scanbare structuur."
        />
        <div className="portfolio-page__empty">
          <EmptyState
            title="Nog geen portfolio geladen"
            description="Open een bestaand JSON-bestand of start een nieuwe gegevensset."
            action={
              <Button onClick={() => setImportPanelOpen(true)}>
                JSON openen of nieuw starten
              </Button>
            }
          />
        </div>
      </div>
    )
  }

  if (searchParameters.has("structuur"))
    return (
      <StructureExplorer
        rows={filteredRows}
        initialGraph={searchParameters.get("structuur") === "grafisch"}
        table={() => {
          const params = new URLSearchParams(searchParameters)
          params.delete("structuur")
          setSearchParameters(params)
        }}
      />
    )
  return (
    <PortfolioGrid
      presets={
        <>
          {[
            {
              name: "Bouwoverleg",
              columns: [
                "project",
                "coordinator",
                "phase",
                "plannedEndDate",
                "topics",
                "actions",
                "overdue",
              ],
              sortBy: "plannedEndDate",
            },
            {
              name: "Directie",
              columns: [
                "project",
                "status",
                "size",
                "coordinator",
                "plannedEndDate",
                "progressPercent",
                "overdue",
              ],
              sortBy: "plannedEndDate",
            },
            {
              name: "Aandachtspunten",
              columns: [
                "project",
                "status",
                "coordinator",
                "plannedEndDate",
                "overdue",
                "actions",
                "topics",
              ],
              sortBy: "overdue",
            },
          ].map((preset) => (
            <button
              key={preset.name}
              onClick={() => {
                setView({
                  ...emptyPortfolioView(),
                  ...preset,
                  grouping: preset.sortBy === "overdue" ? "none" : "hierarchy",
                  sortDirection: preset.sortBy === "overdue" ? "desc" : "asc",
                })
                updateFilters(defaultPortfolioFilters)
              }}
            >
              {preset.name}
            </button>
          ))}
        </>
      }
      key={view.id}
      settings={(extra: Record<string, string>) => (
        <PortfolioViewControls
          view={{
            ...view,
            filters: {
              ...Object.fromEntries(
                Object.entries(filters).filter(
                  ([key]) => !key.startsWith("column."),
                ),
              ),
              ...extra,
            },
          }}
          fields={customFields}
          onChange={setView}
          onSelect={chooseView}
        />
      )}
      chooseView={chooseView}
      rows={filteredRows}
      total={rows.length}
      view={view}
      setView={setView}
      fields={customFields}
      labels={columnLabels}
      inspect={inspectProject}
      filterCount={activeFilters.length}
      search={filters.search}
      onSearch={(search) => updateFilters({ search })}
      clear={() => {
        updateFilters(defaultPortfolioFilters)
        setView({ ...view, customFilters: {} })
      }}
    >
      <FilterPanel
        defaultOpen
        activeFilters={activeFilters}
        onClear={() => {
          updateFilters(defaultPortfolioFilters)
          setView({ ...view, customFilters: {} })
        }}
        actions={
          <div className="filter-panel__presets" aria-label="Snelle selecties">
            <span>Snelle selecties</span>
            <Button
              variant="tertiary"
              disabled={!currentActorId}
              onClick={() =>
                updateFilters({
                  ...defaultPortfolioFilters,
                  coordinatorActorId: currentActorId ?? "",
                })
              }
            >
              Mijn projecten
            </Button>
            <Button
              variant="tertiary"
              onClick={() =>
                updateFilters({
                  ...defaultPortfolioFilters,
                  clusterId: "without-cluster",
                })
              }
            >
              Zonder cluster
            </Button>
            <Button
              variant="tertiary"
              onClick={() => updateFilters(defaultPortfolioFilters)}
            >
              Alle open projecten
            </Button>
          </div>
        }
      >
        <label>
          <span>Projecten</span>
          <select
            value={filters.scope}
            onChange={(event) =>
              updateFilters({ scope: event.target.value as PortfolioScope })
            }
          >
            <option value="open">Open</option>
            <option value="closed">Gesloten</option>
            <option value="all">Alles</option>
          </select>
        </label>
        <FilterSelect
          label="Hoofdstuk"
          value={filters.chapterId}
          options={filterOptions.chapters.map((item) => ({
            value: item.id,
            label: item.title,
          }))}
          onChange={(chapterId) => updateFilters({ chapterId, clusterId: "" })}
        />
        <FilterSelect
          label="Cluster"
          value={filters.clusterId}
          options={[
            { value: "without-cluster", label: "Zonder cluster" },
            ...filterOptions.clusters
              .filter(
                (item) =>
                  !filters.chapterId || item.chapterId === filters.chapterId,
              )
              .map((item) => ({ value: item.id, label: item.title })),
          ]}
          onChange={(clusterId) => updateFilters({ clusterId })}
        />
        <FilterSelect
          label="Status"
          value={filters.status}
          options={filterOptions.statuses.map((value) => ({
            value,
            label: value,
          }))}
          onChange={(status) => updateFilters({ status })}
        />
        <FilterSelect
          label="Fase"
          value={filters.phase}
          options={filterOptions.phases.map((value) => ({
            value,
            label: value,
          }))}
          onChange={(phase) => updateFilters({ phase })}
        />
        <FilterSelect
          label="Site"
          value={filters.site}
          options={filterOptions.sites.map((value) => ({
            value,
            label: value,
          }))}
          onChange={(site) => updateFilters({ site })}
        />
        <FilterSelect
          label="Locatie"
          value={filters.location}
          options={filterOptions.locations.map((value) => ({
            value,
            label: value,
          }))}
          onChange={(location) => updateFilters({ location })}
        />
        <FilterSelect
          label="Afdeling"
          value={filters.department}
          options={filterOptions.departments.map((value) => ({
            value,
            label: value,
          }))}
          onChange={(department) => updateFilters({ department })}
        />
        <FilterSelect
          label="Projectcoördinator"
          value={filters.coordinatorActorId}
          options={filterOptions.coordinators.map((item) => ({
            value: item.id,
            label: item.displayName,
          }))}
          onChange={(coordinatorActorId) =>
            updateFilters({ coordinatorActorId })
          }
        />
      </FilterPanel>
    </PortfolioGrid>
  )
}
