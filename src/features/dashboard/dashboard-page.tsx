import { ScheduleAction } from "../actions/schedule-action"
import { useLocalDay } from "../actions/use-local-day"
import { MeetingPreview } from "./meeting-preview"
import { useMemo, useState } from "react"
import { Link, useSearchParams } from "react-router-dom"
import {
  buildDashboardModel,
  personalPeriods,
  personalPeriod,
  type PersonalPeriod,
} from "../../application/queries"
import { ActionField } from "../actions/action-field"
import { useAppStore } from "../../app/state/app-store"
import {
  Badge,
  Button,
  EmptyState,
  PageHeader,
  ModuleHeading,
} from "../../design-system/components"
import { formatLocalDate } from "../../utils"
import { RecordInspectorTrigger } from "../record-inspector/record-inspector-controller"
import "./dashboard-page.css"
export function DashboardPage() {
  const session = useAppStore((state) => state.session)
  const setImportPanelOpen = useAppStore((state) => state.setImportPanelOpen)
  const [statusMessage, setStatusMessage] = useState("")

  const currentActorId = session?.state.records.config[0]?.currentActorId
  const today = useLocalDay()
  const [params, setParams] = useSearchParams()
  const period = personalPeriod(params.get("timing"))
  function selectPeriod(value: PersonalPeriod | "") {
    const next = new URLSearchParams(params)
    if (value) next.set("timing", value)
    else next.delete("timing")
    setParams(next, { replace: true })
  }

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

  const matching = model.personal[period]
  const preview = matching.slice(0, 8)
  const currentActor = currentActorId
    ? session.state.indices.actorById.get(currentActorId)
    : undefined

  return (
    <div className="dashboard-page workspace-page">
      <ModuleHeading title="Mijn werk">
        {currentActor && <small>{currentActor.displayName}</small>}
      </ModuleHeading>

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
            {currentActor ? (
              <Link
                to={"/actions?scope=mine" + (period ? "&timing=" + period : "")}
              >
                {matching.length === 0
                  ? "Naar acties"
                  : matching.length === 1
                    ? "1 actie bekijken"
                    : `Alle ${matching.length} bekijken`}
              </Link>
            ) : (
              <Link to="/actions">Alle acties</Link>
            )}
          </div>
          {currentActor && (
            <div
              className="day-scopes"
              role="group"
              aria-label="Persoonlijke selectie"
            >
              <button aria-pressed={!period} onClick={() => selectPeriod("")}>
                Alles <b>{model.myActionCount}</b>
              </button>
              {(Object.keys(personalPeriods) as PersonalPeriod[]).map((key) => (
                <button
                  key={key}
                  data-period={key}
                  aria-pressed={period === key}
                  onClick={() => selectPeriod(period === key ? "" : key)}
                >
                  {personalPeriods[key]} <b>{model.personal[key].length}</b>
                </button>
              ))}
            </div>
          )}
          {!currentActor ? (
            <p className="dashboard-section__empty">
              Kies je naam om je open acties te zien.{" "}
              <button
                type="button"
                className="identity-link"
                popoverTarget="actor-switcher"
              >
                Naam kiezen
              </button>
            </p>
          ) : preview.length ? (
            <>
              {matching.length > preview.length && (
                <p className="dashboard-my-work__intro">
                  {preview.length} van {matching.length} open acties
                </p>
              )}
              <ul className="dashboard-action-list dashboard-my-work__list">
                {preview.map((item) => (
                  <li key={item.action.id}>
                    <RecordInspectorTrigger type="action" id={item.action.id}>
                      <strong>{item.action.title}</strong>
                      <span>
                        {item.project
                          ? item.projectLabel +
                            (item.topic ? " · " + item.topic.title : "")
                          : item.contextLabel}
                      </span>
                    </RecordInspectorTrigger>
                    <div>
                      <time
                        className={
                          item.action.deadline && item.action.deadline < today
                            ? "past-due"
                            : ""
                        }
                      >
                        {!item.action.deadline
                          ? "Geen datum"
                          : item.action.deadline === today
                            ? "Vandaag"
                            : formatLocalDate(item.action.deadline)}
                      </time>
                      <ActionField
                        field="status"
                        action={item.action}
                        onSaved={setStatusMessage}
                      />
                      <ScheduleAction
                        action={item.action}
                        onSaved={setStatusMessage}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="dashboard-section__empty">
              {period
                ? "Geen open acties in deze selectie."
                : `Geen open acties voor ${currentActor.displayName}.`}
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
                <MeetingPreview key={meeting.id} meeting={meeting} />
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
