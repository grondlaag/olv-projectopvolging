import { useInspectorDraft } from "../../design-system/patterns/use-inspector-draft"
import { InspectorDismiss } from "../../design-system/components/inspector-dismiss"
import { MeetingReportHierarchy } from "./meeting-report-hierarchy"
import { useState, useMemo, type FormEvent } from "react"
import { useNavigate, Link } from "react-router-dom"
import { useAppStore } from "../../app/state/app-store"
import { formatLocalDate, todayAsLocalDate } from "../../utils"
import type { Meeting, UUID } from "../../domain"
import {
  archiveMeeting,
  deleteMeeting,
  hasMeetingHistory,
  planMeeting,
  prependMeeting,
  series,
  shiftMeeting,
} from "../../application/services/meeting-calendar"
import { MeetingManagementService } from "../../application/services/meeting-management-service"
import {
  followingDate,
  nextDay,
} from "../../application/queries/meeting-series"
import { reconstructMinutes } from "../../application/queries/meeting-history"
import {
  buildMeetingDetailModel,
  type MeetingListItem,
} from "../../application/queries/meeting-query"
import { Button } from "../../design-system/components"
import { ConnectPoint } from "./point-controls"
import { inboxPoint } from "../../application/services/meeting-points"
import "./overleg.css"

function useCalendar() {
  const state = useAppStore((s) => s.session!.state)
  const [error, warn] = useState("")
  function commit(fn: (s: typeof state) => typeof state) {
    try {
      const store = useAppStore.getState()
      store.replaceDomainState(fn(store.session!.state))
      warn("")
      return true
    } catch (cause) {
      warn((cause as Error).message)
      return false
    }
  }
  return { state, commit, warning: error && <p role="alert">{error}</p> }
}
export function AdHoc({ close }: { close: () => void }) {
  const { commit, warning } = useCalendar()
  const navigate = useNavigate()
  const draft = useInspectorDraft(close)
  const [date, setDate] = useState(() => todayAsLocalDate())
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const title = String(
      new FormData(event.currentTarget).get("title") ?? "",
    ).trim()
    let id = ""
    if (
      commit((s) => {
        const r = new MeetingManagementService().createMeeting(s, {
          title,
          date: date as Meeting["date"],
          type: "Ad hoc",
          scopeType: "Portfolio",
          status: "Concept",
          participants: [],
        })
        id = r.record.id
        return r.state
      })
    ) {
      draft.saved()
      navigate("/meetings/" + id)
    }
  }
  return (
    <aside
      className="record-inspector meeting-panel point-panel"
      role="dialog"
      aria-label="Ad-hocoverleg"
    >
      <header>
        <h2>Ad-hocoverleg</h2>
        <InspectorDismiss onClick={draft.close} />
      </header>
      <form {...draft.form} onSubmit={save}>
        <label>
          Titel
          <input
            name="title"
            autoFocus
            required
            placeholder="Waarover gaat het?"
          />
        </label>
        <label>
          Overlegdatum
          <input
            type="date"
            required
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>
        <small>
          {date && date < todayAsLocalDate()
            ? "Voeg de besproken punten toe en open Verslag om het concept te maken. Controleer ook de huidige openstaande acties."
            : "Eenmalig · alle projecten. Ook een datum in het verleden is mogelijk."}
        </small>
        {warning}
        <Button type="submit">Agenda openen</Button>
      </form>
    </aside>
  )
}

