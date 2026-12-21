import { usePhone } from "../../design-system/components/use-phone"
import { PhoneSheet } from "../../design-system/components/phone-sheet"
import { Icon } from "../../design-system/components/icon"
import "./phone-meetings.css"
import { series } from "../../application/services/meeting-calendar"
import { InspectorDismiss } from "../../design-system/components/inspector-dismiss"
import { AdHoc, History, CalendarControls } from "./calendar-controls"
import { useMemo, useState } from "react"
import { useNavigate, useSearchParams } from "react-router-dom"
import {
  buildMeetingListItems,
  filterMeetingListItems,
  type MeetingFilters,
} from "../../application/queries"
import { useAppStore } from "../../app/state/app-store"
import {
  Badge,
  Button,
  EmptyState,
  FilterPanel,
  PageHeader,
  ModuleHeading,
  SavedViewsControl,
  TableDisplayControl,
} from "../../design-system/components"
import { useWorkspacePreferences } from "../../app/preferences/workspace-preferences"
import { meetingScopeTypes, meetingStatuses } from "../../domain"
import { formatLocalDate, todayAsLocalDate } from "../../utils"
import "./meetings.css"

const meetingTableColumns = [
  { id: "date", label: "Datum", required: true },
  { id: "meeting", label: "Overleg", required: true },
  { id: "scope", label: "Scope" },
  { id: "chair", label: "Voorzitter" },
  { id: "participants", label: "Deelnemers" },
  { id: "agenda", label: "Agenda" },
  { id: "status", label: "Status" },
] as const

