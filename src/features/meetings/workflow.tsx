import { PointEditor } from "./point-controls"
import { PhoneSheet } from "../../design-system/components/phone-sheet"
import { usePhone } from "../../design-system/components/use-phone"
import {
  previousMinutes,
  minutesActions,
} from "../../application/queries/meeting-query"
import { reviewDecisions, type Meeting, type MinutesReview } from "../../domain"
import { series } from "../../application/services/meeting-calendar"
import { AddPoint, ConnectPoint } from "./point-controls"
import { Link } from "react-router-dom"
import { FollowUpFields } from "../actions/follow-up-fields"
import { useState, type FormEvent } from "react"
import { useAppStore } from "../../app/state/app-store"
import type { MeetingDetailModel } from "../../application/queries"
import { formatLocalDate, searchFor } from "../../utils"
import {
  isActionOpen,
  buildActionListItems,
  groupActionListItemsByOwner,
} from "../../application/queries/action-query"
import {
  buildMeetingJournal,
  isNewMeetingEntry,
} from "../../application/queries/meeting-journal-query"
import {
  earlierMeetings,
  followingDate,
  followingNumber,
  nextDay,
} from "../../application/queries/meeting-series"
import { MeetingManagementService } from "../../application/services/meeting-management-service"
import {
  followSeriesAction,
  archiveAgenda,
  closeMeeting,
  editMinutes,
  insertSubject,
  pendingPoints,
  progressNote,
  requestOutcome,
  reviseMeeting,
  sourceText,
  reviewMinutes,
  sourceFingerprint,
} from "../../application/services/meeting-workflow"
import { buildMeetingDocument } from "../../infrastructure/files/meeting-document-service"
import type { Action, UUID, LocalDate, ReportItem } from "../../domain"
import {
  UnsavedFormDialog,
  useUnsavedFormGuard,
} from "../../design-system/patterns/use-unsaved-form-guard"