export function CalendarControls({
  meeting: m,
  select,
}: {
  meeting: Meeting
  select: (id?: UUID) => void
}) {
  const { state, commit, warning } = useCalendar()
  const { list, invalid } = useMemo(() => series(state, m.id), [state, m.id])
  const i = list.findIndex((x) => x.id === m.id)
  const next = list[i + 1]
  const [confirm, ask] = useState(false)
  const [message, tell] = useState("")
  const protectedRecord = hasMeetingHistory(state, m)
  const editable = m.status === "Concept" && !m.endedAt
  const date = followingDate(m)
  return (
    <div className="calendar-controls">
      {warning}
      {message && <p role="status">{message}</p>}
      {invalid && (
        <p role="alert">Controleer de bronkoppelingen in deze reeks.</p>
      )}
      <details open={!!m.cadence || list.length > 1}>
        <summary>
          {m.cadence
            ? {
                week: "Wekelijks",
                fortnight: "Tweewekelijks",
                month: "Maandelijks",
              }[m.cadence]
            : "Momenten"}{" "}
          · {list.length}
        </summary>
        <div className="series-dates">
          {list.map((x) => (
            <button
              type="button"
              aria-current={x.id === m.id ? "date" : undefined}
              key={x.id}
              onClick={() => select(x.id)}
            >
              {formatLocalDate(x.date)}{" "}
              <small>
                {x.extraSession ? "Extra · " : ""}
                {x.number} · {x.status}
              </small>
            </button>
          ))}
        </div>
      </details>
      {editable && !invalid && i === 0 && (m.cadence || next) && (
        <details>
          <summary>Eerder overleg toevoegen</summary>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              const date = String(new FormData(e.currentTarget).get("date"))
              if (commit((s) => prependMeeting(s, m.id, date)))
                tell("Eerder overleg toegevoegd.")
            }}
          >
            <label>
              Datum vóór {formatLocalDate(m.date)}
              <input name="date" type="date" required />
            </label>
            <Button type="submit">Vooraan toevoegen</Button>
          </form>
        </details>
      )}
      {editable && !invalid && (
        <details>
          <summary>Datum wijzigen</summary>
          <form
            key={m.date}
            onSubmit={(e) => {
              e.preventDefault()
              const f = new FormData(e.currentTarget)
              tell(
                commit((s) =>
                  shiftMeeting(s, m.id, String(f.get("date")), f.has("rest")),
                )
                  ? "Datum bijgewerkt."
                  : "",
              )
            }}
          >
            <label>
              Nieuwe datum
              <input type="date" name="date" defaultValue={m.date} required />
            </label>
            {next && (
              <label>
                <input type="checkbox" name="rest" /> Ook de{" "}
                {list.length - i - 1} volgende momenten verschuiven
              </label>
            )}
            <Button type="submit">Datum aanpassen</Button>
          </form>
        </details>
      )}
      {!invalid && (!next || (!next.endedAt && next.status === "Concept")) && (
        <details>
          <summary>
            {next
              ? "Extra overleg tussenvoegen"
              : m.cadence
                ? "Reeks verlengen"
                : "Vervolg plannen"}
          </summary>
          <form
            key={m.date + (next?.id ?? "")}
            onSubmit={(e) => {
              e.preventDefault()
              const f = new FormData(e.currentTarget)
              const count = Number(f.get("count") ?? 1)
              tell(
                commit((s) =>
                  planMeeting(s, m.id, String(f.get("date")), count),
                )
                  ? count === 1
                    ? "Overleg toegevoegd."
                    : count + " momenten toegevoegd."
                  : "",
              )
            }}
          >
            <label>
              {next
                ? "Datum vóór " + formatLocalDate(next.date)
                : "Eerste vervolgdatum"}
              <input
                name="date"
                type="date"
                required
                min={nextDay(m.date)}
                defaultValue={next ? "" : date}
              />
            </label>
            {!next && m.cadence && (
              <label>
                Aantal nieuwe momenten
                <input
                  type="number"
                  name="count"
                  min="1"
                  max="52"
                  defaultValue={1}
                  required
                />
              </label>
            )}
            <small>
              Deelnemers en vaste punten gaan mee. Aanwezigheden starten leeg.
            </small>
            <Button type="submit">{next ? "Tussenvoegen" : "Inplannen"}</Button>
          </form>
        </details>
      )}
      {!confirm ? (
        <Button variant="tertiary" onClick={() => ask(true)}>
          {protectedRecord ? "Archiveren" : "Overleg verwijderen"}
        </Button>
      ) : (
        <div className="point-confirm">
          <p>
            {protectedRecord
              ? "Dit overleg bevat historiek. Het blijft raadpleegbaar in Archief."
              : "Dit overleg met zijn agenda en deelnemers verwijderen? Gekoppelde projecten, topics en acties blijven bewaard."}
          </p>
          <Button
            onClick={() => {
              if (
                commit((s) =>
                  protectedRecord
                    ? archiveMeeting(s, m.id, true)
                    : deleteMeeting(s, m.id),
                )
              )
                select()
            }}
          >
            {protectedRecord
              ? "Archiveren bevestigen"
              : "Verwijderen bevestigen"}
          </Button>
          <Button variant="tertiary" onClick={() => ask(false)}>
            Annuleren
          </Button>
        </div>
      )}
    </div>
  )
}

