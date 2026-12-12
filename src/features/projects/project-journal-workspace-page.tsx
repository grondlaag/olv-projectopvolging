import { ProjectEntry } from "./project-entry"
import { Register, Documents } from "./project-register"
import { CustomFieldDetails } from "../custom-fields/custom-field-inputs"
import { useEffect, useMemo, useState, type FormEvent } from "react"
import { MarkdownContent } from "../journal/markdown-content"
import {
  Link,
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
import {
  ProjectJournal,
  type JournalSelection,
} from "../journal/project-journal"
import { AgendaSchedulePanel } from "../meetings/agenda-schedule-panel"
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
  const location = useLocation()
  const budget = buildProjectBudgetModel(state, projectId)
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
        route: `/projects/${workspace.project.id}/journal?topicId=${item.topic?.id ?? ""}&entryId=${item.id}`,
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
        <p>
          Voortgang:{" "}
          <strong>
            {workspace.project.progressPercent === undefined
              ? "—"
              : workspace.project.progressPercent + "%"}
          </strong>{" "}
          · Omvang:{" "}
          <strong>{workspace.project.size ?? "Niet ingeschaald"}</strong>
        </p>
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
                        {formatEuroCents(item.amountCents)} · {item.recordCount}{" "}
                        records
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
  const selectedTopicId = parameters.get("topicId") ?? topicId
  const selectedEntryId = parameters.get("entryId")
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
  const [selectedProjectActionId, setSelectedProjectActionId] = useState<
    UUID | undefined
  >()
  const [message, setMessage] = useState<{ text: string; error?: boolean }>()
  const [showNewTopic, setShowNewTopic] = useState(false)
  const [agendaPanelOpen, setAgendaPanelOpen] = useState(false)
  const [density, setDensity] = useState<"compact" | "comfortable">("compact")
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
  }, [selectedEntryId, workspace])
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
  const setStatus = (text: string, error = false) =>
    setMessage({ text, ...(error ? { error } : {}) })
  const visibleWorkspace = query.trim()
    ? {
        ...workspace,
        activeTopics: workspace.activeTopics.filter((item) =>
          `${item.topic.code} ${item.topic.title} ${item.entries.map((entry) => entry.content).join(" ")}`
            .toLocaleLowerCase("nl")
            .includes(query.trim().toLocaleLowerCase("nl")),
        ),
        closedTopics: workspace.closedTopics.filter((item) =>
          `${item.topic.code} ${item.topic.title} ${item.entries.map((entry) => entry.content).join(" ")}`
            .toLocaleLowerCase("nl")
            .includes(query.trim().toLocaleLowerCase("nl")),
        ),
      }
    : workspace
  const selectedEntry =
    selection?.kind === "entry"
      ? [...workspace.activeTopics, ...workspace.closedTopics]
          .flatMap((topic) => topic.entries)
          .find((entry) => entry.id === selection.entryId)
      : undefined
  const selectedTopic = selection
    ? [...workspace.activeTopics, ...workspace.closedTopics].find(
        (topic) => topic.topic.id === selection.topicId,
      )
    : undefined
  const visibleEntries = workspace.projectEntries.filter(
    (entry) =>
      entry.type !== "action" &&
      (!query.trim() ||
        entry.content
          .toLocaleLowerCase("nl")
          .includes(query.trim().toLocaleLowerCase("nl"))),
  )

  const projectActions = workspace.projectEntries.filter(
    (entry) => entry.type === "action",
  )
  const visibleProjectActions = query.trim()
    ? projectActions.filter((entry) =>
        `${entry.content} ${entry.owner?.displayName ?? ""} ${entry.status ?? ""}`
          .toLocaleLowerCase("nl")
          .includes(query.trim().toLocaleLowerCase("nl")),
      )
    : projectActions

  return (
    <WorkspacePage className="project-workspace-page">
      <ProjectDossierHeader
        project={workspace.project}
        activeTab={view}
        openTopicCount={workspace.activeTopics.length}
        actions={
          <>
            <Button variant="tertiary" onClick={() => setAgendaPanelOpen(true)}>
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
      <ProjectEntry
        workspace={workspace}
        overview={view === "dashboard"}
        search={
          view === "journal" && (
            <input
              className="journal-find"
              type="search"
              aria-label="Journaal filteren"
              placeholder="Zoek in journaal…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          )
        }
        newTopic={() => setShowNewTopic(true)}
      />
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
              selectedProjectActionId ? (
                <ActionPanel
                  key={selectedProjectActionId}
                  actionId={selectedProjectActionId}
                  contextLabel={`${workspace.project.code} · Projectniveau`}
                  onClose={() => setSelectedProjectActionId(undefined)}
                />
              ) : selectedEntry?.type === "action" ? (
                <ActionPanel
                  key={selectedEntry.id}
                  actionId={selectedEntry.id}
                  contextLabel={`${selectedTopic?.topic.code ?? "Topic"} · ${selectedTopic?.topic.title ?? workspace.project.title}`}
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
              ) : undefined
            }
          >
            {visibleEntries.map((entry) => (
              <article
                key={entry.id}
                id={`journal-entry-${entry.id}`}
                className={`project-level-entry${selectedEntryId === entry.id ? " is-selected" : ""}`}
              >
                <div>
                  <small>
                    {formatLocalDate(entry.date)} ·{" "}
                    {entry.type === "decision"
                      ? "Beslissing"
                      : entry.content.startsWith("Beslissingsvraag · ")
                        ? "Beslissingsvraag"
                        : "Update"}
                    {entry.createdBy && (
                      <>
                        {" "}
                        ·{" "}
                        <RecordInspectorTrigger
                          type="actor"
                          id={entry.createdBy.id}
                        >
                          {entry.createdBy.displayName}
                        </RecordInspectorTrigger>
                      </>
                    )}
                  </small>
                  <MarkdownContent>
                    {entry.content.replace(/^Beslissingsvraag · /, "")}
                  </MarkdownContent>
                </div>
              </article>
            ))}
            {visibleWorkspace.activeTopics.length ||
            visibleWorkspace.closedTopics.length ||
            visibleProjectActions.length ? (
              <ProjectJournal
                workspace={visibleWorkspace}
                selection={selection}
                projectActions={visibleProjectActions}
                selectedProjectActionId={selectedProjectActionId}
                onSelect={(nextSelection) => {
                  setSelectedProjectActionId(undefined)
                  setSelection(nextSelection)
                }}
                onSelectProjectAction={(actionId) => {
                  setSelection(undefined)
                  setSelectedProjectActionId(actionId)
                }}
                onMutation={setStatus}
              />
            ) : visibleEntries.length ? null : (
              <EmptyState
                title={query ? "Geen topics gevonden" : "Geen actieve topics"}
                description={
                  query
                    ? "Pas de filter aan."
                    : "Voeg hierboven rechtstreeks een bijdrage toe of maak een topic."
                }
              />
            )}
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
      {agendaPanelOpen ? (
        <AgendaSchedulePanel
          objectType="Project"
          objectId={workspace.project.id}
          sourceLabel={`${workspace.project.code} · ${workspace.project.title}`}
          onClose={() => setAgendaPanelOpen(false)}
          onSaved={(savedMessage) => {
            setStatus(`${savedMessage} · back-up nodig`)
            setAgendaPanelOpen(false)
          }}
        />
      ) : null}
    </WorkspacePage>
  )
}
