import { revealInspector } from "../../design-system/components/reveal-inspector"
import { ProjectInspector } from "./project-inspector"
import { projectFields } from "../../application/services/project-fields"
import { budgetEnabled } from "../../config/features"
import { ProjectEntry } from "./project-entry"
import { Register, Documents } from "./project-register"
import { CustomFieldDetails } from "../custom-fields/custom-field-inputs"
import { useEffect, useMemo, useState, type FormEvent } from "react"
import { JournalBoard } from "../journal/board"
import {
  Link,
  Navigate,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom"
import { buildPlanningJournal } from "../../application/queries/planning-journal-query"
import { buildProjectJournalWorkspace } from "../../application/queries"
import { buildProjectBudgetModel } from "../../application/queries/budget-query"
import { formatEuroCents } from "../../domain"
import { RecordInspectorTrigger } from "../record-inspector/record-inspector-controller"
import { ProjectJournalService } from "../../application/services"
import { useAppStore } from "../../app/state/app-store"
import {
  Button,
  Collapsible,
  EmptyState,
  ErrorState,
  WorkspaceGrid,
  WorkspacePage,
} from "../../design-system/components"
import type { LocalDate, UUID } from "../../domain"
import { formatLocalDate, todayAsLocalDate } from "../../utils"
import { ActionPanel } from "../actions/action-panel"
import { JournalPropertiesPanel } from "../journal/journal-properties-panel"
import { type JournalSelection } from "../journal/project-journal"
import {
  AgendaSchedulePanel,
  type ScheduleTarget,
} from "../meetings/agenda-schedule-panel"
import "../journal/project-journal.css"
import { ProjectCurrentStatus } from "./project-current-status"
import { ProjectDossierHeader } from "./project-dossier-header"
import "./project-workspace-page.css"
import "./project-daily.css"

type WorkspaceView = "dashboard" | "journal" | "actions" | "documents"
const journalService = new ProjectJournalService()

function Dashboard({
  workspace,
}: {
  workspace: NonNullable<ReturnType<typeof buildProjectJournalWorkspace>>
}) {
  const state = useAppStore((store) => store.session!.state)
  const projectId = workspace.project.id
  const visible = projectFields(state.records).filter((f) => f.showInDetail)
  const location = useLocation()
  const budget = budgetEnabled
    ? buildProjectBudgetModel(state, projectId)
    : undefined
  const meetings = (state.indices.meetingsByProject.get(projectId) ?? [])
    .filter(
      (meeting) => meeting.audit.active && meeting.date >= todayAsLocalDate(),
    )
    .sort((a, b) => a.date.localeCompare(b.date))
  const planning = buildPlanningJournal(state, projectId)
  const topicIds = new Set(
    (state.indices.topicsByProject.get(projectId) ?? []).map(
      (topic) => topic.id,
    ),
  )
  const evidence = state.records.evidence.filter(
    (item) =>
      item.audit.active &&
      item.urlOrReference &&
      ((item.objectType === "Project" && item.objectId === projectId) ||
        (item.objectType === "Topic" && topicIds.has(item.objectId))),
  )
  const nextMilestone = [
    ...workspace.upcomingPlanning.map((item) => ({
      id: item.id,
      title: item.title,
      date: item.plannedEndDate,
    })),
    ...(state.indices.milestonesByProject.get(projectId) ?? [])
      .filter(
        (item) =>
          item.audit.active &&
          item.date >= todayAsLocalDate() &&
          item.status !== "Behaald" &&
          item.status !== "Geannuleerd",
      )
      .map((item) => ({ id: item.id, title: item.name, date: item.date })),
  ].sort((left, right) => left.date.localeCompare(right.date))[0]
  const sections = [
    {
      title: "Recente beslissingen",
      items: workspace.recentDecisions.map((item) => ({
        id: item.id,
        label: item.content,
        context: item.topic?.title ?? "Projectniveau",
        route: `/projects/${workspace.project.id}/journal?topicId=${item.topic?.id ?? projectId}&entryId=${item.id}`,
      })),
    },
  ]
  return (
    <div className="project-dashboard">
      <ProjectCurrentStatus key={projectId} project={workspace.project} />
      <Register workspace={workspace} />
      {nextMilestone && (
        <div className="work-line milestone">
          <strong>Volgend planningsmoment</strong>
          <Link state={location.state} to={`/projects/${projectId}/planning`}>
            {nextMilestone.title}
          </Link>
          <small>{formatLocalDate(nextMilestone.date)}</small>
        </div>
      )}
      <section className="work-register topic-summary">
        <header>
          <h2>
            Actieve topics <small>{workspace.activeTopics.length}</small>
          </h2>
        </header>
        {workspace.activeTopics.map((t) => (
          <Link
            className="work-line"
            state={location.state}
            key={t.topic.id}
            to={`/projects/${projectId}/journal?topicId=${t.topic.id}`}
          >
            <code>{t.topic.code}</code>
            <strong>{t.topic.title}</strong>
            <span>{t.owner?.displayName ?? "—"}</span>
            <small>{t.openActions.length} open</small>
            <span>
              {formatLocalDate(t.lastActivityAt.slice(0, 10) as LocalDate)}
            </span>
          </Link>
        ))}
      </section>
      <CustomFieldDetails entity="projects" recordId={projectId} />
      <Collapsible
        title="Dossierdetails"
        summary={`${workspace.openActions.length} open acties · ${meetings.length} komende overleggen`}
      >
        {visible
          .filter((f) => f.native === "progressPercent" || f.native === "size")
          .map((f) => (
            <p key={f.key}>
              {f.name}{" "}
              <strong>
                {f.native === "size"
                  ? (workspace.project.size ?? "Niet ingeschaald")
                  : workspace.project.progressPercent === undefined
                    ? "—"
                    : workspace.project.progressPercent + "%"}
              </strong>
            </p>
          ))}
        <div className="project-dashboard__grid">
          {sections.map((section) => (
            <section
              className="project-dashboard__section"
              key={section.title}
              id={
                section.title === "Beslissingen gevraagd"
                  ? "project-decisions-required"
                  : undefined
              }
            >
              <header>
                <h2>{section.title}</h2>
                <span>{section.items.length}</span>
              </header>
              {section.items.length ? (
                <ul>
                  {section.items.slice(0, 6).map((item) => (
                    <li key={item.id}>
                      <Link state={location.state} to={item.route}>
                        {item.label}
                      </Link>
                      <small>{item.context}</small>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>Geen items die nu aandacht vragen.</p>
              )}
            </section>
          ))}
          <section
            className="project-dashboard__section project-dashboard__section--wide"
            id="project-critical-topics"
          >
            <header>
              <h2>Kritieke topics</h2>
              <span>{workspace.criticalTopics.length}</span>
            </header>
            {workspace.criticalTopics.length ? (
              <ul>
                {workspace.criticalTopics.map((item) => (
                  <li key={item.topic.id}>
                    <Link
                      to={`/projects/${workspace.project.id}/journal?topicId=${item.topic.id}`}
                    >
                      {item.topic.title}
                    </Link>
                    <small>
                      {item.openActions.length} open acties ·{" "}
                      {
                        item.decisionRequests.filter(
                          (request) => request.status === "pending",
                        ).length
                      }{" "}
                      beslissingsvragen
                    </small>
                  </li>
                ))}
              </ul>
            ) : (
              <p>Geen topics met verhoogde aandacht.</p>
            )}
          </section>
          <section className="project-dashboard__section">
            <h2>Komend overleg</h2>
            {meetings.length ? (
              <ul>
                {meetings.slice(0, 6).map((meeting) => (
                  <li key={meeting.id}>
                    <Link to={`/meetings/${meeting.id}`}>{meeting.title}</Link>
                    <small>{meeting.date}</small>
                  </li>
                ))}
              </ul>
            ) : (
              <p>Geen komend overleg.</p>
            )}
          </section>
          <section className="project-dashboard__section">
            <h2>Planning en mijlpalen</h2>
            {planning.length ? (
              <ul>
                {planning.slice(0, 6).map((item) => (
                  <li key={item.id}>
                    <Link to={item.route}>{item.title}</Link>
                    <small>{item.detail}</small>
                  </li>
                ))}
              </ul>
            ) : (
              <p>Nog geen mijlpalen of belangrijke planningswijzigingen.</p>
            )}
            <Link to={`/projects/${projectId}/planning`}>
              Volledige planning
            </Link>
          </section>
          {budgetEnabled && (
            <section className="project-dashboard__section">
              <h2>Budgetfeiten</h2>
              {budget?.records.length ? (
                <ul>
                  {[...budget.summary.typeTotals.values()]
                    .filter((item) => item.recordCount)
                    .map((item) => (
                      <li key={item.type}>
                        <Link to={`/projects/${projectId}/budget`}>
                          {item.type}
                        </Link>
                        <small>
                          {formatEuroCents(item.amountCents)} ·{" "}
                          {item.recordCount} records
                        </small>
                      </li>
                    ))}
                </ul>
              ) : (
                <p>Nog geen budgetrecords.</p>
              )}
              <Link to={`/projects/${projectId}/budget`}>
                Budget en mutatiehistoriek
              </Link>
            </section>
          )}
          <section className="project-dashboard__section">
            <h2>Bewijs en bestanden</h2>
            <RecordInspectorTrigger type="file" id={projectId}>
              Bestandsverwijzing toevoegen
            </RecordInspectorTrigger>
            {evidence.length ? (
              <ul>
                {evidence.map((item) => (
                  <li key={item.id}>
                    <RecordInspectorTrigger type="evidence" id={item.id}>
                      {item.title}
                    </RecordInspectorTrigger>
                  </li>
                ))}
              </ul>
            ) : (
              <p>Nog geen bestandsverwijzingen.</p>
            )}
          </section>
        </div>
      </Collapsible>
    </div>
  )
}

function NewTopicBar({
  projectId,
  onClose,
  onStatus,
}: {
  projectId: UUID
  onClose: () => void
  onStatus: (message: string, error?: boolean) => void
}) {
  const [title, setTitle] = useState("")
  const replaceDomainState = useAppStore((state) => state.replaceDomainState)
  return (
    <form
      className="new-topic-bar"
      onSubmit={(event: FormEvent) => {
        event.preventDefault()
        try {
          const result = journalService.createTopic(
            useAppStore.getState().session!.state,
            projectId,
            title,
          )
          replaceDomainState(result.state)
          onStatus(result.message)
          onClose()
        } catch (error) {
          onStatus(
            error instanceof Error ? error.message : "Topic toevoegen mislukt",
            true,
          )
        }
      }}
    >
      <label>
        <span className="sr-only">Titel nieuw topic</span>
        <input
          autoFocus
          value={title}
          placeholder="Titel van het nieuwe topic"
          onChange={(event) => setTitle(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") onClose()
          }}
        />
      </label>
      <Button type="submit">Topic toevoegen</Button>
      <Button type="button" variant="tertiary" onClick={onClose}>
        Annuleren
      </Button>
    </form>
  )
}

export function ProjectWorkspacePage({ view }: { view: WorkspaceView }) {
  const { projectId } = useParams()
  return <ProjectBody key={projectId + ":" + view} view={view} />
}
function ProjectBody({ view }: { view: WorkspaceView }) {
  const { projectId, topicId } = useParams<{
    projectId: string
    topicId?: string
  }>()
  const navigate = useNavigate()
  const [parameters, setParameters] = useSearchParams()
  const session = useAppStore((state) => state.session)
  const setImportPanelOpen = useAppStore((state) => state.setImportPanelOpen)
  const location = useLocation()
  const [keepInspector, setKeepInspector] = useState(
    () => location.state?.inspectProject === projectId && !!projectId,
  )
  const selectedEntryId = parameters.get("entryId")
  const selectedTopicId =
    parameters.get("topicId") ||
    topicId ||
    (selectedEntryId ? projectId : undefined)
  const selection: JournalSelection | undefined = selectedTopicId
    ? selectedEntryId
      ? {
          kind: "entry",
          topicId: selectedTopicId as UUID,
          entryId: selectedEntryId as UUID,
        }
      : { kind: "topic", topicId: selectedTopicId as UUID }
    : undefined
  function setSelection(next: JournalSelection | undefined) {
    const updated = new URLSearchParams(parameters)
    updated.delete("topicId")
    updated.delete("entryId")
    if (next) {
      if (
        !parameters.has("record") &&
        selectedTopicId === next.topicId &&
        (next.kind === "entry" ? next.entryId : null) === selectedEntryId
      ) {
        return
      }
      updated.delete("record")
      updated.set("topicId", next.topicId)
      if (next.kind === "entry") updated.set("entryId", next.entryId)
    }
    if (!next && topicId) {
      navigate(`/projects/${projectId}/journal?${updated.toString()}`, {
        replace: true,
      })
      return
    }
    setParameters(updated, { replace: true, state: location.state })
  }
  const [message, setMessage] = useState<{ text: string; error?: boolean }>()
  useEffect(() => {
    if (!message || message.error) return
    const timer = setTimeout(() => setMessage(undefined), 1800)
    return () => clearTimeout(timer)
  }, [message])
  const [showNewTopic, setShowNewTopic] = useState(false)
  const [schedule, setSchedule] = useState<ScheduleTarget>()
  function openSchedule(next: ScheduleTarget) {
    const panel = document.querySelector<HTMLElement>(".agenda-schedule-panel")
    if (
      schedule &&
      panel &&
      schedule.objectId === next.objectId &&
      schedule.contributionId === next.contributionId
    ) {
      revealInspector(panel)
      return
    }
    if (
      panel?.querySelector('[data-dirty="true"]') &&
      !window.confirm("Niet-bewaarde invoer in het overlegpaneel verwerpen?")
    )
      return
    setSchedule(next)
  }
  const [density, setDensity] = useState<"compact" | "comfortable">("compact")

  const [find, setFind] = useState(false)
  const [query, setQuery] = useState("")
  const workspace = useMemo(
    () =>
      session && projectId
        ? buildProjectJournalWorkspace(
            session.state,
            projectId as UUID,
            todayAsLocalDate() as LocalDate,
          )
        : undefined,
    [projectId, session],
  )
  const planningJournal = useMemo(
    () =>
      session && projectId
        ? buildPlanningJournal(session.state, projectId as UUID)
        : [],
    [session, projectId],
  )
  useEffect(() => {
    if (selectedEntryId)
      document
        .getElementById(`journal-entry-${selectedEntryId}`)
        ?.scrollIntoView({ block: "nearest" })
  }, [selectedEntryId])
  if (!session) {
    return (
      <EmptyState
        title="Project kan nog niet worden geopend"
        description="Open eerst het bijbehorende JSON-gegevensbestand."
        action={
          <Button onClick={() => setImportPanelOpen(true)}>
            JSON openen of nieuw starten
          </Button>
        }
      />
    )
  }
  if (!workspace) {
    return (
      <ErrorState
        title="Project niet gevonden"
        description="Dit project-ID bestaat niet in de geopende gegevensset."
      />
    )
  }
  const movedTopic =
    selectedTopicId &&
    session.state.indices.topicById.get(selectedTopicId as UUID)
  if (
    movedTopic &&
    movedTopic.projectId &&
    movedTopic.projectId !== projectId
  ) {
    const target = new URLSearchParams(parameters)
    target.set("topicId", movedTopic.id)
    return (
      <Navigate
        replace
        to={
          "/projects/" + movedTopic.projectId + "/journal?" + target.toString()
        }
      />
    )
  }
  const setStatus = (text: string, error = false) =>
    setMessage({ text, ...(error ? { error } : {}) })
  const selectedTopic = selection
    ? [...workspace.activeTopics, ...workspace.closedTopics].find(
        (topic) => topic.topic.id === selection.topicId,
      )
    : undefined
  const selectedEntry =
    selection?.kind === "entry"
      ? (selection.topicId === projectId
          ? workspace.projectEntries
          : selectedTopic?.entries
        )?.find((entry) => entry.id === selection.entryId)
      : undefined
  return (
    <WorkspacePage className="project-workspace-page">
      <ProjectDossierHeader
        project={workspace.project}
        activeTab={view}
        tools={
          view === "journal" && (
            <button
              className="journal-lens"
              aria-label="Zoeken en filteren"
              aria-expanded={find}
              onClick={() => {
                setFind(!find)
                setQuery("")
              }}
            >
              <svg
                width="19"
                height="19"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <circle cx="10" cy="10" r="7" />
                <path d="M15 15l6 6" />
              </svg>
            </button>
          )
        }
        actions={
          <>
            <Button
              variant="tertiary"
              onClick={() =>
                openSchedule({
                  objectType: "Project",
                  objectId: workspace.project.id,
                  sourceLabel:
                    workspace.project.code + " · " + workspace.project.title,
                })
              }
            >
              Project bespreken op overleg
            </Button>
            {view === "journal" && (
              <Button
                variant="tertiary"
                onClick={() =>
                  setDensity(density === "compact" ? "comfortable" : "compact")
                }
              >
                {density === "compact" ? "Ruime weergave" : "Compacte weergave"}
              </Button>
            )}
          </>
        }
      />
      {view === "journal" ? (
        find && (
          <div className="board-search">
            <input
              type="search"
              autoFocus
              aria-label="Journaal filteren"
              placeholder="Zoek op topiccode, titel, tekst of persoon…"
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  event.preventDefault()
                  event.stopPropagation()
                  setFind(false)
                  setQuery("")
                  document
                    .querySelector<HTMLButtonElement>(".journal-lens")
                    ?.focus()
                }
                if (event.key === "Enter")
                  document
                    .querySelector<HTMLButtonElement>(
                      ".journal-board .journal-topic__header",
                    )
                    ?.focus()
              }}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        )
      ) : (
        <ProjectEntry
          workspace={workspace}
          overview={view === "dashboard"}
          newTopic={() => setShowNewTopic(true)}
        />
      )}
      {showNewTopic && (
        <NewTopicBar
          projectId={workspace.project.id}
          onClose={() => setShowNewTopic(false)}
          onStatus={setStatus}
        />
      )}
      {message ? (
        <p
          className={`journal-message${message.error ? " is-error" : ""}`}
          role={message.error ? "alert" : "status"}
        >
          {message.text}
        </p>
      ) : null}
      {view === "actions" ? (
        <Register full workspace={workspace} />
      ) : view === "documents" ? (
        <Documents workspace={workspace} />
      ) : view === "dashboard" ? (
        <Dashboard workspace={workspace} />
      ) : (
        <>
          <WorkspaceGrid
            className={`journal-workspace journal-workspace--${density}`}
            inspector={
              selectedEntry?.type === "action" ? (
                <ActionPanel
                  journalTitle
                  key={selectedEntry.id}
                  actionId={selectedEntry.id}
                  contextLabel={`${selectedTopic?.topic.code ?? "T-000"} · ${selectedTopic?.topic.title ?? workspace.project.title}`}
                  onClose={() => setSelection(undefined)}
                />
              ) : selection ? (
                <JournalPropertiesPanel
                  key={`${selection.kind}-${selection.kind === "entry" ? selection.entryId : selection.topicId}`}
                  selection={selection}
                  workspace={workspace}
                  onClose={() => setSelection(undefined)}
                  onStatus={setStatus}
                  floating
                />
              ) : keepInspector && !parameters.has("record") ? (
                <ProjectInspector
                  projectId={workspace.project.id}
                  onClose={() => {
                    if (
                      document.querySelector(
                        '.project-inspector form[data-dirty="true"]',
                      ) &&
                      !window.confirm("Niet-bewaarde invoer verwerpen?")
                    )
                      return
                    setKeepInspector(false)
                    setParameters(parameters, {
                      replace: true,
                      state: { ...location.state, inspectProject: undefined },
                    })
                  }}
                />
              ) : undefined
            }
          >
            <JournalBoard
              w={workspace}
              selection={selection}
              query={query}
              onSchedule={openSchedule}
              clearSearch={() => setQuery("")}
              onStatus={setStatus}
              onSelect={setSelection}
            />
          </WorkspaceGrid>
          {planningJournal.length ? (
            <details className="milestone-list">
              <summary>
                Planning en mijlpalen · {planningJournal.length}
              </summary>
              <section
                className="project-dashboard__section"
                aria-label="Planning in het journaal"
              >
                <ul>
                  {planningJournal.map((item) => (
                    <li key={item.id}>
                      <Link state={location.state} to={item.route}>
                        {item.title}
                      </Link>
                      <small>{item.detail}</small>
                    </li>
                  ))}
                </ul>
              </section>
            </details>
          ) : null}
        </>
      )}
      {schedule ? (
        <AgendaSchedulePanel
          key={schedule.contributionId ?? schedule.objectId}
          {...schedule}
          onClose={() => setSchedule(undefined)}
          onSaved={(savedMessage) => {
            setStatus(savedMessage)
            setSchedule(undefined)
          }}
        />
      ) : null}
    </WorkspacePage>
  )
}