export function History({
  items: available,
  archive,
}: {
  items: readonly MeetingListItem[]
  archive: boolean
}) {
  const { state, commit, warning } = useCalendar()
  const [picked, pick] = useState<UUID>()
  const [version, choose] = useState<number>()
  const [error, warn] = useState("")
  const [busy, working] = useState(false)
  const today = todayAsLocalDate()
  const m = (available.find((x) => x.meeting.id === picked) ?? available[0])
    ?.meeting
  const model = m
    ? buildMeetingDetailModel(
        state,
        m.id,
        today,
        m.id === picked ? version : undefined,
      )
    : undefined
  if (!m || !model)
    return (
      <p className="meeting-empty">
        {archive
          ? "Geen gearchiveerd overleg binnen deze selectie."
          : "Geen opgeslagen verslagen of eerdere overleggen binnen deze selectie."}
      </p>
    )
  const pending = archive
    ? []
    : model.agenda.filter((item) => inboxPoint(state, item))
  const report = model.selectedReportItems.length
    ? model.selectedReport
    : undefined
  const lines = report ? undefined : reconstructMinutes(state, model)
  async function exportFile(copy: boolean) {
    if (!model) return
    working(true)
    try {
      const files =
        await import("../../infrastructure/files/meeting-document-service")
      const doc = files.buildMeetingDocument(model, "report", lines)
      if (report)
        doc.fileName = doc.fileName.replace(
          /\.pdf$/,
          "-v" + report.version + ".pdf",
        )
      if (copy) await files.copyMeetingRichText(doc)
      else await files.downloadMeetingPdf(doc)
      warn("")
    } catch (e) {
      warn((e as Error).message)
    } finally {
      working(false)
    }
  }
  return (
    <div className="meeting-history">
      <nav aria-label="Eerdere overlegmomenten">
        {available.map(({ meeting: x, reportCount }) => (
          <button
            key={x.id}
            aria-current={x.id === m.id ? "true" : undefined}
            onClick={() => {
              pick(x.id)
              choose(undefined)
              warn("")
            }}
          >
            <small>
              {formatLocalDate(x.date)} ·{" "}
              {reportCount
                ? reportCount === 1
                  ? "1 versie"
                  : reportCount + " versies"
                : "Geen opgeslagen verslag"}
            </small>
            <strong>{x.title}</strong>
          </button>
        ))}
      </nav>
      <article key={m.id}>
        <header>
          <div>
            <small>
              {formatLocalDate(m.date)} · {model.scopeLabel}
            </small>
            <h2>{m.title}</h2>
          </div>
          {model.selectedReport && (
            <select
              aria-label="Historische versie"
              value={model.selectedReport.version}
              onChange={(e) => {
                pick(m.id)
                choose(Number(e.target.value))
              }}
            >
              {model.reports.map((r) => (
                <option key={r.id} value={r.version}>
                  v{r.version} · {r.status} ·{" "}
                  {formatLocalDate(r.finalDate ?? r.draftDate ?? m.date)}
                </option>
              ))}
            </select>
          )}
        </header>
        <div className="point-tools">
          {!archive && (
            <Link
              to={
                "/meetings/" +
                m.id +
                "?modus=report" +
                (report ? "&versie=" + report.version : "")
              }
            >
              Open overlegdossier
            </Link>
          )}
          {archive && (
            <Button
              variant="secondary"
              onClick={() => commit((s) => archiveMeeting(s, m.id, false))}
            >
              Herstellen
            </Button>
          )}
          {(report || !!lines?.length) && (
            <>
              <Button disabled={busy} onClick={() => void exportFile(false)}>
                {report ? "Verslag als PDF" : "Reconstructie als PDF"}
              </Button>
              <Button
                disabled={busy}
                variant="secondary"
                onClick={() => void exportFile(true)}
              >
                Kopiëren
              </Button>
            </>
          )}
        </div>
        {warning}
        {error && <p role="alert">{error}</p>}
        {report ? (
          <MeetingReportHierarchy model={model} editable={false} />
        ) : (
          <>
            <h3>
              Reconstructie ·{" "}
              {model.selectedReport
                ? "versie zonder opgeslagen tekst"
                : "geen opgeslagen verslag"}
            </h3>
            {lines?.length ? (
              lines.map(({ text, level }, i) =>
                level ? <h4 key={i}>{text}</h4> : <p key={i}>{text}</p>,
              )
            ) : (
              <p>
                Geen gekoppelde agendapunten, bijdragen of acties om een verslag
                uit op te bouwen.
              </p>
            )}
          </>
        )}
        {!!pending.length && (
          <section>
            <h3>Nog te koppelen</h3>
            <p>
              Je verplaatst de bron naar een project. Opgeslagen verslagversies
              blijven ongewijzigd.
            </p>
            {pending.map((item) => (
              <div key={item.id} className="point-tools">
                <ConnectPoint item={item} />
                {item.title}
              </div>
            ))}
          </section>
        )}
        {m.agendaVersions?.map((v, i) => (
          <details key={v.id}>
            <summary>Vastgelegde agenda · v{i + 1}</summary>
            <p>{v.text}</p>
          </details>
        ))}
      </article>
    </div>
  )
}
