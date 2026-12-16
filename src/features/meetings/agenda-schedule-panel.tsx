import { useInspectorDraft } from "../../design-system/patterns/use-inspector-draft"
import { InspectorDismiss } from "../../design-system/components/inspector-dismiss"
import { useMemo, useState, type FormEvent } from "react"
import { Link } from "react-router-dom"
import {
  buildAgendaSchedulingModel,
  meetingScopeLabel,
} from "../../application/queries"
import {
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

interface AgendaSchedulePanelProps {
  objectType: Extract<AgendaObjectType, "Project" | "Topic" | "Action">
  objectId: UUID
  sourceLabel: string
  initialReason?: string
  onClose: () => void
  onSaved: (message: string) => void
}

export function AgendaSchedulePanel({
  objectType,
  objectId,
  sourceLabel,
  initialReason = "",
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
      ),
    [objectId, objectType, session],
  )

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
        objectType === "Action" &&
        !buildAgendaSchedulingModel(
          latest,
          objectType,
          objectId,
          todayAsLocalDate(),
        ).availableMeetings.some((m) => m.id === meetingId)
      ) {
        setError(
          "Dit overleg is niet meer beschikbaar. Kies een ander overleg.",
        )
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
          : "Ingepland voor overleg in de lokale sessie",
      )
    } catch (cause) {
      setError(
        cause instanceof MeetingManagementError
          ? (cause.issues[0]?.message ?? cause.message)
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

      <form {...draft.form} onSubmit={submit} noValidate>
        <div className="meeting-panel__fixed">
          <span>{objectType === "Action" ? "Actie" : objectType}</span>
          <strong>{sourceLabel}</strong>
        </div>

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
            {model.series.map((m) => {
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
            {model.availableMeetings.map((meeting, index) => (
              <label key={meeting.id}>
                <input
                  autoFocus={index === 0}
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
              Maak eerst een toekomstig conceptoverleg binnen de juiste
              portfolio-, hoofdstuk-, cluster- of projectscope.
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
