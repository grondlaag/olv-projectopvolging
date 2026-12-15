import { groupPath } from "../../application/queries/project-groups"
import { groupsOf } from "../../application/services/group-validation"
import { projectFields } from "../../application/services/project-fields"
import { budgetEnabled } from "../../config/features"
import { InlineDate } from "./inline-date"
import { useEffect, useState, type ReactNode } from "react"
import { WorkspaceBar } from "../../design-system/components/workspace-bar"
import { ConversionDialog } from "./conversion-dialog"
import { conversionTarget } from "../../application/services/dossier-conversion"
import { isProjectClosed } from "../../application/queries/portfolio-query"
import { Link, useLocation, useNavigate } from "react-router-dom"
import { currentAppRoute, withReturnTo } from "../../app/routing"
import { useAppStore } from "../../app/state/app-store"
import { editPortfolio } from "../../application/services/portfolio-edit"
import {
  Button,
  FavoriteButton,
  OverflowMenu,
} from "../../design-system/components"
import { projectStatuses, type Project } from "../../domain"
import { RecordInspectorTrigger } from "../record-inspector/record-inspector-controller"
import { portfolioReturn } from "../portfolio/portfolio-return"
import "./project-dossier-header.css"

const tabs = {
  journal: "Journaal",
  actions: "Acties",
  dashboard: "Overzicht",
  planning: "Planning",
  budget: "Budget",
  documents: "Documenten",
}
const visibleTabs = Object.entries(tabs).filter(
  ([key]) => budgetEnabled || key !== "budget",
)
export type ProjectDossierTab = keyof typeof tabs
function path(id: string, tab: string) {
  return "/projects/" + id + (tab === "journal" ? "" : "/" + tab)
}

