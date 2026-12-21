import { usePhone } from "../../design-system/components/use-phone"
import { PhoneWork } from "./phone-work"
import { workPeriod } from "../../app/state/local-actor"
import { FollowUpFields } from "../actions/follow-up-fields"
import type { Actor, UUID } from "../../domain"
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
function meetingCaption(meeting: { title: string; date: string }) {
  const day = meeting.date.split("-").reverse().join("/")
  return meeting.title.includes(day)
    ? meeting.title
    : formatLocalDate(meeting.date) + " · " + meeting.title
}

export function DashboardPage() {
  const phone = usePhone()
  const session = useAppStore((state) => state.session)
  const setImportPanelOpen = useAppStore((state) => state.setImportPanelOpen)
  const [statusMessage, setStatusMessage] = useState("")

  const currentActorId = session?.state.records.config[0]?.currentActorId
  const today = useLocalDay()
  const [params, setParams] = useSearchParams()
  const preference = workPeriod(
    session?.state.records.config[0]?.dataSetId,
    currentActorId,
  )
  const period = personalPeriod(params.get("timing") ?? preference)
  function selectPeriod(value: PersonalPeriod | "", clearProject = false) {
    const next = new URLSearchParams(params)
    if (clearProject) next.delete("project")
    if (value) next.set("timing", value)
    else if (preference) next.set("timing", "all")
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

  const currentActor = currentActorId
    ? session.state.indices.actorById.get(currentActorId)
    : undefined

  return (
    <div className="dashboard-page workspace-page">
      {(!phone || !currentActor) && (
        <ModuleHeading title="Mijn werk">
          {currentActor && <small>{currentActor.displayName}</small>}
        </ModuleHeading>
      )}

      {statusMessage ? (
        <p className="dashboard-status" role="status">
          {statusMessage}
        </p>
      ) : null}

      <div className="dashboard-sections">
        <MyWork
          key={[
            session.state.records.config[0]?.dataSetId,
            currentActorId,
            today,
          ].join(":")}
          dataset={session.state.records.config[0]!.dataSetId}
          currentActor={currentActor}
          today={today}
          model={model}
          period={period}
          selectPeriod={selectPeriod}
          setStatusMessage={setStatusMessage}
        />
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

function MyWork({
  dataset,
  currentActor,
  today,
  model,
  period,
  selectPeriod,
  setStatusMessage,
}: {
  dataset: UUID
  currentActor: Actor | undefined
  today: string
  model: ReturnType<typeof buildDashboardModel>
  period: PersonalPeriod | ""
  selectPeriod: (value: PersonalPeriod | "", clearProject?: boolean) => void
  setStatusMessage: (message: string) => void
}) {
  const phone = usePhone()
  const key = "olv:dagkeuze:" + dataset + ":" + currentActor?.id
  const [saved, setSaved] = useState<string[]>(() => {
    if (!currentActor) return []
    try {
      const [day, ...ids] = (localStorage.getItem(key) ?? "").split("|")
      return day === today ? ids.slice(0, 3) : []
    } catch {
      return []
    }
  })
  const [onlyPicks, showPicks] = useState(false)
  const [limit, setLimit] = useState(8)
  const picks = new Set(
    model.personal[""]
      .filter((i) => saved.includes(i.action.id))
      .map((i) => i.action.id),
  )
  function togglePick(id: UUID) {
    const next = new Set(picks)
    if (!next.delete(id) && next.size < 3) next.add(id)
    setSaved([...next])
    if (!next.size) showPicks(false)
    try {
      localStorage.setItem(key, [today, ...next].join("|"))
    } catch {
      setStatusMessage(
        "De dagkeuze blijft enkel hier zichtbaar. Browseropslag is niet beschikbaar.",
      )
    }
  }
  const upcoming = model.upcomingMeetings[0]
  const count = upcoming
    ? (model.agenda.actionIdsByMeeting.get(upcoming.id)?.size ?? 0)
    : 0
  const focused = onlyPicks && picks.size > 0
  const current = focused ? "" : period
  const matching = focused
    ? model.personal[""].filter((i) => picks.has(i.action.id))
    : model.personal[current]
  const rank = ({ action: a }: (typeof matching)[number]) =>
    picks.has(a.id)
      ? 0
      : a.deadline && a.deadline <= today
        ? 1
        : a.followUpDate && a.followUpDate <= today
          ? 2
          : model.agenda.nextByAction.has(a.id)
            ? 3
            : 4
  const ranked = [...matching].sort((a, b) => rank(a) - rank(b))
  const preview = ranked.slice(0, limit)
  function filter(value: PersonalPeriod | "", clearProject = false) {
    showPicks(false)
    setLimit(8)
    selectPeriod(value, clearProject)
  }
  if (phone && currentActor)
    return (
      <PhoneWork
        model={model}
        today={today}
        items={ranked}
        picks={picks}
        togglePick={togglePick}
        focused={focused}
        showPicks={showPicks}
        period={current}
        filter={filter}
        onSaved={setStatusMessage}
        upcoming={
          upcoming && (
            <>
              <Link to={"/meetings/" + upcoming.id}>
                Volgend overleg · {meetingCaption(upcoming)}
              </Link>
              {count > 0 && (
                <Link
                  to={"/actions?overleg=" + upcoming.id + "&groep=eigenaar"}
                >
                  {count} {count === 1 ? "actie" : "acties"} per eigenaar →
                </Link>
              )}
            </>
          )
        }
      />
    )
  return (
    <section
      className="dashboard-section dashboard-my-work"
      aria-label="Mijn open acties"
    >
      <div className="dashboard-section__heading">
        <div>
          <h2>Mijn open acties</h2>
        </div>
        {currentActor && !focused ? (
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
          !currentActor && <Link to="/actions">Alle acties</Link>
        )}
      </div>
      {upcoming && (
        <div className="next-agenda">
          <Link to={"/meetings/" + upcoming.id}>
            Volgend overleg · {meetingCaption(upcoming)}
          </Link>
          {count > 0 && (
            <Link to={"/actions?overleg=" + upcoming.id + "&groep=eigenaar"}>
              {count} {count === 1 ? "actie" : "acties"} per eigenaar →
            </Link>
          )}
        </div>
      )}
      {currentActor && (
        <div
          className="day-scopes"
          role="group"
          aria-label="Persoonlijke selectie"
        >
          <button aria-pressed={!focused && !period} onClick={() => filter("")}>
            Alles <b>{model.myActionCount}</b>
          </button>
          <button
            type="button"
            aria-pressed={focused}
            title="Kies met de ster maximaal drie acties voor vandaag op dit toestel"
            disabled={picks.size === 0}
            onClick={() => showPicks(!focused)}
          >
            <span aria-hidden="true" className="pick-star">
              ★
            </span>{" "}
            Dagkeuze <b>{picks.size}/3</b>
          </button>
          {(Object.keys(personalPeriods) as PersonalPeriod[]).map((key) => (
            <button
              key={key}
              data-period={key}
              title={
                key === "followUp"
                  ? "Opvolgdatum vandaag of eerder"
                  : key === "discussion"
                    ? "Open acties op de agenda van een komend overleg"
                    : undefined
              }
              aria-pressed={!focused && period === key}
              onClick={() => filter(!focused && period === key ? "" : key)}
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
            {preview.map((item) => {
              const action = item.action
              const next = model.agenda.nextByAction.get(action.id)
              const picked = picks.has(action.id)
              return (
                <li key={action.id}>
                  <ActionField
                    action={action}
                    field="complete"
                    onSaved={setStatusMessage}
                  />
                  <button
                    className="pick-day"
                    type="button"
                    aria-label={"Dagkeuze · " + action.code}
                    title={
                      picked
                        ? "Uit dagkeuze halen"
                        : picks.size === 3
                          ? "Haal eerst een actie uit je dagkeuze"
                          : "Kies voor vandaag"
                    }
                    aria-pressed={picked}
                    disabled={!picked && picks.size === 3}
                    onClick={() => togglePick(action.id)}
                  >
                    {picked ? "★" : "☆"}
                  </button>
                  <span className="work-source">
                    <RecordInspectorTrigger type="action" id={action.id}>
                      <strong>{action.title}</strong>
                      <span>
                        {item.project
                          ? item.projectLabel +
                            (item.topic ? " · " + item.topic.title : "")
                          : item.contextLabel}
                      </span>
                    </RecordInspectorTrigger>
                    {next && (
                      <Link to={"/meetings/" + next.id} title={next.title}>
                        {meetingCaption(next)}
                      </Link>
                    )}
                    <small className="work-mobile-state">
                      {item.project?.code && item.project.code + " · "}
                      {action.status}
                      {action.followUpDate
                        ? " · Opvolgen " + formatLocalDate(action.followUpDate)
                        : next && " · Overleg " + formatLocalDate(next.date)}
                    </small>
                  </span>
                  <time
                    className={
                      action.deadline && action.deadline < today
                        ? "past-due"
                        : ""
                    }
                  >
                    {action.deadline
                      ? "Deadline " +
                        (action.deadline === today
                          ? "vandaag"
                          : formatLocalDate(action.deadline))
                      : "Geen deadline"}
                  </time>
                  <FollowUpFields
                    key={action.id}
                    action={action}
                    onSaved={setStatusMessage}
                  />
                  <ScheduleAction action={action} onSaved={setStatusMessage} />
                </li>
              )
            })}
          </ul>
          {matching.length > preview.length && (
            <button
              className="show-more-work"
              type="button"
              onClick={() => setLimit(limit + 24)}
            >
              Meer tonen
            </button>
          )}
        </>
      ) : (
        <p className="dashboard-section__empty">
          {period
            ? "Geen open acties in deze selectie."
            : `Geen open acties voor ${currentActor.displayName}.`}
        </p>
      )}
    </section>
  )
}
