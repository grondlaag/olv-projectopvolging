import { useMemo, useState } from "react"
import { useSearchParams } from "react-router-dom"
import {
  buildPortfolioPlanningModel,
  buildResourceCapacity,
  summarizePortfolioPlanning,
  type GlobalPlanningFilters,
  type PlanningRow,
  type PlanningZoom,
  type ResourceCapacityPeriod,
} from "../../application/queries"
import { useAppStore } from "../../app/state/app-store"
import {
  Button,
  EmptyState,
  FilterPanel,
  PageHeader,
  SavedViewsControl,
} from "../../design-system/components"
import {
  planningStatuses,
  projectSizes,
  projectSizeFte,
  type Resource,
  type UUID,
} from "../../domain"
import { todayAsLocalDate } from "../../utils"
import { PlanningGantt, type PlanningDisplayRow } from "./planning-gantt"
import {
  CapacityDetailPanel,
  PlanningCapacityBoard,
} from "./planning-capacity-board"
import { PlanningPropertiesPanel } from "./planning-properties-panel"
import { PlanningSelectionPanel } from "./planning-selection-panel"
import { TopicTimingPanel } from "./topic-timing-panel"
import { ProjectInspector } from "../projects/project-inspector"
import { EntryPanel } from "./project-planning-page"
import "./planning.css"