const service = new MeetingManagementService()
function useWorkflow() {
  const state = useAppStore((s) => s.session!.state)
  const [error, setError] = useState("")
  function run(fn: (s: typeof state) => typeof state) {
    try {
      const store = useAppStore.getState()
      store.replaceDomainState(fn(store.session!.state))
      setError("")
      return true
    } catch (e) {
      setError(e instanceof Error ? e.message : "Opslaan mislukt.")
      return false
    }
  }
  return { state, run, warning: error && <p role="alert">{error}</p> }
}
function fields(e: FormEvent<HTMLFormElement>) {
  e.preventDefault()
  const data = new FormData(e.currentTarget)
  return (name: string) => String(data.get(name) ?? "")
}
function Owners({ owner }: { owner?: UUID }) {
  const actors = useAppStore((s) => s.session!.state.records.actors)
  return (
    <select name="owner" aria-label="Actiehouder" defaultValue={owner ?? ""}>
      <option value="">Verantwoordelijke</option>
      {actors
        .filter((x) => x.audit.active || x.id === owner)
        .map((x) => (
          <option key={x.id} value={x.id}>
            {x.displayName}
          </option>
        ))}
    </select>
  )
}
const toggle = (ids: readonly UUID[] | undefined, id: UUID, on: boolean) => [
  ...(ids ?? []).filter((x) => x !== id),
  ...(on ? [id] : []),
]
export function QuickSubject({
  model,
  prepare = false,
  onAdvanced,
  onInserted,
}: {
  model: MeetingDetailModel
  prepare?: boolean
  onAdvanced?: () => void
  onInserted?: (id: UUID) => void
}) {
  const { state, run, warning } = useWorkflow()
  const { meeting: m, agenda } = model
  const phone = usePhone()
  const [freeAction, setFreeAction] = useState(false)
  const [tab, choose] = useState("Bestaand")
  const [project, setProject] = useState("")
  const [query, search] = useState("")
  const [open, show] = useState(false)
  const [title, setTitle] = useState("")
  const [after, position] = useState("")
  const [staged, stage] = useState<string[]>([])
  const [closed, showClosed] = useState(false)
  const [pastOnly, setPastOnly] = useState(false)
  const [skipped, skip] = useState<UUID[]>([])
  const [limit, setLimit] = useState(8)
  const [added, setAdded] = useState("")
  const portfolio = m.scopeType === "Portfolio"
  const matches = searchFor(query)
  const subjects = model.agendaGroups.flatMap((group) => group.items)
  const existing = new Set(agenda.map((a) => a.objectType + ":" + a.objectId))
  const past = open ? earlierMeetings(state, m) : []
  const last = new Map<string, string>()
  for (const session of past)
    for (const item of state.indices.agendaItemsByMeeting.get(session.id) ??
      []) {
      const key = item.objectType + ":" + item.objectId
      if (item.audit.active && !last.has(key)) last.set(key, session.date)
    }
  const base = past.find((row) => !row.extraSession) ?? past[0]
  const results: {
    closed: boolean
    created: string
    groupId: string
    parent: string
    group: string
    rank: number
    source: string
    label: string
    context: string
    title: string
    create?: string
  }[] = []
  if (open) {
    for (const p of state.records.projects) {
      if (
        !p.audit.active ||
        !service.isAgendaObjectRelevant(state, m.id, "Project", p.id)
      )
        continue
      const project = p.code + " · " + p.title
      const group = [
        state.indices.chapterById.get(p.chapterId)?.title,
        p.clusterId && state.indices.clusterById.get(p.clusterId)?.title,
      ]
        .filter(Boolean)
        .join(" › ")

      results.push({
        closed: ["Geannuleerd", "Afgesloten"].includes(p.status),
        created: p.audit.createdAt,
        groupId: p.clusterId ?? p.chapterId,
        parent: p.id,
        group,
        rank: 0,
        source: "Project:" + p.id,
        label: project,
        context: "Project",
        title: p.title,
        create: "new:" + p.id,
      })
    }
    for (const t of state.records.topics) {
      if (!t.audit.active) continue
      const p = t.projectId
        ? state.indices.projectById.get(t.projectId)
        : undefined
      const cluster = p?.clusterId ?? t.clusterId
      const group = [
        p && state.indices.chapterById.get(p.chapterId)?.title,
        cluster && state.indices.clusterById.get(cluster)?.title,
      ]
        .filter(Boolean)
        .join(" › ")
      const project = p ? p.code + " · " + p.title : group || "Clustertopic"
      if (
        (p && !p.audit.active) ||
        !service.isAgendaObjectRelevant(state, m.id, "Topic", t.id)
      )
        continue
      results.push({
        closed:
          t.status !== "Open" ||
          !!(p && ["Geannuleerd", "Afgesloten"].includes(p.status)),
        created: t.audit.createdAt,
        groupId: cluster ?? p?.chapterId ?? "other",
        parent: p?.id ?? "c:" + cluster,
        group,
        rank: matches(t.title, t.code) ? 0 : 1,
        source: "Topic:" + t.id,
        label: t.code + " · " + t.title,
        context: project,
        title: t.title,
      })
    }
  }
  const visible = results
    .filter(
      (row) =>
        (closed || !row.closed) &&
        (!pastOnly || (last.has(row.source) && !existing.has(row.source))) &&
        matches(row.label, row.context, row.group),
    )
    .sort((a, b) => a.rank - b.rank)
  const tree = new Map<string, typeof results>()
  for (const row of visible) {
    const branch = tree.get(row.parent)
    if (branch) branch.push(row)
    else tree.set(row.parent, [row])
  }
  const groups = new Map<string, (typeof results)[]>()
  for (const branch of tree.values()) {
    const key = branch[0]!.groupId
    const list = groups.get(key)
    if (list) list.push(branch)
    else groups.set(key, [branch])
  }
  const sources = new Set(results.filter((r) => !r.closed).map((r) => r.source))
  const previous =
    base && !query.trim() && !pastOnly
      ? (state.indices.agendaItemsByMeeting.get(base.id) ?? [])
          .filter((a) => {
            const key = a.objectType + ":" + a.objectId
            return (
              a.audit.active &&
              a.discussionStatus !== "Geannuleerd" &&
              sources.has(key) &&
              !existing.has(key)
            )
          })
          .sort((a, b) => a.order - b.order)
      : []
  const checked = previous.filter((a) => !skipped.includes(a.id))
  function add(source: string, fallback: string) {
    const text = title.trim() || fallback
    if (!text) return
    let inserted: UUID | undefined
    if (
      run((s) => {
        const result = insertSubject(
          s,
          m.id,
          text,
          source,
          after === "first" ? "first" : (after as UUID),
        )
        inserted = result.id
        return result.state
      })
    ) {
      setTitle("")
      setAdded(text)
      position("")
      if (phone && inserted && (onInserted || tab !== "Bestaand")) {
        show(false)
        choose("Bestaand")
        search("")
        stage([])
        onInserted?.(inserted)
      }
    }
  }
  const pending = results.filter(
    (row) => staged.includes(row.source) && !existing.has(row.source),
  )
  function addMany() {
    if (
      run((s) =>
        service.addTopics(
          s,
          m.id,
          pending.map((row) => row.source.slice(6) as UUID),
        ),
      )
    ) {
      setAdded(pending.length + " topics")
      stage([])
      if (phone) {
        show(false)
        search("")
        position("")
        setTitle("")
      }
    }
  }
  function dismiss() {
    if (
      (pending.length || title.trim()) &&
      !window.confirm("De huidige selectie of invoer verwerpen?")
    )
      return
    show(false)
    search("")
    stage([])
    setTitle("")
    setAdded("")
    position("")
    setPastOnly(false)
    setLimit(8)
    choose("Bestaand")
  }
  function check(rows: typeof results, label: string) {
    const choices = rows.filter((r) => !r.create && !existing.has(r.source))
    if (!choices.length) return null
    const count = choices.filter((r) => staged.includes(r.source)).length
    return (
      <input
        type="checkbox"
        aria-label={label}
        checked={count === choices.length}
        ref={(el) => {
          if (el) el.indeterminate = count > 0 && count < choices.length
        }}
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => {
          const ids = new Set(choices.map((r) => r.source))
          stage(
            e.target.checked
              ? [...new Set([...staged, ...ids])]
              : staged.filter((id) => !ids.has(id)),
          )
        }}
      />
    )
  }
  function renderRow(r: (typeof results)[number]) {
    const present = existing.has(r.source)
    return (
      <div key={r.source} className="source-row">
        {!r.create && check([r], "Selecteer " + r.label)}
        <button
          type="button"
          disabled={present}
          onClick={() => add(r.source, r.title)}
        >
          <span>
            {present ? "✓ Op agenda" : "＋"} {r.label}
            {last.has(r.source) ? (
              <small
                title={
                  "Laatst geagendeerd op " + formatLocalDate(last.get(r.source))
                }
              >
                {" "}
                ↻ {formatLocalDate(last.get(r.source))}
              </small>
            ) : base && r.created.slice(0, 10) > base.date ? (
              <small className="new-source"> ● Nieuw</small>
            ) : null}
            {r.closed && " · Afgesloten"}
          </span>
          <small>
            {r.create
              ? "Volledig project inclusief toekomstige topics"
              : query.trim()
                ? r.context
                : ""}
          </small>
        </button>
        {!phone && r.create && (
          <button
            type="button"
            disabled={!title.trim()}
            title={
              title.trim()
                ? "Nieuw topic in " + r.label
                : "Vul eerst een nieuw onderwerp in"
            }
            onClick={() => add(r.create!, "")}
          >
            ＋ Nieuw topic
          </button>
        )}
      </div>
    )
  }
  const versions = m.agendaVersions ?? []
  const total = agenda.reduce((sum, a) => sum + (a.minutes ?? 0), 0)
  const previousPoints = !!previous.length && (
    <fieldset className="previous-selection">
      <legend>Vorige agenda · {formatLocalDate(base?.date)}</legend>
      {previous.map((a) => (
        <label key={a.id}>
          <input
            type="checkbox"
            checked={!skipped.includes(a.id)}
            onChange={(e) => skip(toggle(skipped, a.id, !e.target.checked))}
          />
          {a.title}
        </label>
      ))}
      <button
        type="button"
        disabled={!checked.length}
        onClick={() => {
          if (
            run((s) =>
              checked.reduce(
                (current, a) =>
                  service.saveAgendaItem(current, m.id, {
                    objectType: a.objectType === "Topic" ? "Topic" : "Project",
                    objectId: a.objectId!,
                    title: a.title,
                    discussionStatus: "Te bespreken",
                    ...(a.purpose ? { purpose: a.purpose } : {}),
                    ...(a.section ? { section: a.section } : {}),
                  }).state,
                s,
              ),
            )
          )
            setAdded(checked.length + " uit de vorige agenda")
        }}
      >
        Selectie overnemen ({checked.length})
      </button>
    </fieldset>
  )
  const contents = (
    <>
      {" "}
      {open && !phone && (
        <div className="source-actions">
          <AddPoint meetingId={m.id} />
          {onAdvanced && (
            <button type="button" onClick={onAdvanced}>
              Punt met extra velden
            </button>
          )}
        </div>
      )}
      {phone && previousPoints ? (
        <details className="mc-previous">
          <summary>Vorige agenda · {previous.length} beschikbaar</summary>
          {previousPoints}
        </details>
      ) : (
        previousPoints
      )}
      {open && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (!phone && !prepare && portfolio && title.trim()) add("new:", "")
          }}
        >
          <div className="subject-line">
            <input
              autoFocus={!phone}
              type="search"
              aria-label="Zoek project of topic"
              placeholder="Zoek op project, topic of code…"
              value={query}
              onChange={(e) => {
                search(e.target.value)
                setLimit(8)
                setAdded("")
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault()
                  const available = visible.filter(
                    (r) => !existing.has(r.source),
                  )
                  if (available.length === 1)
                    add(available[0]!.source, available[0]!.title)
                }
              }}
            />
            {subjects.length > 0 && (
              <select
                aria-label="Invoegpositie"
                value={after}
                onChange={(e) => position(e.target.value)}
              >
                <option value="">Onderaan</option>
                <option value="first">Bovenaan</option>
                {subjects.slice(0, -1).map((a) => (
                  <option key={a.id} value={a.id}>
                    Na {a.order}. {a.title}
                  </option>
                ))}
              </select>
            )}
          </div>
          <div className="subject-line">
            <input
              aria-label="Onderwerp"
              placeholder={
                phone
                  ? "Andere titel (optioneel)"
                  : prepare
                    ? "Andere titel of nieuw projecttopic (optioneel)"
                    : "Eigen titel of nieuw onderwerp"
              }
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
            {!phone && !prepare && portfolio && (
              <button
                type="submit"
                disabled={!title.trim()}
                title="Nieuw topic zonder project"
              >
                Invoegen
              </button>
            )}
          </div>
          <small>
            {!phone && !prepare && portfolio
              ? "Invoegen maakt een topic in P-000. "
              : ""}
            Vink topics aan voor een selectie of klik om één punt toe te voegen
            {title.trim() ? " met je eigen titel" : ""}.
          </small>
          <div className="source-actions">
            {!query.trim() &&
              check(visible, "Alle zichtbare topics selecteren")}
            {!query.trim() && <span>Alle topics</span>}
            {past.length > 0 && (
              <button
                type="button"
                aria-pressed={pastOnly}
                onClick={() => setPastOnly(!pastOnly)}
              >
                Niet geagendeerd
              </button>
            )}
            <button
              type="button"
              aria-pressed={closed}
              onClick={() => showClosed(!closed)}
            >
              {closed ? "Verberg afgesloten" : "Toon afgesloten"}
            </button>
            {!!pending.length && (
              <>
                {!phone && (
                  <button type="button" onClick={addMany}>
                    Onderaan toevoegen ({pending.length})
                  </button>
                )}
                <button type="button" onClick={() => stage([])}>
                  Wis selectie
                </button>
              </>
            )}
          </div>
          <div className="subject-list">
            {query.trim()
              ? visible.slice(0, limit).map(renderRow)
              : Array.from(groups, ([groupId, branches]) => (
                  <details open className="source-group" key={groupId}>
                    <summary>
                      {check(
                        branches.flat(),
                        "Alle topics in " + branches[0]![0]!.group,
                      )}
                      {branches[0]![0]!.group || "Overige"}
                    </summary>
                    {branches.map((branch) => {
                      const key = branch[0]!.parent
                      const first = branch[0]!
                      return (
                        <details key={key} className="source-branch">
                          <summary>
                            {check(
                              branch,
                              "Alle topics van " +
                                (first.create ? first.label : first.context),
                            )}
                            <strong>
                              {first.create ? first.label : first.context}
                            </strong>{" "}
                            ·{" "}
                            {
                              branch.filter((r) => existing.has(r.source))
                                .length
                            }
                            /{branch.length}
                          </summary>
                          {branch.map(renderRow)}
                        </details>
                      )
                    })}
                  </details>
                ))}
            {!visible.length && (
              <p role="status">
                Geen project of topic gevonden. Probeer een andere naam of code.
              </p>
            )}
            {query.trim() && visible.length > limit && (
              <button type="button" onClick={() => setLimit(limit + 20)}>
                Meer tonen ({visible.length - limit})
              </button>
            )}
          </div>
          {added && <small role="status">Toegevoegd · {added}</small>}
        </form>
      )}
    </>
  )
  const available = results.filter((r) => r.create && !r.closed)
  const chosen =
    available.find((r) => r.parent === project) ??
    available.find((r) => r.parent === m.scopeId) ??
    available[0]
  return (
    <div className="workflow">
      {phone ? (
        <>
          {freeAction && (
            <PointEditor
              initialAction
              meetingId={m.id}
              close={() => setFreeAction(false)}
            />
          )}
          <button
            type="button"
            className={prepare ? "mc-primary mc-bottom" : "phone-option"}
            onClick={() => show(true)}
          >
            {prepare ? "＋ Agendapunt" : "＋ Snel invoegen"}
          </button>
          {open && (
            <PhoneSheet title="Agendapunt toevoegen" close={dismiss}>
              <div
                className="mc-picker subject-picker"
                data-draft={!!title.trim() || pending.length > 0}
              >
                <div className="mc-tabs">
                  {["Bestaand", "Nieuw topic", "Vrij punt"].map((mode) => (
                    <button
                      type="button"
                      key={mode}
                      aria-pressed={tab === mode}
                      onClick={() => {
                        if (
                          pending.length &&
                          tab !== mode &&
                          !window.confirm("Huidige selectie wissen?")
                        )
                          return
                        if (tab !== mode) stage([])
                        choose(mode)
                      }}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
                {tab === "Bestaand" ? (
                  <>
                    {contents}
                    {!!pending.length && (
                      <button
                        type="button"
                        className="mc-primary mc-multi"
                        onClick={addMany}
                      >
                        Voeg {pending.length}{" "}
                        {pending.length === 1 ? "punt" : "punten"} onderaan toe
                      </button>
                    )}
                  </>
                ) : (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault()
                      if (tab === "Vrij punt") add("new:", "")
                      else if (chosen) add(chosen.create!, "")
                    }}
                  >
                    {tab === "Nieuw topic" && (
                      <label>
                        Project
                        <select
                          value={chosen?.parent ?? ""}
                          onChange={(e) => setProject(e.target.value)}
                        >
                          {available.map((r) => (
                            <option key={r.parent} value={r.parent}>
                              {r.label}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                    {tab === "Vrij punt" && (
                      <p>
                        Een vrij punt komt in P-000. U kunt het later aan een
                        project koppelen.
                      </p>
                    )}
                    <label>
                      Onderwerp
                      <input
                        aria-label="Onderwerp"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="Waarover gaat het?"
                      />
                    </label>
                    <button
                      className="mc-primary"
                      type="submit"
                      disabled={
                        !title.trim() || (!chosen && tab === "Nieuw topic")
                      }
                    >
                      Invoegen
                    </button>
                  </form>
                )}
                {tab === "Vrij punt" && prepare && (
                  <button
                    type="button"
                    className="phone-option"
                    onClick={() => {
                      if (
                        title.trim() &&
                        !window.confirm(
                          "Invoer verwerpen en een losse actie maken?",
                        )
                      )
                        return
                      setTitle("")
                      show(false)
                      setFreeAction(true)
                    }}
                  >
                    Losse actie met verantwoordelijke
                  </button>
                )}
                {onAdvanced && (
                  <button
                    className="phone-option"
                    type="button"
                    onClick={() => {
                      if (title.trim() || pending.length) {
                        if (
                          !confirm(
                            "Invoer verwerpen en het uitgebreide formulier openen?",
                          )
                        )
                          return
                        setTitle("")
                        stage([])
                      }
                      show(false)
                      onAdvanced()
                    }}
                  >
                    Punt met extra velden
                  </button>
                )}
                {warning}
              </div>
            </PhoneSheet>
          )}
        </>
      ) : (
        <details
          className="subject-picker"
          data-draft={!!title.trim() || pending.length > 0}
          onToggle={(e) => {
            show(e.currentTarget.open)
            if (!e.currentTarget.open) {
              stage([])
              setPastOnly(false)
              search("")
              setAdded("")
              setLimit(8)
            }
          }}
        >
          <summary>
            {prepare ? "＋ Projectboom en agendapunten" : "＋ Snel invoegen"}
          </summary>
          {contents}
        </details>
      )}
      {prepare && (
        <>
          {total > 0 && <small>{total} min gepland</small>}
          <button
            type="button"
            disabled={!agenda.length && !model.followUpGroups.length}
            onClick={() =>
              run((s) =>
                archiveAgenda(
                  s,
                  m.id,
                  buildMeetingDocument(model, "agenda").plainText,
                ),
              )
            }
          >
            Agenda vastleggen
          </button>
          {versions.length > 0 && (
            <details>
              <summary>Agendaversies ({versions.length})</summary>
              {versions.map((v, i) => (
                <details key={v.id}>
                  <summary>
                    v{i + 1} · {new Date(v.createdAt).toLocaleString("nl-BE")}
                  </summary>
                  <pre>{v.text}</pre>
                </details>
              ))}
            </details>
          )}
        </>
      )}
      {!open || !phone ? warning : null}
    </div>
  )
}

export function ActionSelection({
  model,
  onSaved,
  frozen,
  onEdit,
}: {
  onSaved: (text: string) => void
  onEdit: (item: MeetingDetailModel["agenda"][number]) => void
  model: MeetingDetailModel
  frozen: boolean
}) {
  const { state, run, warning } = useWorkflow()
  const [open, show] = useState(false)
  const [q, filter] = useState("")
  const { meeting: m, followUpGroups } = model
  const id = m.id
  const selected = new Set(
    followUpGroups.flatMap((g) => g.actions.map((x) => x.action.id)),
  )
  const matchAction = searchFor(q)
  const groups = open
    ? groupActionListItemsByOwner(
        buildActionListItems(
          state,
          state.records.actions.filter(
            (a) =>
              isActionOpen(a) &&
              (selected.has(a.id) ||
                service.isAgendaObjectRelevant(state, id, "Action", a.id)),
          ),
        ),
      )
        .map((g) => ({
          ...g,
          actions: g.actions.filter(({ action: a, contextLabel }) =>
            matchAction(a.code, a.title, g.owner?.displayName, contextLabel),
          ),
        }))
        .filter((g) => g.actions.length)
    : followUpGroups
  if (frozen && !selected.size) return null
  return (
    <section
      className="meeting-open-actions agenda-follow-up"
      aria-label="Acties opvolgen"
    >
      <header>
        <h2>Acties opvolgen ({selected.size})</h2>
        {!frozen && (
          <button
            type="button"
            aria-expanded={open}
            onClick={() => {
              show(!open)
              filter("")
            }}
          >
            {open ? "Klaar" : "Selectie aanpassen"}
          </button>
        )}
      </header>
      {open && (
        <>
          <small>Keuze geldt ook voor volgende overleggen in deze reeks.</small>
          <input
            type="search"
            aria-label="Zoek actie"
            placeholder="Zoek actie, project of verantwoordelijke"
            value={q}
            onChange={(e) => filter(e.target.value)}
          />
        </>
      )}
      {!frozen && !open && selected.size > 0 && (
        <Link
          className="open-meeting-list"
          to={"/actions?overleg=" + id + "&groep=eigenaar"}
        >
          Acties per eigenaar bewerken →
        </Link>
      )}
      {groups.map((g) => (
        <section key={g.ownerActorId}>
          <h3>{g.owner?.displayName ?? "Onbekende actor"}</h3>
          <ul>
            {g.actions.map(({ action: a, contextLabel }) => (
              <li key={a.id}>
                <label>
                  {open && (
                    <input
                      type="checkbox"
                      checked={selected.has(a.id)}
                      onChange={(e) =>
                        run((s) =>
                          followSeriesAction(s, id, a.id, e.target.checked),
                        )
                      }
                    />
                  )}
                  <span>
                    {a.code} · {a.title}
                    <small>{model.actionAgenda.get(a.id)?.reason}</small>
                    <small>
                      {contextLabel} · {a.status}
                      {a.deadline &&
                        " · Deadline " + formatLocalDate(a.deadline)}
                      {a.followUpDate && (
                        <span className="follow-caption">
                          {" "}
                          · Opvolgen {formatLocalDate(a.followUpDate)}
                        </span>
                      )}
                    </small>
                  </span>
                </label>
                {!open && !frozen && (
                  <FollowUpFields action={a} onSaved={onSaved} />
                )}
                {!open && !frozen && model.actionAgenda.has(a.id) && (
                  <ConnectPoint item={model.actionAgenda.get(a.id)!} />
                )}
                {!open && !frozen && model.actionAgenda.has(a.id) && (
                  <button
                    type="button"
                    onClick={() => onEdit(model.actionAgenda.get(a.id)!)}
                  >
                    Agendering bewerken
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
      {!groups.length && (
        <small>
          {open
            ? "Geen acties gevonden."
            : "Geen openstaande acties geselecteerd."}
        </small>
      )}
      {warning}
    </section>
  )
}

export function Outcome({
  agendaId,
  requestId,
}: {
  agendaId: UUID
  requestId: UUID
}) {
  const { run, warning } = useWorkflow()
  const [started, start] = useState(false)
  return (
    <details
      className="workflow"
      onToggle={(e) => {
        if (e.currentTarget.open) start(true)
      }}
    >
      <summary>Vraag afhandelen</summary>
      {started && (
        <form
          onChange={(e) => (e.currentTarget.dataset.draft = "true")}
          onSubmit={(e) => {
            const get = fields(e)
            run((s) =>
              requestOutcome(
                s,
                agendaId,
                requestId,
                get("kind") as "answer" | "decision",
                get("text"),
                get("action"),
                get("owner"),
                get("date"),
              ),
            )
          }}
        >
          <select aria-label="Uitkomst" name="kind">
            <option value="answer">Antwoord</option>
            <option value="decision">Beslissing</option>
          </select>
          <textarea required name="text" placeholder="Wat is afgesproken?" />
          <input name="action" placeholder="Eventuele vervolgactie" />
          <Owners />
          <input type="date" name="date" aria-label="Deadline vervolgactie" />
          <button>Vraag afronden</button>
          {warning}
        </form>
      )}
    </details>
  )
}

export function ActionFollow({ id, action }: { id: UUID; action: Action }) {
  const { state, run, warning } = useWorkflow()
  return (
    <details className="workflow">
      <summary>Voortgang</summary>
      {state.indices.updatesByObject
        .get("Action:" + action.id)
        ?.filter((x) => x.audit.active)
        .map((x) => (
          <p key={x.id}>
            {x.date} · {x.text}
          </p>
        ))}
      <form
        onChange={(e) => (e.currentTarget.dataset.draft = "true")}
        onSubmit={(e) => {
          const get = fields(e)
          if (run((s) => progressNote(s, id, action.id, get("text")))) {
            e.currentTarget.reset()
            e.currentTarget.dataset.draft = "false"
          }
        }}
      >
        <textarea name="text" required placeholder="Voortgang noteren" />
        <button>Voortgang opslaan</button>
        {warning}
      </form>
    </details>
  )
}

export function EditSource({ id, item }: { id: UUID; item: ReportItem }) {
  const { state, run, warning } = useWorkflow()
  const [editing, edit] = useState(false)
  const text = sourceText(state, item.entryId!)
  const action = state.indices.actionById.get(item.entryId!)
  if (!text) return null
  return editing ? (
    <form
      data-source-editor="true"
      className="workflow"
      onSubmit={(e) => {
        const get = fields(e)
        if (
          run((s) =>
            editMinutes(
              s,
              id,
              item,
              get("text"),
              get("owner") as UUID,
              get("date") as LocalDate,
            ),
          )
        )
          edit(false)
      }}
    >
      <EditGuard />
      <small>Wijzigt ook het projectjournaal.</small>
      <textarea
        name="text"
        aria-label="Brontekst"
        required
        defaultValue={text}
        rows={Math.min(18, Math.max(4, Math.ceil(text.length / 70)))}
      />
      {action && (
        <>
          <Owners owner={action.ownerActorId} />
          <input
            aria-label="Actiedeadline"
            name="date"
            type="date"
            defaultValue={action.deadline}
          />
        </>
      )}
      <button>Bron opslaan</button>
      <button type="button" onClick={() => edit(false)}>
        Annuleren
      </button>
      {warning}
    </form>
  ) : (
    <button className="source-edit" type="button" onClick={() => edit(true)}>
      Bron bewerken
    </button>
  )
}
function EditGuard() {
  const { blocker } = useUnsavedFormGuard(true)
  return <UnsavedFormDialog blocker={blocker} />
}

export function Review({ model }: { model: MeetingDetailModel }) {
  const { state, run, warning } = useWorkflow()
  const { meeting: m } = model
  const [picking, pick] = useState(false)
  const chain = series(state, m.id).list
  const regular = chain
    .slice(chain.findIndex((row) => row.id === m.id) + 1)
    .find((row) => !row.extraSession)
  const [date, setDate] = useState(() => followingDate(m))
  const number = date ? followingNumber(m.number, m.date, date) : ""
  const journal = buildMeetingJournal(state, m.id)
  const entries = new Map<UUID, string>()
  for (const b of journal.blocks)
    for (const e of [
      ...b.projectEntries,
      ...b.topics.flatMap((t) => t.entries),
    ])
      entries.set(
        e.id,
        (isNewMeetingEntry(e, m.id) ? "Nieuw" : "Historiek") +
          " · " +
          e.content,
      )
  for (const group of minutesActions(state, m))
    for (const { action } of group.actions)
      entries.set(action.id, action.code + " · " + action.title)
  for (const u of state.indices.updatesByMeeting.get(m.id) ?? [])
    if (u.audit.active && !entries.has(u.id)) entries.set(u.id, u.text)
  const selected = new Set(model.selectedReportItems.map((i) => i.entryId))
  const next = state.records.meetings.find(
    (x) => x.audit.active && x.sourceMeetingId === m.id,
  )
  return (
    <div className="workflow">
      <details onToggle={(e) => pick(e.currentTarget.open)}>
        <summary>
          In verslag (
          {[...entries.keys()].filter((k) => selected.has(k)).length})
        </summary>
        <div className="workflow-list">
          {picking &&
            [...entries].map(([key, text]) => (
              <label key={key}>
                <input
                  type="checkbox"
                  checked={selected.has(key)}
                  onChange={(e) =>
                    run((s) =>
                      reviseMeeting(
                        s,
                        m.id,
                        {
                          omittedEntries: toggle(
                            m.omittedEntries,
                            key,
                            !e.target.checked,
                          ),
                          includedEntries: toggle(
                            m.includedEntries,
                            key,
                            e.target.checked,
                          ),
                        },
                        true,
                      ),
                    )
                  }
                />
                {text.slice(0, 160)}
              </label>
            ))}
        </div>
      </details>
      <select
        aria-label="Verslagweergave"
        value={m.reportStyle ?? "text"}
        onChange={(e) =>
          run((s) =>
            reviseMeeting(
              s,
              m.id,
              { reportStyle: e.target.value as "text" | "table" },
              true,
            ),
          )
        }
      >
        <option value="text">Tekst</option>
        <option value="table">Tabel</option>
      </select>
      {!!m.edits?.length && (
        <details>
          <summary>Wijzigingen ({m.edits.length})</summary>
          {m.edits.map((x) => (
            <p key={x.id}>
              {state.indices.actorById.get(x.actorId)?.displayName} ·{" "}
              {new Date(x.at).toLocaleString("nl-BE")} · <del>{x.before}</del> →{" "}
              {x.after}
            </p>
          ))}
        </details>
      )}
      {m.endedAt ? (
        <small>Afgerond · concept bewerkbaar</small>
      ) : (
        <details>
          <summary>Overleg afronden</summary>
          <p>
            {pendingPoints(state, m.id).length} punten met open vragen ·{" "}
            {
              journal.blocks.filter(
                ({ item, automatic }) =>
                  !automatic && item.discussionStatus === "Te bespreken",
              ).length
            }{" "}
            nog te bespreken
          </p>
          <form
            onSubmit={(e) => {
              const get = fields(e)
              run((s) => closeMeeting(s, m.id, get("date"), !!get("carry")))
            }}
          >
            {!next && (
              <>
                <label>
                  Vervolg plannen (optioneel)
                  <input
                    type="date"
                    name="date"
                    min={nextDay(m.date)}
                    value={date}
                    onChange={(event) => setDate(event.target.value)}
                  />
                </label>
                {date && (
                  <>
                    <label>
                      <input name="carry" type="checkbox" defaultChecked /> Open
                      topics en projecten meenemen
                    </label>
                    <small>
                      {number && "Nummer " + number + " · "}Vaste en
                      doorgeschoven punten gaan automatisch mee.
                    </small>
                  </>
                )}
                {!date && (
                  <small>
                    Zonder datum rond je dit overleg af. Je kunt later een
                    vervolg plannen.
                  </small>
                )}
              </>
            )}
            {regular && regular.status === "Concept" && !regular.endedAt && (
              <label>
                <input name="carry" type="checkbox" defaultChecked /> Open
                topics en projecten meenemen naar{" "}
                {formatLocalDate(regular.date)}
              </label>
            )}
            <button>Vergadering afronden</button>
          </form>
        </details>
      )}
      {next && <a href={"#/meetings/" + next.id}>Vervolg · {next.date}</a>}
      {warning}
    </div>
  )
}

export function PreviousReports({ meeting }: { meeting: Meeting }) {
  const state = useAppStore((s) => s.session!.state)
  const previous = previousMinutes(state, meeting)
  if (!previous.length) return null
  return (
    <details className="minutes-review">
      <summary>
        Vorige verslagen ({previous.length}) ·{" "}
        {
          previous.filter((x) =>
            meeting.reviews?.some(
              (r) =>
                r.reportId === x.report.id &&
                r.decision.startsWith("Goedgekeurd"),
            ),
          ).length
        }{" "}
        goedgekeurd
      </summary>
      {previous.map((entry) => (
        <PreviousReport key={entry.report.id} meeting={meeting} entry={entry} />
      ))}
    </details>
  )
}
function PreviousReport({
  meeting,
  entry,
}: {
  meeting: Meeting
  entry: ReturnType<typeof previousMinutes>[number]
}) {
  const { state, run, warning } = useWorkflow()
  const [editor, set] = useState<{ item?: ReportItem; expected?: string }>()
  const { items, report } = entry
  const review = meeting.reviews?.find((x) => x.reportId === report.id)
  const decision = review?.decision ?? "Nog niet behandeld"
  const title = [
    entry.meeting.number,
    entry.meeting.title,
    formatLocalDate(entry.meeting.date),
    "versie " + report.version,
  ]
    .filter(Boolean)
    .join(" · ")
  function form(item?: ReportItem) {
    if (!editor || editor.item?.id !== item?.id) return null
    const expected = editor.expected
    const key = item?.entryId
    const action =
      expected && key ? state.indices.actionById.get(key) : undefined
    return (
      <form
        className="workflow"
        data-source-editor="true"
        onSubmit={(e) => {
          const get = fields(e)
          const text = get("text")
          if (
            run((s) =>
              expected && item
                ? reviewMinutes(s, meeting.id, report.id, decision, undefined, {
                    expected,
                    itemId: item.id,
                    text,
                    ...(get("owner") ? { owner: get("owner") as UUID } : {}),
                    ...(get("date")
                      ? { deadline: get("date") as LocalDate }
                      : {}),
                  })
                : reviewMinutes(s, meeting.id, report.id, decision, {
                    text,
                    ...(item ? { itemId: item.id } : {}),
                  }),
            )
          )
            set(undefined)
        }}
      >
        <EditGuard />
        {expected && (
          <small>
            Je wijzigt de actuele bron in het projectjournaal. De
            oorspronkelijke verslagversie blijft bewaard.
          </small>
        )}
        <textarea
          name="text"
          required
          aria-label={expected ? "Actuele bron" : "Opmerking bij verslag"}
          defaultValue={expected && key ? sourceText(state, key) : ""}
        />
        {action && (
          <>
            <Owners owner={action.ownerActorId} />
            <input
              aria-label="Deadline"
              type="date"
              name="date"
              required={!!action.deadline}
              defaultValue={action.deadline}
            />
          </>
        )}
        <button type="submit">
          {expected ? "Bronwijziging opslaan" : "Opmerking opslaan"}
        </button>
        <button type="button" onClick={() => set(undefined)}>
          Annuleren
        </button>
        {warning}
      </form>
    )
  }
  return (
    <details>
      <summary>
        {title} · {decision}
      </summary>
      <div className="workflow">
        <select
          aria-label={"Beoordeling " + title}
          value={decision}
          onChange={(e) =>
            run((s) =>
              reviewMinutes(
                s,
                meeting.id,
                report.id,
                e.target.value as MinutesReview["decision"],
              ),
            )
          }
        >
          {reviewDecisions.map((v) => (
            <option
              key={v}
              disabled={
                v === "Goedgekeurd met opmerkingen" && !review?.comments.length
              }
            >
              {v}
            </option>
          ))}
        </select>
        <button type="button" disabled={!!editor} onClick={() => set({})}>
          Algemene opmerking
        </button>
      </div>
      {!editor && warning}
      {form()}
      {review?.comments.map((c, i) => (
        <p key={i}>
          <strong>
            {items.find((x) => x.id === c.itemId)?.titleSnapshot ?? "Algemeen"}
          </strong>{" "}
          — {c.text}
        </p>
      ))}
      {items.map((item) => (
        <div key={item.id} className="minutes-point">
          <strong>{item.titleSnapshot}</strong>
          {item.textSnapshot && <p>{item.textSnapshot}</p>}
          {item.section !== "Rubriek" && (
            <button
              type="button"
              disabled={!!editor}
              onClick={() => set({ item })}
            >
              Opmerking
            </button>
          )}
          {item.entryId && sourceText(state, item.entryId) && (
            <button
              type="button"
              disabled={!!editor}
              onClick={() =>
                set({ item, expected: sourceFingerprint(state, item.entryId!) })
              }
            >
              Bron corrigeren
            </button>
          )}
          {form(item)}
        </div>
      ))}
    </details>
  )
}
export function ReportToggle({
  meeting: m,
  id,
  fresh,
  label,
}: {
  meeting: Meeting
  id: UUID
  fresh: boolean
  label: string
}) {
  const { run, warning } = useWorkflow()
  const selected =
    !!(fresh || m.includedEntries?.includes(id)) &&
    !m.omittedEntries?.includes(id)
  return (
    <>
      <button
        type="button"
        className="minutes-toggle"
        aria-pressed={selected}
        aria-label={"In verslag · " + label}
        title={selected ? "Uit verslag laten" : "In verslag opnemen"}
        onClick={() =>
          run((s) =>
            reviseMeeting(s, m.id, {
              omittedEntries: toggle(m.omittedEntries, id, selected),
              includedEntries: toggle(m.includedEntries, id, !selected),
            }),
          )
        }
      >
        {selected ? "✓ In verslag" : "+ Verslag"}
      </button>
      {warning}
    </>
  )
}