export function MeetingsPage() {
  const phone = usePhone()
  const [searching, setSearching] = useState(false)
  const [filtering, setFiltering] = useState(false)
  const navigate = useNavigate()
  const [searchParameters, setSearchParameters] = useSearchParams()
  const session = useAppStore((state) => state.session)
  const setImportPanelOpen = useAppStore((state) => state.setImportPanelOpen)
  const preferences = useWorkspacePreferences()
  const tablePreference = preferences.tables.meetings ?? {
    density: "comfortable" as const,
    hiddenColumns: [],
  }
  const hiddenColumns = useMemo(
    () => new Set(tablePreference.hiddenColumns),
    [tablePreference.hiddenColumns],
  )
  const requestedScope = searchParameters.get("scope") ?? ""
  const requestedStatus = searchParameters.get("status") ?? ""
  const filters = useMemo<MeetingFilters>(
    () => ({
      search: searchParameters.get("zoeken") ?? "",
      type: searchParameters.get("type") ?? "",
      scopeType: meetingScopeTypes.includes(
        requestedScope as (typeof meetingScopeTypes)[number],
      )
        ? (requestedScope as MeetingFilters["scopeType"])
        : "",
      status: meetingStatuses.includes(
        requestedStatus as (typeof meetingStatuses)[number],
      )
        ? (requestedStatus as MeetingFilters["status"])
        : "",
      dateFrom: searchParameters.get("vanaf") ?? "",
      dateTo: searchParameters.get("tot") ?? "",
    }),
    [requestedScope, requestedStatus, searchParameters],
  )
  const view = searchParameters.get("weergave") ?? "Overleggen"
  const archived = view === "Archief"
  const quick = searchParameters.has("adhoc")
  function closeQuick() {
    const params = new URLSearchParams(searchParameters)
    params.delete("adhoc")
    setSearchParameters(params, { replace: true })
  }
  const items = useMemo(
    () => (session ? buildMeetingListItems(session.state, archived) : []),
    [session, archived],
  )
  const [sort, setSort] = useState<"auto" | "asc" | "desc" | "title">("auto")
  const today = todayAsLocalDate()
  const filtered = useMemo(
    () =>
      [...filterMeetingListItems(items, filters)].sort(
        ({ meeting: a }, { meeting: b }) => {
          if (sort === "title") return a.title.localeCompare(b.title, "nl")
          const delta = a.date.localeCompare(b.date)
          if (sort !== "auto") return sort === "asc" ? delta : -delta
          const next = (date: string, status: string) =>
            date >= today && status === "Concept"
          const first = next(a.date, a.status),
            second = next(b.date, b.status)
          return first === second ? (first ? delta : -delta) : first ? -1 : 1
        },
      ),
    [filters, items, sort, today],
  )
  const history = useMemo(
    () =>
      filtered
        .filter(
          (x) =>
            archived ||
            x.reportCount ||
            x.meeting.endedAt ||
            x.meeting.date <= today ||
            x.meeting.status === "Definitief",
        )
        .sort((a, b) => b.meeting.date.localeCompare(a.meeting.date)),
    [filtered, archived, today],
  )
  const sequences = useMemo(() => {
    if (!session || view !== "Reeksen") return []
    const seen = new Set<string>()
    const byId = new Map(items.map((item) => [item.meeting.id, item]))
    return filtered.flatMap(({ meeting }) => {
      if (seen.has(meeting.id)) return []
      const { list, invalid } = series(session.state, meeting.id)
      list.forEach((m) => seen.add(m.id))
      if (!meeting.cadence && list.length < 2 && !invalid) return []
      const moments = list.flatMap((m) => byId.get(m.id) ?? [])
      return moments.length ? [{ moments, invalid }] : []
    })
  }, [filtered, items, view, session])
  const [picked, pick] = useState<string>()
  const selection = items.find((item) => item.meeting.id === picked)
  const openMeeting = (meeting: (typeof items)[number]["meeting"]) =>
    navigate(
      "/meetings/" +
        meeting.id +
        (meeting.status === "Definitief" ? "?modus=report" : ""),
    )
  const types = useMemo(
    () => [...new Set(items.map((item) => item.meeting.type))].sort(),
    [items],
  )

  if (!session) {
    return (
      <div className="meetings-page">
        <PageHeader
          eyebrow="Samenwerking"
          title="Overleg"
          description="Voorbereiden, verwerken en historisch vastleggen in één projectcontext."
        />
        <EmptyState
          title="Open eerst een projectgegevensbestand"
          description="Na import verschijnen hier overlegmomenten, agenda's en verslagen."
          action={
            <Button onClick={() => setImportPanelOpen(true)}>
              JSON openen of nieuw starten
            </Button>
          }
        />
      </div>
    )
  }

  const setFilter = <K extends keyof MeetingFilters>(
    field: K,
    value: MeetingFilters[K],
  ) => {
    const parameters = new URLSearchParams(searchParameters)
    const keys: Record<keyof MeetingFilters, string> = {
      search: "zoeken",
      type: "type",
      scopeType: "scope",
      status: "status",
      dateFrom: "vanaf",
      dateTo: "tot",
    }
    if (value) parameters.set(keys[field], value)
    else parameters.delete(keys[field])
    setSearchParameters(parameters, { replace: true })
  }

  function resetFilters() {
    const parameters = new URLSearchParams(searchParameters)
    for (const key of ["zoeken", "type", "scope", "status", "vanaf", "tot"])
      parameters.delete(key)
    setSearchParameters(parameters, { replace: true })
  }

  const activeFilters = [
    ...(filters.search
      ? [
          {
            id: "search",
            label: `Zoeken: ${filters.search}`,
            onRemove: () => setFilter("search", ""),
          },
        ]
      : []),
    ...(filters.type
      ? [
          {
            id: "type",
            label: `Type: ${filters.type}`,
            onRemove: () => setFilter("type", ""),
          },
        ]
      : []),
    ...(filters.scopeType
      ? [
          {
            id: "scope",
            label: `Scope: ${filters.scopeType}`,
            onRemove: () => setFilter("scopeType", ""),
          },
        ]
      : []),
    ...(filters.status
      ? [
          {
            id: "status",
            label: `Status: ${filters.status}`,
            onRemove: () => setFilter("status", ""),
          },
        ]
      : []),
    ...(filters.dateFrom
      ? [
          {
            id: "from",
            label: `Vanaf: ${formatLocalDate(filters.dateFrom)}`,
            onRemove: () => setFilter("dateFrom", ""),
          },
        ]
      : []),
    ...(filters.dateTo
      ? [
          {
            id: "to",
            label: `Tot: ${formatLocalDate(filters.dateTo)}`,
            onRemove: () => setFilter("dateTo", ""),
          },
        ]
      : []),
  ]

  const fields = (
    <>
      {" "}
      <label>
        <span>Type</span>
        <select
          value={filters.type}
          onChange={(event) => setFilter("type", event.target.value)}
        >
          <option value="">Alle types</option>
          {types.map((type) => (
            <option key={type}>{type}</option>
          ))}
        </select>
      </label>
      <label>
        <span>Scope</span>
        <select
          value={filters.scopeType}
          onChange={(event) =>
            setFilter(
              "scopeType",
              event.target.value as MeetingFilters["scopeType"],
            )
          }
        >
          <option value="">Alle scopes</option>
          {meetingScopeTypes.map((type) => (
            <option key={type}>{type}</option>
          ))}
        </select>
      </label>
      <label>
        <span>Status</span>
        <select
          value={filters.status}
          onChange={(event) =>
            setFilter("status", event.target.value as MeetingFilters["status"])
          }
        >
          <option value="">Alle statussen</option>
          {meetingStatuses.map((status) => (
            <option key={status}>{status}</option>
          ))}
        </select>
      </label>
      <label>
        <span>Vanaf</span>
        <input
          type="date"
          value={filters.dateFrom}
          onChange={(event) => setFilter("dateFrom", event.target.value)}
        />
      </label>
      <label>
        <span>Tot en met</span>
        <input
          type="date"
          value={filters.dateTo}
          onChange={(event) => setFilter("dateTo", event.target.value)}
        />
      </label>
    </>
  )
  const count =
    view === "Reeksen"
      ? sequences.length
      : view === "Overleggen"
        ? filtered.length
        : history.length
  function stopSearch() {
    setSearching(false)
    setFilter("search", "")
  }
  return (
    <div className="meetings-page workspace-page">
      {phone ? (
        <ModuleHeading title="Overleg" className="mobile-calendar-title">
          {searching || filters.search ? (
            <>
              <input
                type="search"
                aria-label="Zoek overleg"
                placeholder="Zoek overleg…"
                autoFocus={searching}
                value={filters.search}
                onChange={(e) => setFilter("search", e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") stopSearch()
                }}
              />
              <button aria-label="Zoeken sluiten" onClick={stopSearch}>
                ×
              </button>
            </>
          ) : (
            <>
              <span>{count}</span>
              <button
                aria-label="Zoek overleg"
                onClick={() => setSearching(true)}
              >
                <Icon name="search" />
              </button>
            </>
          )}
        </ModuleHeading>
      ) : (
        <ModuleHeading className="meeting-line" title="Overleg">
          <small>
            {view === "Reeksen"
              ? sequences.length
              : view === "Overleggen"
                ? filtered.length
                : history.length}
          </small>
        </ModuleHeading>
      )}
      <div className="calendar-top">
        <div className="point-tabs" role="group" aria-label="Overlegweergave">
          {["Overleggen", "Reeksen", "Verslagen", "Archief"].map((v) => (
            <button
              type="button"
              key={v}
              aria-pressed={view === v}
              onClick={() => {
                const params = new URLSearchParams(searchParameters)
                if (v === "Overleggen") params.delete("weergave")
                else params.set("weergave", v)
                pick(undefined)
                params.delete("adhoc")
                setSearchParameters(params)
              }}
            >
              {phone && v === "Overleggen" ? "Komend" : v}
            </button>
          ))}
          {phone && (
            <button
              aria-label="Filters"
              aria-pressed={activeFilters.some((f) => f.id !== "search")}
              onClick={() => setFiltering(true)}
            >
              <Icon name="filter" />
            </button>
          )}
        </div>
      </div>
      {quick && <AdHoc close={closeQuick} />}
      {phone ? (
        <>
          {activeFilters.some((f) => f.id !== "search") && (
            <div className="mc-filters">
              {activeFilters
                .filter((f) => f.id !== "search")
                .map((f) => (
                  <button key={f.id} onClick={f.onRemove}>
                    {f.label} ×
                  </button>
                ))}
            </div>
          )}
          {filtering && (
            <PhoneSheet title="Filters" close={() => setFiltering(false)}>
              <button
                className="phone-option"
                onClick={() => {
                  resetFilters()
                  setSearching(false)
                  setFiltering(false)
                }}
              >
                Alle filters wissen
              </button>
              {fields}
              <SavedViewsControl page="meetings" />
              <button
                className="mc-primary"
                onClick={() => setFiltering(false)}
              >
                Toon resultaten ({count})
              </button>
            </PhoneSheet>
          )}
        </>
      ) : (
        <FilterPanel
          quick={
            <label>
              <span>Zoeken</span>
              <input
                type="search"
                value={filters.search}
                onChange={(event) => setFilter("search", event.target.value)}
                placeholder="Zoek overleg…"
              />
            </label>
          }
          activeFilters={activeFilters}
          onClear={resetFilters}
          actions={
            <>
              <SavedViewsControl page="meetings" />
              <TableDisplayControl
                table="meetings"
                columns={meetingTableColumns}
              />
            </>
          }
        >
          {fields}{" "}
        </FilterPanel>
      )}

      {view === "Reeksen" ? (
        <section className="series-register" aria-label="Overlegreeksen">
          {!sequences.length && (
            <p>
              Geen reeksen gevonden. Kies bij Nieuw → Overleg een herhaling.
            </p>
          )}
          {sequences.map(({ moments, invalid }) => {
            const first = moments[0]!.meeting
            const next = moments.find(
              ({ meeting: m }) =>
                m.date >= today && m.status === "Concept" && !m.endedAt,
            )
            const cadence = moments.find((x) => x.meeting.cadence)?.meeting
              .cadence
            return (
              <details key={first.id}>
                <summary>
                  <strong>{first.title}</strong>
                  <span>
                    {cadence
                      ? {
                          week: "Wekelijks",
                          fortnight: "Tweewekelijks",
                          month: "Maandelijks",
                        }[cadence]
                      : "Vervolg"}{" "}
                    · {moments.length} momenten
                  </span>
                  <span>
                    {next
                      ? "Volgende " + formatLocalDate(next.meeting.date)
                      : "Geen volgend moment"}
                  </span>
                </summary>
                {invalid && <p>Controleer de bronkoppelingen in deze reeks.</p>}
                {moments.map(({ meeting: m, reportCount }) => (
                  <div key={m.id}>
                    <button type="button" onClick={() => openMeeting(m)}>
                      {formatLocalDate(m.date)} · {m.number && m.number + " · "}
                      {m.title}
                    </button>
                    <small>
                      {m.extraSession ? "Extra · " : ""}
                      {m.status}
                    </small>
                    {!!reportCount && (
                      <button
                        type="button"
                        onClick={() =>
                          navigate("/meetings/" + m.id + "?modus=report")
                        }
                      >
                        Verslag
                      </button>
                    )}
                    <button
                      type="button"
                      aria-pressed={picked === m.id}
                      onClick={() => pick(m.id)}
                    >
                      Beheren
                    </button>
                  </div>
                ))}
              </details>
            )
          })}
        </section>
      ) : view === "Verslagen" || archived ? (
        <History key={view} items={history} archive={archived} />
      ) : phone && filtered.length ? (
        <PhoneCalendar
          items={filtered}
          today={today}
          openMeeting={openMeeting}
          pick={pick}
          searching={activeFilters.length > 0}
        />
      ) : filtered.length ? (
        <div className="meeting-table-wrap">
          <table
            className="meeting-table"
            data-density={tablePreference.density}
          >
            <thead>
              <tr>
                <th>
                  <button
                    onClick={() =>
                      setSort(
                        sort === "asc"
                          ? "desc"
                          : sort === "desc"
                            ? "auto"
                            : "asc",
                      )
                    }
                  >
                    Datum {sort === "asc" ? "↑" : sort === "desc" ? "↓" : "↕"}
                  </button>
                </th>
                <th>
                  <button
                    onClick={() => setSort(sort === "title" ? "auto" : "title")}
                  >
                    Overleg {sort === "title" ? "↑" : ""}
                  </button>
                </th>
                {!hiddenColumns.has("scope") ? (
                  <th className="meeting-extra">Scope</th>
                ) : null}
                {!hiddenColumns.has("chair") ? (
                  <th className="meeting-extra">Voorzitter</th>
                ) : null}
                {!hiddenColumns.has("participants") ? (
                  <th className="meeting-extra">Deelnemers</th>
                ) : null}
                {!hiddenColumns.has("agenda") ? <th>Agenda</th> : null}
                {!hiddenColumns.has("status") ? <th>Status</th> : null}
              </tr>
            </thead>
            <tbody>
              {filtered.map((item) => (
                <tr
                  key={item.meeting.id}
                  aria-selected={picked === item.meeting.id}
                  onClick={() => {
                    if (!quick) pick(item.meeting.id)
                  }}
                  onDoubleClick={() => openMeeting(item.meeting)}
                >
                  <td>
                    <button
                      type="button"
                      aria-label={"Eigenschappen van " + item.meeting.title}
                      aria-pressed={picked === item.meeting.id}
                    >
                      <time>{formatLocalDate(item.meeting.date)}</time>
                    </button>
                  </td>
                  <td>
                    <button
                      type="button"

                      onClick={(e) => {
                        e.stopPropagation()
                        openMeeting(item.meeting)
                      }}
                      aria-label={`${item.meeting.title} openen`}
                    >
                      <strong>{item.meeting.title}</strong>
                      <small>
                        {item.meeting.number ? `${item.meeting.number} · ` : ""}
                        {item.meeting.type}
                        {item.meeting.extraSession ? " · Extra" : ""}
                        {item.meeting.cadence ? " · ↻" : ""}
                        {item.meeting.nextAgenda?.length
                          ? " · " + item.meeting.nextAgenda.length + " wachtend"
                          : ""}
                      </small>
                    </button>
                  </td>
                  {!hiddenColumns.has("scope") ? (
                    <td className="meeting-extra">
                      <strong>{item.meeting.scopeType}</strong>
                      <small>{item.scopeLabel}</small>
                    </td>
                  ) : null}
                  {!hiddenColumns.has("chair") ? (
                    <td className="meeting-extra">
                      {item.chair?.displayName ?? "—"}
                    </td>
                  ) : null}
                  {!hiddenColumns.has("participants") ? (
                    <td className="meeting-extra">{item.participantCount}</td>
                  ) : null}
                  {!hiddenColumns.has("agenda") ? (
                    <td>{item.agendaCount}</td>
                  ) : null}
                  {!hiddenColumns.has("status") ? (
                    <td>
                      <Badge
                        tone={
                          item.meeting.status === "Definitief"
                            ? "success"
                            : "info"
                        }
                      >
                        {item.meeting.status}
                      </Badge>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState
          title={
            items.length
              ? "Geen overleg binnen deze selectie"
              : "Nog geen overleg"
          }
          description={
            items.length
              ? "Verruim de filters om andere overlegmomenten te zien."
              : "Kies Nieuw → Overleg voor een eenmalig overleg of een reeks. Via Nieuw → Ad hoc kun je ook een eerder overleg invoeren en een verslag maken."
          }
        />
      )}
      {!quick && (view === "Overleggen" || view === "Reeksen") && selection && (
        <aside
          role="dialog"
          aria-label="Overlegeigenschappen"
          className="record-inspector meeting-preview"
        >
          <header>
            <div>
              <small>Overleg · {selection.meeting.status}</small>
              <h2>{selection.meeting.title}</h2>
            </div>
            <InspectorDismiss onClick={() => pick(undefined)} />
          </header>
          <dl>
            <dt>Datum</dt>
            <dd>{formatLocalDate(selection.meeting.date)}</dd>
            <dt>Type</dt>
            <dd>{selection.meeting.type}</dd>
            <dt>Scope</dt>
            <dd>{selection.scopeLabel}</dd>
            {selection.chair && (
              <>
                <dt>Voorzitter</dt>
                <dd>{selection.chair.displayName}</dd>
              </>
            )}
            <dt>Deelnemers</dt>
            <dd>{selection.participantCount}</dd>
            <dt>Agendapunten</dt>
            <dd>{selection.agendaCount}</dd>
            <dt>Verslagversies</dt>
            <dd>{selection.reportCount}</dd>
          </dl>
          <footer>
            <Button onClick={() => openMeeting(selection.meeting)}>
              {selection.meeting.status === "Definitief"
                ? "Verslag openen"
                : "Agenda openen"}
            </Button>
            {selection.meeting.status === "Concept" && (
              <Button
                variant="secondary"
                onClick={() =>
                  navigate("/meetings/" + selection.meeting.id + "/edit")
                }
              >
                Bewerken
              </Button>
            )}
          </footer>
          <CalendarControls
            key={selection.meeting.id}
            meeting={selection.meeting}
            select={pick}
          />
        </aside>
      )}
    </div>
  )
}

type CalendarItem = ReturnType<typeof buildMeetingListItems>[number]
function PhoneCalendar({
  items,
  today,
  openMeeting,
  pick,
  searching,
}: {
  items: readonly CalendarItem[]
  today: string
  openMeeting: (meeting: CalendarItem["meeting"]) => void
  pick: (id: string) => void
  searching: boolean
}) {
  const months = new Map<string, CalendarItem[]>()
  const past: CalendarItem[] = []
  for (const item of items) {
    const { meeting: m } = item
    if (m.date < today || m.endedAt || m.status !== "Concept") {
      past.push(item)
      continue
    }
    const month = m.date.slice(0, 7)
    const list = months.get(month) ?? []
    list.push(item)
    months.set(month, list)
  }
  const next = months.values().next().value?.[0]
  const row = ({ meeting: m, agendaCount, participantCount }: CalendarItem) => (
    <div className="mc-row" key={m.id} data-next={next?.meeting.id === m.id}>
      <button aria-label={m.title + " openen"} onClick={() => openMeeting(m)}>
        <time dateTime={m.date}>
          {formatLocalDate(m.date).replace(/ [0-9]{4}$/, "")}
        </time>
        <span>
          <strong>{m.title}</strong>
          <small>
            {agendaCount
              ? agendaCount + (agendaCount === 1 ? " punt" : " punten")
              : "Geen punten"}{" "}
            · {participantCount}{" "}
            {participantCount === 1 ? "deelnemer" : "deelnemers"}
            {m.extraSession ? " · Extra" : ""}
          </small>
          {(next?.meeting.id === m.id ||
            m.status !== "Concept" ||
            m.date < today) && (
            <small>
              {m.date < today ? m.date.slice(0, 4) + " · " : ""}
              {m.status}
            </small>
          )}
        </span>
      </button>
      <button
        aria-label={"Beheer " + m.title + " " + formatLocalDate(m.date)}
        onClick={() => pick(m.id)}
      >
        •••
      </button>
    </div>
  )
  return (
    <section className="mc-months" aria-label="Overleg per maand">
      {Array.from(months, ([key, list], index) => (
        <details key={key} open={searching || index === 0}>
          <summary>
            {new Date(key + "-01T12:00:00").toLocaleDateString("nl-BE", {
              month: "long",
              year: "numeric",
            })}
            <b>{list.length}</b>
          </summary>
          {list.map(row)}
        </details>
      ))}
      {!months.size && <p>Geen gepland overleg in deze selectie.</p>}
      {!!past.length && (
        <details open={searching || !months.size}>
          <summary>
            Eerder en afgewerkt<b>{past.length}</b>
          </summary>
          {past.map(row)}
        </details>
      )}
    </section>
  )
}
