import { useInspectorDraft } from "../../design-system/patterns/use-inspector-draft"
import { InspectorDismiss } from "../../design-system/components/inspector-dismiss"
import { useMemo, useState, type FormEvent } from "react"
import { Link } from "react-router-dom"
import {
  buildAgendaSchedulingModel,
  meetingScopeLabel,
} from "../../application/queries"
import {
  ProjectJournalService,
  MeetingManagementError,
  MeetingManagementService,
} from "../../application/services"
import { useAppStore } from "../../app/state/app-store"
import { Button } from "../../design-system/components"
import { useEscapeKey } from "../../design-system/patterns"
import type { AgendaObjectType, UUID } from "../../domain"
import { formatLocalDate, todayAsLocalDate } from "../../utils"
import "./meetings.css"

const meetingService = new MeetingManagementService()

export interface ScheduleTarget {
  objectType: Extract<AgendaObjectType, "Project" | "Topic" | "Action">
  objectId: UUID
  sourceLabel: string
  initialReason?: string
  contributionId?: UUID
}
interface AgendaSchedulePanelProps extends ScheduleTarget {
  onClose: () => void
  onSaved: (message: string) => void
}

export function AgendaSchedulePanel({
  objectType,
  objectId,
  sourceLabel,
  initialReason = "",
  contributionId,
  onClose,
  onSaved,
}: AgendaSchedulePanelProps) {
  const draft = useInspectorDraft(onClose)
  useEscapeKey(draft.close)
  const session = useAppStore((state) => state.session)!
  const replaceDomainState = useAppStore((state) => state.replaceDomainState)
  const [meetingId, setMeetingId] = useState("")
  const [reason, setReason] = useState(initialReason)
  const [error, setError] = useState("")
  const model = useMemo(
    () =>
      buildAgendaSchedulingModel(
        session.state,
        objectType,
        objectId,
        todayAsLocalDate(),
        contributionId,
      ),
    [objectId, objectType, session, contributionId],
  )

  const [search, setSearch] = useState("")
  const query = search.trim().toLocaleLowerCase("nl")
  const searchable = model.availableMeetings.length + model.series.length > 5
  const matches = (m: (typeof model.availableMeetings)[number]) =>
    !searchable ||
    !query ||
    [
      m.title,
      m.number,
      m.type,
      m.date,
      formatLocalDate(m.date),
      meetingScopeLabel(session.state, m),
    ]
      .join(" ")
      .toLocaleLowerCase("nl")
      .includes(query)
  const choices = model.availableMeetings.filter(matches)
  const series = model.series.filter(matches)
  const canSchedule =
    model.availableMeetings.length > 0 || model.series.length > 0
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!meetingId) {
      setError("Kies een overleg waarop dit besproken moet worden.")
      return
    }
    const latest = useAppStore.getState().session?.state
    if (!latest) return
    try {
      const input = {
        title: sourceLabel,
        reason,
        discussionStatus: "Te bespreken",
        objectType,
        objectId,
      } as const
      if (meetingId.startsWith("next:")) {
        replaceDomainState(
          meetingService.queueNext(latest, meetingId.slice(5) as UUID, input),
        )
        draft.saved()
        onSaved("Klaargezet voor het volgende overleg")
        return
      }
      if (
        !buildAgendaSchedulingModel(
          latest,
          objectType,
          objectId,
          todayAsLocalDate(),
          contributionId,
        ).availableMeetings.some((m) => m.id === meetingId)
      ) {
        setError(
          "Dit overleg is niet meer beschikbaar. Kies een ander overleg.",
        )
        return
      }
      if (contributionId) {
        const project =
          objectType === "Project"
            ? objectId
            : latest.indices.topicById.get(objectId)?.projectId
        if (!project) throw new Error("Project niet gevonden.")
        const result = new ProjectJournalService().linkToMeeting(
          latest,
          project,
          objectId,
          latest.indices.updateById.has(contributionId) ? "Update" : "Evidence",
          contributionId,
          meetingId as UUID,
          { reason },
        )
        replaceDomainState(result.state)
        draft.saved()
        onSaved(result.message + " · back-up nodig")
        return
      }
      replaceDomainState(
        meetingService.saveAgendaItem(latest, meetingId as UUID, input).state,
      )
      draft.saved()
      onSaved(
        objectType === "Action"
          ? "Actie op de agenda van " +
              latest.indices.meetingById.get(meetingId as UUID)?.title +
              " · back-up nodig"
          : "Ingepland voor overleg in de lokale sessie · back-up nodig",
      )
    } catch (cause) {
      setError(
        cause instanceof MeetingManagementError
          ? (cause.issues[0]?.message ?? cause.message)
          : cause instanceof Error
            ? cause.message
            : "Inplannen voor overleg is mislukt.",
      )
    }
  }

  return (
    <aside
      className="meeting-panel record-inspector agenda-schedule-panel"
      role="dialog"
      aria-modal="false"
      aria-labelledby="agenda-schedule-title"
    >
      <header>
        <div>
          <span>In context plannen</span>
          <h2 id="agenda-schedule-title">Bespreken op overleg</h2>
        </div>
        <InspectorDismiss
          onClick={draft.close}
          aria-label="Overlegpaneel sluiten"
        />
      </header>

      <form
        {...draft.form}
        onChangeCapture={(e) => {
          if (!(
            e.target instanceof HTMLInputElement && e.target.type === "search"
          ))
            draft.form.onChangeCapture()
        }}
        onSubmit={submit}
        noValidate
      >
        <div className="meeting-panel__fixed">
          <span>{objectType === "Action" ? "Actie" : objectType}</span>
          <strong>{sourceLabel}</strong>
        </div>

        {searchable && (
          <input
            type="search"
            autoFocus
            aria-label="Zoek overleg"
            placeholder="Zoek op naam, datum of nummer…"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setMeetingId("")
              setError("")
            }}
          />
        )}
        {model.scheduledMeetings.length ? (
          <section className="agenda-schedule-panel__scheduled">
            <span>Reeds ingepland</span>
            <ul>
              {model.scheduledMeetings.map(({ meeting, agendaItem }) => (
                <li key={agendaItem.id}>
                  <Link to={`/meetings/${meeting.id}`}>{meeting.title}</Link>
                  <small>
                    {formatLocalDate(meeting.date)} ·{" "}
                    {agendaItem.discussionStatus}
                  </small>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {canSchedule ? (
          <fieldset className="agenda-schedule-panel__choices">
            <legend>Kies een overleg</legend>
            {!choices.length && !series.length && (
              <p role="status">Geen overleg gevonden voor deze zoekopdracht.</p>
            )}
            {series.map((m) => {
              const queued = m.nextAgenda?.some(
                (item) =>
                  item.objectId === objectId && item.objectType === objectType,
              )
              return (
                <label key={m.id}>
                  <input
                    type="radio"
                    name="meetingId"
                    disabled={queued}
                    value={"next:" + m.id}
                    checked={meetingId === "next:" + m.id}
                    onChange={(e) => setMeetingId(e.target.value)}
                  />
                  <span>
                    <strong>{m.title}</strong>
                    <small>
                      {queued ? "Al in wachtrij" : "Volgend overleg · wachtrij"}{" "}
                      · na {formatLocalDate(m.date)}
                    </small>
                  </span>
                </label>
              )
            })}
            {choices.map((meeting, index) => (
              <label key={meeting.id}>
                <input
                  autoFocus={!searchable && index === 0}
                  type="radio"
                  name="meetingId"
                  value={meeting.id}
                  checked={meetingId === meeting.id}
                  onChange={(event) => {
                    setMeetingId(event.target.value)
                    setError("")
                  }}
                />
                <span>
                  <strong>{meeting.title}</strong>
                  {model.extendable.has(meeting.id) && (
                    <small>
                      Voegt deze bijdrage toe aan het bestaande agendapunt.
                    </small>
                  )}
                  <small>
                    {formatLocalDate(meeting.date)} · {meeting.type} ·{" "}
                    {meetingScopeLabel(session.state, meeting)}
                  </small>
                </span>
              </label>
            ))}
          </fieldset>
        ) : (
          <div className="agenda-schedule-panel__empty">
            <strong>Geen beschikbaar gepland overleg</strong>
            <p>
              Maak eerst een toekomstig conceptoverleg binnen de juiste groep of
              het juiste project.
            </p>
            <Link className="button button--secondary" to="/meetings/new">
              + Nieuw overleg
            </Link>
          </div>
        )}

        {canSchedule ? (
          <label>
            <span>Reden of gewenste bespreking</span>
            <textarea
              rows={4}
              value={reason}
              placeholder="Optioneel: wat moet tijdens het overleg aan bod komen?"
              onChange={(event) => setReason(event.target.value)}
            />
          </label>
        ) : null}

        {error ? (
          <small role="alert" className="agenda-schedule-panel__error">
            {error}
          </small>
        ) : null}

        <footer>
          <Button variant="tertiary" onClick={draft.close}>
            Annuleren
          </Button>
          {canSchedule ? (
            <Button type="submit">Op agenda plaatsen</Button>
          ) : null}
        </footer>
      </form>
    </aside>
  )
}