export function PlanningPage() {
  const [searchParameters, setSearchParameters] = useSearchParams()
  const session = useAppStore((state) => state.session)
  const setImportPanelOpen = useAppStore((state) => state.setImportPanelOpen)
  const filters = useMemo<GlobalPlanningFilters>(
    () => ({
      chapterId: searchParameters.get("hoofdstuk") ?? "",
      clusterId: searchParameters.get("cluster") ?? "",
      projectId: searchParameters.get("project") ?? "",
      status: (planningStatuses as readonly string[]).includes(
        searchParameters.get("status") ?? "",
      )
        ? (searchParameters.get("status") as GlobalPlanningFilters["status"])
        : "",
      ownerActorId: searchParameters.get("eigenaar") ?? "",
      resourceId: searchParameters.get("asset") ?? "",
      roleId: searchParameters.get("rol") ?? "",
      phase: searchParameters.get("fase") ?? "",
      riskOnly: searchParameters.get("risico") === "1",
      delayedOnly: searchParameters.get("overTijd") === "1",
    }),
    [searchParameters],
  )
  const requestedZoom = searchParameters.get("zoom")
  const zoom: PlanningZoom =
    requestedZoom === "week" ||
    requestedZoom === "month" ||
    requestedZoom === "year"
      ? requestedZoom
      : "quarter"
  const [collapsedChapters, setCollapsedChapters] = useState<Set<string>>(
    new Set(),
  )
  const [collapsedClusters, setCollapsedClusters] = useState<Set<string>>(
    new Set(),
  )
  const [expandedProjects, setExpandedProjects] = useState<Set<string>>(
    new Set(),
  )
  const inspectedRowId = searchParameters.get("inspect")
  const [selectedCapacity, setSelectedCapacity] =
    useState<ResourceCapacityPeriod>()
  const [selectedResource, setSelectedResource] = useState<Resource>()
  const [newResourceOpen, setNewResourceOpen] = useState(false)
  const view =
    searchParameters.get("weergave") === "capaciteit" ? "capacity" : "planning"
  const capacityGranularity =
    searchParameters.get("capaciteit") === "month" ? "month" : "week"
  const today = todayAsLocalDate()
  const model = useMemo(
    () =>
      session ? buildPortfolioPlanningModel(session.state, filters, today) : [],
    [filters, session, today],
  )
  const summary = useMemo(
    () => summarizePortfolioPlanning(model, today),
    [model, today],
  )
  const capacity = useMemo(() => {
    if (!session) return []
    const visibleProjectIds = new Set(
      model.flatMap((chapter) =>
        chapter.clusters.flatMap((cluster) =>
          cluster.projects.map((item) => item.project.id),
        ),
      ),
    )
    const selectedResourceId = filters.resourceId || filters.roleId
    return buildResourceCapacity(
      session.state,
      undefined,
      capacityGranularity,
    ).flatMap((period) => {
      if (selectedResourceId && period.resource.id !== selectedResourceId)
        return []
      const breakdown = period.breakdown.filter((item) =>
        visibleProjectIds.has(item.project.id),
      )
      if (!breakdown.length) return []
      const demandFte = breakdown.reduce((sum, item) => sum + item.demandFte, 0)
      const loadPercent =
        period.capacityFte > 0
          ? (demandFte / period.capacityFte) * 100
          : Number.POSITIVE_INFINITY
      return [
        {
          ...period,
          demandFte,
          loadPercent,
          conflict: loadPercent > 100,
          breakdown,
        },
      ]
    })
  }, [capacityGranularity, filters.resourceId, filters.roleId, model, session])
  const rows = useMemo(() => {
    const result: PlanningDisplayRow[] = []
    for (const chapter of model) {
      const chapterProjectCount = chapter.clusters.reduce(
        (count, cluster) => count + cluster.projects.length,
        0,
      )
      result.push({
        id: `chapter:${chapter.chapter.id}`,
        title: `${chapter.chapter.code} · ${chapter.chapter.title}`,
        subtitle: `${chapterProjectCount} projecten`,
        depth: 0,
        kind: "group",
        expanded: !collapsedChapters.has(chapter.chapter.id),
      })
      if (collapsedChapters.has(chapter.chapter.id)) continue
      for (const cluster of chapter.clusters) {
        const clusterKey = `${chapter.chapter.id}:${cluster.id}`
        result.push({
          id: `cluster:${clusterKey}`,
          title: cluster.title,
          subtitle: `${cluster.projects.length} projecten`,
          depth: 1,
          kind: "group",
          expanded: !collapsedClusters.has(clusterKey),
        })
        if (collapsedClusters.has(clusterKey)) continue
        for (const item of cluster.projects) {
          const projectRow = item.rows[0]
          if (!projectRow) continue
          result.push({
            ...projectRow,
            depth: 2,
            subtitle: `${chapter.chapter.title} · ${cluster.title} · ${item.project.code}`,
          })
          if (expandedProjects.has(item.project.id))
            result.push(
              ...item.rows
                .slice(1)
                .map((row) => ({ ...row, depth: 3 as const })),
            )
        }
      }
    }
    return result
  }, [collapsedChapters, collapsedClusters, expandedProjects, model])
  const selectedDisplayRow = inspectedRowId
    ? model
        .flatMap((chapter) =>
          chapter.clusters.flatMap((cluster) =>
            cluster.projects.flatMap((project) => project.rows),
          ),
        )
        .find((row) => row.id === inspectedRowId)
    : undefined
  const selectedRow = selectedDisplayRow

  function selectRow(row?: PlanningRow) {
    const parameters = new URLSearchParams(searchParameters)
    if (row) parameters.set("inspect", row.id)
    else parameters.delete("inspect")
    setSearchParameters(parameters, { replace: !row })
  }

  if (!session) {
    return (
      <div className="planning-page">
        <PageHeader
          eyebrow="Tijd"
          title="Planning"
          description="Portfolio-Gantt met projectperiodes, mijlpalen en getimede topics."
        />
        <EmptyState
          title="Nog geen planning geladen"
          description="Open een bestaand JSON-bestand of start een nieuwe gegevensset."
          action={
            <Button onClick={() => setImportPanelOpen(true)}>
              JSON openen of nieuw starten
            </Button>
          }
        />
      </div>
    )
  }

  const clusters = session.state.records.clusters.filter(
    (cluster) => !filters.chapterId || cluster.chapterId === filters.chapterId,
  )
  const projects = session.state.records.projects.filter(
    (project) =>
      (!filters.chapterId || project.chapterId === filters.chapterId) &&
      (!filters.clusterId || project.clusterId === filters.clusterId),
  )
  const ownerIds = [
    ...session.state.records.planning.flatMap((entry) => {
      const topic = entry.topicId
        ? session.state.indices.topicById.get(entry.topicId)
        : undefined
      return topic?.ownerActorId ? [topic.ownerActorId] : []
    }),
    ...session.state.records.projectPhases.flatMap((phase) =>
      phase.ownerActorId ? [phase.ownerActorId] : [],
    ),
    ...session.state.records.milestones.flatMap((milestone) =>
      milestone.ownerActorId ? [milestone.ownerActorId] : [],
    ),
  ]
  const owners = [
    ...new Map(
      ownerIds.flatMap((actorId) => {
        const owner = session.state.indices.actorById.get(actorId)
        return owner ? [[owner.id, owner] as const] : []
      }),
    ).values(),
  ].sort((left, right) =>
    left.displayName.localeCompare(right.displayName, "nl"),
  )
  const resources = session.state.records.resources
    .filter((resource) => resource.audit.active)
    .sort((left, right) => left.name.localeCompare(right.name, "nl"))

  function patchFilters(patch: Partial<GlobalPlanningFilters>) {
    const next = { ...filters, ...patch }
    const parameters = new URLSearchParams(searchParameters)
    const fields: [keyof GlobalPlanningFilters, string][] = [
      ["chapterId", "hoofdstuk"],
      ["clusterId", "cluster"],
      ["projectId", "project"],
      ["status", "status"],
      ["ownerActorId", "eigenaar"],
      ["resourceId", "asset"],
      ["roleId", "rol"],
      ["phase", "fase"],
    ]
    for (const [field, key] of fields) {
      const value = next[field]
      if (typeof value === "string" && value) parameters.set(key, value)
      else parameters.delete(key)
    }
    if (next.riskOnly) parameters.set("risico", "1")
    else parameters.delete("risico")
    if (next.delayedOnly) parameters.set("overTijd", "1")
    else parameters.delete("overTijd")
    setSearchParameters(parameters, { replace: true })
  }
  function resetFilters() {
    const parameters = new URLSearchParams(searchParameters)
    for (const key of [
      "hoofdstuk",
      "cluster",
      "project",
      "status",
      "eigenaar",
      "asset",
      "rol",
      "fase",
      "risico",
      "overTijd",
    ])
      parameters.delete(key)
    setSearchParameters(parameters, { replace: true })
  }
  const activeFilters = [
    ...(filters.chapterId
      ? [
          {
            id: "chapter",
            label: `Hoofdstuk: ${session.state.indices.chapterById.get(filters.chapterId as UUID)?.title ?? "Onbekend"}`,
            onRemove: () =>
              patchFilters({ chapterId: "", clusterId: "", projectId: "" }),
          },
        ]
      : []),
    ...(filters.clusterId
      ? [
          {
            id: "cluster",
            label: `Cluster: ${session.state.indices.clusterById.get(filters.clusterId as UUID)?.title ?? "Onbekend"}`,
            onRemove: () => patchFilters({ clusterId: "", projectId: "" }),
          },
        ]
      : []),
    ...(filters.projectId
      ? [
          {
            id: "project",
            label: `Project: ${session.state.indices.projectById.get(filters.projectId as UUID)?.code ?? "Onbekend"}`,
            onRemove: () => patchFilters({ projectId: "" }),
          },
        ]
      : []),
    ...(filters.status
      ? [
          {
            id: "status",
            label: `Planningstatus: ${filters.status}`,
            onRemove: () => patchFilters({ status: "" }),
          },
        ]
      : []),
    ...(filters.ownerActorId
      ? [
          {
            id: "owner",
            label: `Eigenaar: ${session.state.indices.actorById.get(filters.ownerActorId as UUID)?.displayName ?? "Onbekend"}`,
            onRemove: () => patchFilters({ ownerActorId: "" }),
          },
        ]
      : []),
    ...(filters.riskOnly
      ? [
          {
            id: "risk",
            label: "Alleen risico",
            onRemove: () => patchFilters({ riskOnly: false }),
          },
        ]
      : []),
    ...(filters.delayedOnly
      ? [
          {
            id: "delayed",
            label: "Alleen over tijd",
            onRemove: () => patchFilters({ delayedOnly: false }),
          },
        ]
      : []),
    ...(filters.resourceId
      ? [
          {
            id: "resource",
            label: `Asset: ${session.state.indices.resourceById.get(filters.resourceId as UUID)?.name ?? "Onbekend"}`,
            onRemove: () => patchFilters({ resourceId: "" }),
          },
        ]
      : []),
    ...(filters.roleId
      ? [
          {
            id: "role",
            label: `Rol: ${session.state.indices.resourceById.get(filters.roleId as UUID)?.name ?? "Onbekend"}`,
            onRemove: () => patchFilters({ roleId: "" }),
          },
        ]
      : []),
    ...(filters.phase
      ? [
          {
            id: "phase",
            label: `Fase bevat: ${filters.phase}`,
            onRemove: () => patchFilters({ phase: "" }),
          },
        ]
      : []),
  ]
  function selectView(value: "planning" | "capacity") {
    const parameters = new URLSearchParams(searchParameters)
    if (value === "capacity") parameters.set("weergave", "capaciteit")
    else parameters.delete("weergave")
    setSearchParameters(parameters, { replace: true })
  }
  function selectCapacityGranularity(value: "week" | "month") {
    const parameters = new URLSearchParams(searchParameters)
    if (value === "month") parameters.set("capaciteit", "month")
    else parameters.delete("capaciteit")
    setSearchParameters(parameters, { replace: true })
  }
  function selectZoom(value: PlanningZoom) {
    const parameters = new URLSearchParams(searchParameters)
    if (value === "quarter") parameters.delete("zoom")
    else parameters.set("zoom", value)
    setSearchParameters(parameters, { replace: true })
  }
  function toggle(
    setter: React.Dispatch<React.SetStateAction<Set<string>>>,
    id: string,
  ) {
    setter((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  return (
    <div className="planning-page workspace-page">
      <PageHeader
        eyebrow="Tijd"
        title="Planning"
        description="Eén uitklapbare portfoliostructuur met de tijdslijn er direct naast."
        actions={
          <div className="planning-header-actions">
            <span className="planning-result-count">
              <strong>{summary.totalProjects}</strong> projecten
            </span>
            <Button
              variant="secondary"
              onClick={() => setNewResourceOpen(true)}
            >
              + Asset
            </Button>
          </div>
        }
      />
      <section
        className="planning-summary planning-summary--portfolio kpi-strip"
        aria-label="Samenvatting portfolioplanning"
      >
        <div>
          <span>Dekking</span>
          <strong>
            {summary.projectsWithPlanning}/{summary.totalProjects}
          </strong>
          <small>{summary.projectsWithoutPlanning} zonder planning</small>
        </div>
        <div>
          <span>Planning</span>
          <strong>{summary.planningItemCount} items</strong>
          <small>{summary.milestoneCount} mijlpalen</small>
        </div>
        <div>
          <span>Aandacht</span>
          <strong>{summary.attentionItemCount}</strong>
          <small>risico, vertraagd of over tijd</small>
        </div>
        <div>
          <span>Capaciteit</span>
          <strong>
            {capacity.filter((item) => item.conflict).length} conflicten
          </strong>
          <small>
            {summary.indicativeFte.toLocaleString("nl-BE")} VTE indicatief
          </small>
        </div>
      </section>
      <FilterPanel
        activeFilters={activeFilters}
        onClear={resetFilters}
        actions={<SavedViewsControl page="planning" />}
      >
        <label>
          <span>Hoofdstuk</span>
          <select
            value={filters.chapterId}
            onChange={(event) =>
              patchFilters({
                chapterId: event.target.value,
                clusterId: "",
                projectId: "",
              })
            }
          >
            <option value="">Alle</option>
            {session.state.records.chapters.map((chapter) => (
              <option value={chapter.id} key={chapter.id}>
                {chapter.title}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Cluster</span>
          <select
            value={filters.clusterId}
            onChange={(event) =>
              patchFilters({ clusterId: event.target.value, projectId: "" })
            }
          >
            <option value="">Alle</option>
            {clusters.map((cluster) => (
              <option value={cluster.id} key={cluster.id}>
                {cluster.title}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Project</span>
          <select
            value={filters.projectId}
            onChange={(event) =>
              patchFilters({ projectId: event.target.value })
            }
          >
            <option value="">Alle</option>
            {projects.map((project) => (
              <option value={project.id} key={project.id}>
                {project.code} · {project.title}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Planningstatus</span>
          <select
            value={filters.status}
            onChange={(event) =>
              patchFilters({
                status: event.target.value as GlobalPlanningFilters["status"],
              })
            }
          >
            <option value="">Alle</option>
            {planningStatuses.map((status) => (
              <option key={status}>{status}</option>
            ))}
          </select>
        </label>
        <label>
          <span>Eigenaar</span>
          <select
            value={filters.ownerActorId}
            onChange={(event) =>
              patchFilters({ ownerActorId: event.target.value })
            }
          >
            <option value="">Alle</option>
            {owners.map((owner) => (
              <option value={owner.id} key={owner.id}>
                {owner.displayName}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Asset</span>
          <select
            value={filters.resourceId ?? ""}
            onChange={(event) =>
              patchFilters({ resourceId: event.target.value, roleId: "" })
            }
          >
            <option value="">Alle</option>
            {resources
              .filter((item) => item.type !== "role")
              .map((item) => (
                <option value={item.id} key={item.id}>
                  {item.name}
                </option>
              ))}
          </select>
        </label>
        <label>
          <span>Rol</span>
          <select
            value={filters.roleId ?? ""}
            onChange={(event) =>
              patchFilters({ roleId: event.target.value, resourceId: "" })
            }
          >
            <option value="">Alle</option>
            {resources
              .filter((item) => item.type === "role")
              .map((item) => (
                <option value={item.id} key={item.id}>
                  {item.name}
                </option>
              ))}
          </select>
        </label>
        <label>
          <span>Fase bevat</span>
          <input
            value={filters.phase ?? ""}
            onChange={(event) => patchFilters({ phase: event.target.value })}
          />
        </label>
        <label className="filter-panel__check">
          <input
            type="checkbox"
            checked={filters.riskOnly}
            onChange={(event) =>
              patchFilters({ riskOnly: event.target.checked })
            }
          />
          <span>Alleen risico</span>
        </label>
        <label className="filter-panel__check">
          <input
            type="checkbox"
            checked={filters.delayedOnly}
            onChange={(event) =>
              patchFilters({ delayedOnly: event.target.checked })
            }
          />
          <span>Alleen over tijd</span>
        </label>
      </FilterPanel>
      <section
        className="planning-resources"
        aria-labelledby="planning-resources-title"
      >
        <div>
          <span>Resourcemanagement</span>
          <h2 id="planning-resources-title">Projectomvang in portefeuille</h2>
          <p>
            Indicatieve gelijktijdige vraag op basis van de gekozen
            XS–XXL-omvang; geen personeelsplanning.
          </p>
        </div>
        <div className="planning-resources__scale">
          {projectSizes.map((size) => (
            <div key={size}>
              <span>{size}</span>
              <strong>{summary.sizeCounts[size]}</strong>
              <small>
                {projectSizeFte[size].toLocaleString("nl-BE")} VTE/project
              </small>
            </div>
          ))}
        </div>
      </section>
      {model.length ? (
        <>
          <section
            className="planning-canvas"
            aria-labelledby="portfolio-gantt-title"
          >
            <header className="planning-canvas__header">
              <div>
                <span>{view === "planning" ? "Tijdslijn" : "Belasting"}</span>
                <h2 id="portfolio-gantt-title">
                  {view === "planning"
                    ? "Portfolio-Gantt"
                    : "Portfoliocapaciteit"}
                </h2>
              </div>
              <fieldset className="planning-view-switch">
                <legend>Weergave</legend>
                <Button
                  variant={view === "planning" ? "primary" : "tertiary"}
                  onClick={() => selectView("planning")}
                >
                  Planning
                </Button>
                <Button
                  variant={view === "capacity" ? "primary" : "tertiary"}
                  onClick={() => selectView("capacity")}
                >
                  Capaciteit
                </Button>
              </fieldset>
              {view === "planning" ? (
                <fieldset className="planning-zoom">
                  <legend>Zoom</legend>
                  {(["week", "month", "quarter", "year"] as const).map(
                    (value) => (
                      <label key={value}>
                        <input
                          type="radio"
                          name="portfolio-zoom"
                          checked={zoom === value}
                          onChange={() => selectZoom(value)}
                        />
                        <span>
                          {
                            {
                              week: "Week",
                              month: "Maand",
                              quarter: "Kwartaal",
                              year: "Jaar",
                            }[value]
                          }
                        </span>
                      </label>
                    ),
                  )}
                </fieldset>
              ) : (
                <fieldset className="planning-zoom">
                  <legend>Capaciteitsperiode</legend>
                  {(["week", "month"] as const).map((value) => (
                    <label key={value}>
                      <input
                        type="radio"
                        name="capacity-granularity"
                        checked={capacityGranularity === value}
                        onChange={() => selectCapacityGranularity(value)}
                      />
                      <span>{value === "week" ? "Week" : "Maand"}</span>
                    </label>
                  ))}
                </fieldset>
              )}
            </header>
            {view === "planning" ? (
              <PlanningGantt
                rows={rows}
                zoom={zoom}
                today={today}
                expandedProjectIds={expandedProjects}
                onToggleGroup={(rowId) => {
                  if (rowId.startsWith("chapter:")) {
                    toggle(setCollapsedChapters, rowId.slice(8))
                  } else if (rowId.startsWith("cluster:")) {
                    toggle(setCollapsedClusters, rowId.slice(8))
                  }
                }}
                onToggleProject={(projectId) =>
                  toggle(setExpandedProjects, projectId)
                }
                onSelectRow={(row) => {
                  selectRow(row)
                }}
              />
            ) : (
              <>
                <section
                  className="planning-asset-register"
                  aria-label="Assetregister"
                >
                  <header>
                    <div>
                      <strong>Assetregister</strong>
                      <small>
                        {resources.length} actieve personen, rollen en assets
                      </small>
                    </div>
                    <Button
                      variant="secondary"
                      onClick={() => setNewResourceOpen(true)}
                    >
                      + Asset
                    </Button>
                  </header>
                  {resources.length ? (
                    <div className="planning-asset-register__items">
                      {resources.map((resource) => (
                        <button
                          type="button"
                          key={resource.id}
                          onClick={() => setSelectedResource(resource)}
                        >
                          <strong>{resource.name}</strong>
                          <small>
                            {resource.type} · {resource.projectAvailabilityFte}{" "}
                            VTE · {resource.weeklyCapacityHours} u/week
                          </small>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p>
                      Nog geen assets. Voeg een persoon, rol, ruimte of
                      uitrusting toe.
                    </p>
                  )}
                </section>
                <PlanningCapacityBoard
                  periods={capacity}
                  granularity={capacityGranularity}
                  onSelect={setSelectedCapacity}
                  onSelectResource={(period) =>
                    setSelectedResource(period.resource)
                  }
                />
              </>
            )}
          </section>
        </>
      ) : (
        <EmptyState
          title="Geen planning binnen deze selectie"
          description="Pas de filters aan om projecten en planningitems zichtbaar te maken."
          action={
            <Button variant="secondary" onClick={resetFilters}>
              Filters wissen
            </Button>
          }
        />
      )}
      {selectedRow?.kind === "project" ? (
        <ProjectInspector
          key={selectedRow.projectId}
          projectId={selectedRow.projectId}
          onClose={() => selectRow()}
        />
      ) : selectedRow?.phase ? (
        <PlanningPropertiesPanel
          key={selectedRow.id}
          projectId={selectedRow.projectId}
          kind="phase"
          phase={selectedRow.phase}
          onClose={() => selectRow()}
          onSaved={() => undefined}
        />
      ) : selectedRow?.milestone ? (
        <PlanningPropertiesPanel
          key={selectedRow.id}
          projectId={selectedRow.projectId}
          kind="milestone"
          milestone={selectedRow.milestone}
          onClose={() => selectRow()}
          onSaved={() => undefined}
        />
      ) : selectedRow?.entry && selectedRow.topic ? (
        <TopicTimingPanel
          key={selectedRow.id}
          topic={selectedRow.topic}
          planning={selectedRow.entry}
          onClose={() => selectRow()}
          onSaved={() => undefined}
        />
      ) : selectedRow?.entry ? (
        <EntryPanel
          key={selectedRow.id}
          projectId={selectedRow.projectId}
          mode={selectedRow.entry.isMilestone ? "milestone" : "custom"}
          entry={selectedRow.entry}
          onClose={() => selectRow()}
          onSaved={() => selectRow()}
        />
      ) : selectedRow ? (
        <PlanningSelectionPanel row={selectedRow} onClose={() => selectRow()} />
      ) : null}
      {selectedCapacity ? (
        <CapacityDetailPanel
          period={selectedCapacity}
          onClose={() => setSelectedCapacity(undefined)}
        />
      ) : null}
      {selectedResource ? (
        <PlanningPropertiesPanel
          kind="resource"
          resource={selectedResource}
          onClose={() => setSelectedResource(undefined)}
          onSaved={() => setSelectedResource(undefined)}
        />
      ) : null}
      {newResourceOpen ? (
        <PlanningPropertiesPanel
          kind="resource"
          onClose={() => setNewResourceOpen(false)}
          onSaved={() => setNewResourceOpen(false)}
        />
      ) : null}
    </div>
  )
}
