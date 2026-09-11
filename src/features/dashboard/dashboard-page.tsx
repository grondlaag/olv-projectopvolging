import { useMemo, useState } from "react"
import { Link } from "react-router-dom"
import { buildDashboardModel } from "../../application/queries"
import { ActionManagementService } from "../../application/services"
import { useAppStore } from "../../app/state/app-store"
import {
  Badge,
  Button,
  EmptyState,
  PageHeader,
} from "../../design-system/components"
import { formatLocalDate, todayAsLocalDate } from "../../utils"
import { RecordInspectorTrigger } from "../record-inspector/record-inspector-controller"
import { actionStatuses, type Action, type ActionStatus } from "../../domain"
import "./dashboard-page.css"

const actionService = new ActionManagementService()

export function DashboardPage() {
  const session = useAppStore((state) => state.session)
  const setImportPanelOpen = useAppStore((state) => state.setImportPanelOpen)
  const [statusMessage, setStatusMessage] = useState("")

  const currentActorId = session?.state.records.config[0]?.currentActorId
  const today = todayAsLocalDate()
  const model = useMemo(
    () =>
      session
        ? buildDashboardModel(session.state, today, currentActorId)
        : undefined,
    [session, today, currentActorId],
  )

  if (!session || !model) {
    return (
      <div className="dashboard-page">
        <PageHeader
          eyebrow="Overzicht"
          title="Mijn werk"
          description="Je acties, projecten en eerstvolgende overleg bij elkaar."
        />
        <div className="dashboard-page__empty">
          <EmptyState
            title="Start je projectopvolging"
            description="Open je bestaande bestand of start een nieuwe gegevensset. Maak daarna je eerste project en leg vast wat er moet gebeuren."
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

  const currentActor = currentActorId
    ? session.state.indices.actorById.get(currentActorId)
    : undefined

  function updateStatus(action: Action, status: ActionStatus) {
    const latest = useAppStore.getState().session?.state
    if (!latest || action.status === status) return
    try {
      const result = actionService.updateAction(latest, action.id, {
        title: action.title,
        ...(action.description ? { description: action.description } : {}),
        ownerActorId: action.ownerActorId,
        ...(action.deadline ? { deadline: action.deadline } : {}),
        status,
        priority: action.priority,
      })
      useAppStore.getState().replaceDomainState(result.state)
      setStatusMessage("Actiestatus bijgewerkt · back-up nodig")
    } catch (error) {
      setStatusMessage(
        error instanceof Error
          ? error.message
          : "De actiestatus kon niet worden gewijzigd.",
      )
    }
  }

  return (
    <div className="dashboard-page workspace-page">
      <PageHeader
        eyebrow="Dagelijkse opvolging"
        title="Mijn werk"
        description="Werk je acties bij, bekijk waar aandacht nodig is en bereid je volgend overleg voor."
      />

      {statusMessage ? (
        <p className="dashboard-status" role="status">
          {statusMessage}
        </p>
      ) : null}

      <div className="dashboard-sections">
        <section
          className="dashboard-section dashboard-my-work"
          aria-label="Mijn open acties"
        >
          <div className="dashboard-section__heading">
            <div>
              <span>Persoonlijke werkvoorraad</span>
              <h2>Mijn open acties</h2>
            </div>
            <Link to="/actions">Alle acties</Link>
          </div>
          {!currentActor ? (
            <p className="dashboard-section__empty">
              Kies in Instellingen wie je bent om hier je open acties te zien.{" "}
              <Link to="/settings">Mijn naam kiezen</Link>
            </p>
          ) : model.myActions.length ? (
            <>
              <p className="dashboard-my-work__intro">
                {model.myActions.length} eerstvolgende open acties voor{" "}
                <strong>{currentActor.displayName}</strong>.
              </p>
              <ul className="dashboard-action-list dashboard-my-work__list">
                {model.myActions.map((item) => (
                  <li key={item.action.id}>
                    <RecordInspectorTrigger type="action" id={item.action.id}>
                      <strong>{item.action.title}</strong>
                      <span>{item.contextLabel}</span>
                    </RecordInspectorTrigger>
                    <div>
                      <time>{formatLocalDate(item.action.deadline)}</time>
                      <select
                        value={item.action.status}
                        aria-label={"Status van " + item.action.title}
                        onChange={(event) =>
                          updateStatus(
                            item.action,
                            event.target.value as ActionStatus,
                          )
                        }
                      >
                        {actionStatuses.map((status) => (
                          <option key={status}>{status}</option>
                        ))}
                      </select>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="dashboard-section__empty">
              Geen open acties voor {currentActor.displayName}.
            </p>
          )}
        </section>

        <section
          className="dashboard-section dashboard-meetings"
          aria-label="Komende overlegmomenten"
        >
          <div className="dashboard-section__heading">
            <h2>Komende overlegmomenten</h2>
            <Link to="/meetings">Alle overlegmomenten</Link>
          </div>
          {model.upcomingMeetings.length ? (
            <ul className="dashboard-planning__list">
              {model.upcomingMeetings.map((meeting) => (
                <li key={meeting.id}>
                  <Link to={`/meetings/${meeting.id}`}>
                    <strong>{meeting.title}</strong>
                    <span>
                      {meeting.scopeType} · {meeting.type}
                    </span>
                  </Link>
                  <div>
                    <Badge
                      tone={
                        meeting.status === "Definitief" ? "success" : "info"
                      }
                    >
                      {meeting.status}
                    </Badge>
                    <time>{formatLocalDate(meeting.date)}</time>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="dashboard-section__empty">
              Geen volgend overleg gepland.
            </p>
          )}
        </section>

        <section
          className="dashboard-section dashboard-attention"
          aria-label="Projecten die aandacht vragen"
        >
          <div className="dashboard-section__heading">
            <h2>Projecten die aandacht vragen</h2>
            <Link to="/portfolio">Alle projecten</Link>
          </div>
          {model.attentionProjects.length ? (
            <ul className="dashboard-list">
              {model.attentionProjects.map((row) => (
                <li key={row.project.id}>
                  <Link to={`/projects/${row.project.id}`}>
                    <strong>{row.project.code}</strong>
                    <span>{row.project.title}</span>
                  </Link>
                  <div>
                    {row.criticalTopicCount ? (
                      <Badge tone="danger">
                        {row.criticalTopicCount} kritiek
                      </Badge>
                    ) : null}
                    {row.overdueActionCount ? (
                      <Badge tone="warning">
                        {row.overdueActionCount} achterstallig
                      </Badge>
                    ) : null}
                    {row.planningAttentionCount ? (
                      <Badge tone="info">
                        {row.planningAttentionCount} planning
                      </Badge>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="dashboard-section__empty">
              Geen kritieke topics, achterstallige acties of planningssignalen.
              Open Portfolio om een project te bekijken of toe te voegen.
            </p>
          )}
        </section>
      </div>
    </div>
  )
}