export function ProjectDossierHeader({
  project,
  activeTab,
  actions,
  primaryAction,
  tools,
}: {
  project: Project
  activeTab: ProjectDossierTab
  actions?: ReactNode
  primaryAction?: ReactNode
  tools?: ReactNode
  openTopicCount?: number
}) {
  const navigate = useNavigate(),
    location = useLocation()
  const state = useAppStore((s) => s.session!.state)
  const visible = projectFields(state.records).filter(
    (f) => f.showInDetail && f.native,
  )
  const phase = visible.find((f) => f.native === "phase")
  const secondary = visible.filter((f) =>
    ["phase", "startDate", "plannedEndDate", "progressPercent"].includes(f.key),
  )
  const pathLabel = groupPath(
    groupsOf(state.records),
    project.clusterId ?? project.chapterId,
  )
    .map((g) => g.title)
    .join(" · ")
  const back = portfolioReturn(
    location.state,
    state.records.config[0]!.dataSetId,
  )
  const origin = location.state?.actionsReturn
  const fromActions =
    origin?.dataset === state.records.config[0]?.dataSetId &&
    typeof origin?.route === "string" &&
    /^\/actions(?:\?|$)/.test(origin.route)
  const list = back?.ids ?? []
  const index = list.indexOf(project.id)
  const prev = index > 0 ? list[index - 1] : undefined,
    next = index >= 0 ? list[index + 1] : undefined
  const [convert, setConvert] = useState(false)
  const target = conversionTarget(state, project.id)
  const [expanded, setExpanded] = useState(false)
  const [error, setError] = useState("")
  useEffect(() => {
    function move(e: KeyboardEvent) {
      if (
        !e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.shiftKey ||
        e.defaultPrevented ||
        document.querySelector("[role=dialog], [role=alertdialog]") ||
        (e.target instanceof Element &&
          e.target.closest("input,select,textarea,[contenteditable]"))
      )
        return
      const target =
        e.key === "ArrowLeft" ? prev : e.key === "ArrowRight" ? next : undefined
      if (target) {
        e.preventDefault()
        navigate(path(target, activeTab), { state: location.state })
      }
    }
    window.addEventListener("keydown", move)
    return () => window.removeEventListener("keydown", move)
  }, [prev, next, activeTab, navigate, location.state])
  function edit(column: string, value: string) {
    try {
      const store = useAppStore.getState()
      store.replaceDomainState(
        editPortfolio(
          store.session!.state,
          [{ id: project.id, column, value }],
          "fiche",
        ),
      )
      setError("")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ongeldige waarde.")
    }
  }
  const bar = (
    <div className="dossier-bar">
      <Link
        className="back-grid"
        aria-label={fromActions ? "Terug naar acties" : "Terug naar portfolio"}
        state={fromActions ? { actionsKey: origin.key } : location.state}
        to={fromActions ? origin.route : (back?.route ?? "/portfolio")}
      >
        ← <span>{fromActions ? "Acties" : "Portfolio"}</span>
      </Link>
      {index >= 0 && (
        <div className="dossier-siblings">
          <button
            disabled={!prev}
            aria-label="Vorig project"
            title="Vorig project (Alt + ←)"
            onClick={() =>
              prev && navigate(path(prev, activeTab), { state: location.state })
            }
          >
            ‹
          </button>
          <small>
            {index + 1} / {list.length}
          </small>
          <button
            aria-label="Volgend project"
            disabled={!next}
            title="Volgend project (Alt + →)"
            onClick={() =>
              next && navigate(path(next, activeTab), { state: location.state })
            }
          >
            ›
          </button>
        </div>
      )}
      <div className="project-identity">
        <small title={pathLabel || "Zonder groep"}>
          {project.code}
          {pathLabel ? " · " + pathLabel : ""}
        </small>
        <h1 title={project.title}>
          <Link
            state={location.state}
            to={withReturnTo(
              path(project.id, "edit"),
              currentAppRoute(location),
            )}
          >
            {project.title}
          </Link>
        </h1>
      </div>
      {primaryAction}
      <OverflowMenu label="Projectacties">
        {index >= 0 && (
          <div className="move-siblings">
            <Button
              disabled={!prev}
              onClick={() =>
                prev &&
                navigate(path(prev, activeTab), { state: location.state })
              }
            >
              Vorig project
            </Button>
            <Button
              disabled={!next}
              onClick={() =>
                next &&
                navigate(path(next, activeTab), { state: location.state })
              }
            >
              Volgend project
            </Button>
          </div>
        )}
        <Button
          variant="tertiary"
          onClick={() =>
            navigate(
              withReturnTo(path(project.id, "edit"), currentAppRoute(location)),
            )
          }
        >
          Project bewerken
        </Button>
        {!project.systemInbox &&
          !target &&
          !isProjectClosed(project.status) && (
            <Button variant="tertiary" onClick={() => setConvert(true)}>
              Project naar topic
            </Button>
          )}
        {actions}
        <RecordInspectorTrigger type="file" id={project.id}>
          Bestandsverwijzing toevoegen
        </RecordInspectorTrigger>
        <FavoriteButton
          route={path(project.id, "journal")}
          label={project.code + " · " + project.title}
          kind="Project"
        />
      </OverflowMenu>
    </div>
  )
  return (
    <div className="project-dossier-header" data-tab={activeTab}>
      <WorkspaceBar>{bar}</WorkspaceBar>
      {convert && (
        <ConversionDialog
          projectId={project.id}
          close={() => setConvert(false)}
        />
      )}
      {target && (
        <Link
          to={"/projects/" + target.projectId + "/journal?topicId=" + target.id}
        >
          Verder als topic · {target.title} →
        </Link>
      )}
      <nav
        className="project-dossier-header__tabs workspace-tabs"
        aria-label="Projectdossierweergave"
      >
        {visibleTabs.map(([key, label]) => (
          <Link
            key={key}
            state={location.state}
            to={path(project.id, key)}
            aria-label={key === "documents" ? "Documenten" : undefined}
            aria-current={key === activeTab ? "page" : undefined}
          >
            {label}
          </Link>
        ))}
        <select
          className="mobile-tabs"
          aria-label="Meer projectweergaven"
          value={
            ["planning", "budget", "documents"].includes(activeTab)
              ? activeTab
              : ""
          }
          onChange={(e) =>
            navigate(path(project.id, e.target.value), {
              state: location.state,
            })
          }
        >
          <option value="" disabled>
            Meer
          </option>
          {visibleTabs.slice(3).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
        {tools}
      </nav>
      <div
        className="dossier-meta"
        data-expanded={expanded}
        role="group"
        aria-label="Projectstatus"
        key={project.id}
      >
        <label>
          Status
          <select
            aria-label="Status van project"
            value={project.status}
            onChange={(e) => edit("status", e.target.value)}
          >
            {projectStatuses.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        {visible.some((f) => f.native === "coordinatorActorId") && (
          <label>
            Coördinator
            <select
              value={project.coordinatorActorId ?? ""}
              onChange={(e) => edit("coordinator", e.target.value)}
            >
              <option value="">Niet toegewezen</option>
              {state.records.actors
                .filter(
                  (a) =>
                    a.id === project.coordinatorActorId ||
                    (a.active && a.audit.active),
                )
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.displayName}
                  </option>
                ))}
            </select>
          </label>
        )}
        {secondary.length > 0 && (
          <button
            className="more-properties"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? "Minder" : "Meer"}
          </button>
        )}
        {secondary.map((field) => {
          const key = field.native!
          const value = String(project[key] ?? "")
          if (key === "startDate" || key === "plannedEndDate") {
            const title = key === "startDate" ? "Start" : "Einde"
            return (
              <label key={key}>
                {title}
                <InlineDate
                  label={title}
                  value={value}
                  commit={(date) => edit(key, date)}
                />
              </label>
            )
          }
          return (
            <label key={key + value}>
              {key === "phase" ? "Fase" : "Gereed %"}
              {key === "phase" && phase?.strict ? (
                <select
                  value={value}
                  onChange={(e) => edit(key, e.target.value)}
                >
                  <option value="">—</option>
                  {value && !phase.options.includes(value) && (
                    <option value={value}>{value} (bestaande waarde)</option>
                  )}
                  {phase.options.map((v) => (
                    <option value={v} key={v}>
                      {v}
                    </option>
                  ))}
                </select>
              ) : (
                <>
                  <input
                    type={key === "phase" ? "text" : "number"}
                    list={
                      key === "phase" && phase?.options.length
                        ? "dossier-phase-options"
                        : undefined
                    }
                    step={key === "progressPercent" ? "any" : undefined}
                    defaultValue={value}
                    placeholder="—"
                    onKeyDown={(e) => {
                      if (e.key === "Escape") {
                        e.currentTarget.value = value
                        e.currentTarget.blur()
                      } else if (e.key === "Enter") e.currentTarget.blur()
                    }}
                    onBlur={(e) => {
                      if (e.target.value !== value) {
                        edit(key, e.target.value)
                        e.target.value = value
                      }
                    }}
                  />
                  {key === "phase" && !!phase?.options.length && (
                    <datalist id="dossier-phase-options">
                      {phase.options.map((v) => (
                        <option key={v} value={v} />
                      ))}
                    </datalist>
                  )}
                </>
              )}
            </label>
          )
        })}
      </div>
      {error && (
        <div role="alert">
          {error}
          <button onClick={() => setError("")}>Sluiten</button>
        </div>
      )}
    </div>
  )
}
