import {
  lazy,
  Suspense,
  useEffect,
  useRef,
  useMemo,
  useState,
  type ReactNode,
} from "react"
import { Link, useSearchParams } from "react-router-dom"
import { useAppStore } from "../../app/state/app-store"
import {
  personalPeriods,
  type PersonalPeriod,
  type ActionListItem,
  type buildDashboardModel,
} from "../../application/queries"
import { changeAction, type ActionEdit } from "../../application/services"
import { actionStatuses, type Action, type UUID } from "../../domain"
import { formatLocalDate } from "../../utils"
import { Icon } from "../../design-system/components/icon"
import { PhoneSheet } from "../../design-system/components/phone-sheet"
import { ActionField, actionFieldLabels } from "../actions/action-field"
import { groupRows } from "../actions/action-groups"
import { useActionGrouping } from "../actions/use-action-grouping"
import { PhoneGroups } from "../actions/phone-groups"
import "./phone-work.css"

const Schedule = lazy(() =>
  import("../meetings/agenda-schedule-panel").then((m) => ({
    default: m.AgendaSchedulePanel,
  })),
)

interface WorkProps {
  model: ReturnType<typeof buildDashboardModel>
  today: string
  items: ActionListItem[]
  picks: Set<UUID>
  togglePick: (id: UUID) => void
  focused: boolean
  showPicks: (value: boolean) => void
  period: PersonalPeriod | ""
  filter: (value: PersonalPeriod | "", clearProject?: boolean) => void
  onSaved: (message: string) => void
  upcoming: ReactNode
}

const modes = {
  project: "Per project",
  deadline: "Per deadline",
  priority: "Per prioriteit",
} as const
const periods = Object.keys(personalPeriods) as PersonalPeriod[]

export function PhoneWork({
  model,
  today,
  items,
  picks,
  togglePick,
  focused,
  showPicks,
  period,
  filter,
  onSaved,
  upcoming,
}: WorkProps) {
  const [view, remember] = useActionGrouping("work")
  const [search, setSearch] = useSearchParams()
  const project = search.get("project") ?? ""
  function setProject(id: string) {
    const params = new URLSearchParams(search)
    if (id) params.set("project", id)
    else params.delete("project")
    setSearch(params, { replace: true })
  }
  const [sheet, setSheet] = useState<"filters" | "bulk" | UUID>()
  const [selection, select] = useState<UUID[]>()
  const [schedule, setSchedule] = useState<Action>()
  const [undo, setUndo] = useState<Action>()
  const [error, setError] = useState("")
  const actors = useAppStore((s) => s.session?.state.records.actors)
  const projects = useMemo(
    () => groupRows(model.personal[""], "project"),
    [model],
  )
  const chosen = projects.find((g) => g.id === project)
  const visible = chosen
    ? items.filter((i) => (i.project?.id ?? "~") === chosen.id)
    : items
  const groups = groupRows(visible, view)
  const visibleIds = new Set(visible.map((i) => i.action.id))
  const selected = selection?.filter((id) => visibleIds.has(id))
  const selectionIds = new Set(selected)
  function count(p: PersonalPeriod) {
    const matches = model.personal[p]
    return chosen
      ? matches.filter((i) => (i.project?.id ?? "~") === chosen.id).length
      : matches.length
  }
  const detail = sheet && model.personal[""].find((i) => i.action.id === sheet)
  const overdue = count("overdue")
  const next = detail && model.agenda.nextByAction.get(detail.action.id)
  const params = new URLSearchParams({ scope: "mine" })
  if (period) params.set("timing", period)
  if (chosen && chosen.id !== "~") params.set("project", chosen.id)
  useEffect(() => {
    if (!undo) return
    const timeout = setTimeout(() => setUndo(undefined), 7000)
    return () => clearTimeout(timeout)
  }, [undo])
  function close() {
    setSheet(undefined)
    setError("")
  }
  function toggle(id: UUID) {
    select(
      selected?.includes(id)
        ? selected.filter((v) => v !== id)
        : [...(selected ?? []), id],
    )
  }
  function update(ids: UUID[], change: ActionEdit) {
    const store = useAppStore.getState()
    if (!store.session) return false
    try {
      let state = store.session.state
      for (const id of ids) state = changeAction(state, id, change)
      if (state !== store.session.state) store.replaceDomainState(state)
      setError("")
      return true
    } catch (e) {
      setError(e instanceof Error ? e.message : "Wijziging mislukt.")
      return false
    }
  }
  function choose(p: PersonalPeriod | "", clearProject = false) {
    filter(p, clearProject)
    select(undefined)
    close()
  }
  return (
    <section className="phone-work" aria-label="Mijn open acties">
      <div className="phone-work-heading">
        <h2>
          Mijn open acties <span>{visible.length}</span>
        </h2>
        {!focused && chosen?.id !== "~" && (
          <Link to={"/actions?" + params}>Actieregister</Link>
        )}
      </div>
      {upcoming && <div className="phone-upcoming">{upcoming}</div>}
      <div
        className="phone-scopes"
        role="group"
        aria-label="Persoonlijke selectie"
      >
        <button
          aria-pressed={!period && !focused && !chosen}
          onClick={() => {
            choose("", true)
          }}
        >
          Alles {model.myActionCount}
        </button>
        <button
          aria-pressed={focused}
          disabled={!picks.size}
          onClick={() => {
            showPicks(!focused)
            select(undefined)
          }}
        >
          <span aria-hidden="true">★ </span>Dagkeuze {picks.size}/3
        </button>
        <button
          aria-pressed={period === "followUp"}
          onClick={() => choose(period === "followUp" ? "" : "followUp")}
        >
          Opvolgen {count("followUp")}
        </button>
        <button
          aria-label="Filters"
          aria-pressed={!!chosen || !!period}
          onClick={() => setSheet("filters")}
        >
          <Icon name="filter" />
        </button>
      </div>
      <div className="phone-chips">
        {chosen && (
          <button onClick={() => setProject("")}>{chosen.title} ×</button>
        )}
        {period && period !== "followUp" && (
          <button onClick={() => choose("")}>
            {personalPeriods[period]} ×
          </button>
        )}
        {!focused && !period && overdue > 0 && (
          <button className="late" onClick={() => choose("overdue")}>
            Achterstallig {overdue}
          </button>
        )}
      </div>
      <div className="phone-modes" role="group" aria-label="Groeperen">
        {(Object.keys(modes) as (keyof typeof modes)[]).map((mode) => (
          <button
            key={mode}
            aria-pressed={view === mode}
            onClick={() => remember(mode)}
          >
            {modes[mode]}
          </button>
        ))}
      </div>
      {visible.length ? (
        <PhoneGroups
          groups={groups}
          view={view}
          key={view + project + period + focused}
          tools={
            <button onClick={() => select(selected ? undefined : [])}>
              {selected ? "Annuleren" : "Selecteren"}
            </button>
          }
        >
          {(group) => (
            <ul>
              {group.actions.map((item) => {
                const { action: a } = item
                const picked = picks.has(a.id)
                const meeting = model.agenda.nextByAction.get(a.id)
                const meta = [
                  item.project
                    ? view !== "project" && item.project.code
                    : item.contextLabel,
                  a.status !== "Open" && a.status,
                  view !== "deadline" &&
                    a.deadline &&
                    "Deadline " +
                      (a.deadline === today
                        ? "vandaag"
                        : formatLocalDate(a.deadline)),
                  a.followUpDate &&
                    "Opvolgen " + formatLocalDate(a.followUpDate),
                  meeting && "Overleg " + formatLocalDate(meeting.date),
                ]
                  .filter(Boolean)
                  .join(" · ")
                return (
                  <li key={a.id} data-selected={selectionIds.has(a.id)}>
                    <label>
                      <input
                        type="checkbox"
                        aria-label={
                          (selected ? "Selecteer " : "Afronden van ") + a.title
                        }
                        checked={selectionIds.has(a.id)}
                        onChange={() => {
                          if (selected) toggle(a.id)
                          else if (update([a.id], { status: "Afgerond" }))
                            setUndo(a)
                        }}
                      />
                    </label>
                    <TouchTitle
                      title={a.title}
                      open={() => (selected ? toggle(a.id) : setSheet(a.id))}
                      select={() => toggle(a.id)}
                    >
                      {meta && (
                        <small
                          className={
                            a.deadline && a.deadline < today ? "late" : ""
                          }
                        >
                          {meta}
                        </small>
                      )}
                    </TouchTitle>
                    {!selected && (
                      <button
                        className="phone-star"
                        aria-label={"Dagkeuze · " + a.code}
                        aria-pressed={picked}
                        disabled={!picked && picks.size >= 3}
                        onClick={() => togglePick(a.id)}
                      >
                        {picked ? "★" : "☆"}
                      </button>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </PhoneGroups>
      ) : (
        <p>Geen open acties in deze selectie.</p>
      )}
      {error && !sheet && <p role="alert">{error}</p>}
      {selected ? (
        <div className="phone-toast">
          <button onClick={() => select(undefined)}>Annuleren</button>
          <button disabled={!selected.length} onClick={() => setSheet("bulk")}>
            Wijzig selectie ({selected.length})
          </button>
        </div>
      ) : (
        undo && (
          <div className="phone-toast" role="status">
            Actie afgerond{" "}
            <button
              onClick={() => {
                if (
                  useAppStore
                    .getState()
                    .session?.state.indices.actionById.get(undo.id)?.status ===
                  "Afgerond"
                )
                  update([undo.id], { status: undo.status })
                setUndo(undefined)
              }}
            >
              Ongedaan maken
            </button>
          </div>
        )
      )}
      {sheet === "filters" && (
        <PhoneSheet title="Filters" close={close}>
          <label>
            Project
            <select
              value={chosen?.id ?? ""}
              onChange={(e) => {
                setProject(e.target.value)
                select(undefined)
              }}
            >
              <option value="">Alle projecten</option>
              {projects.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.title}
                </option>
              ))}
            </select>
          </label>
          <button
            className="phone-option"
            aria-pressed={!period && !focused}
            onClick={() => choose("")}
          >
            Alle open acties
          </button>
          {periods.map((p) => (
            <button
              className="phone-option"
              key={p}
              aria-pressed={period === p}
              onClick={() => choose(p)}
            >
              {personalPeriods[p]} <b>{count(p)}</b>
            </button>
          ))}
        </PhoneSheet>
      )}
      {detail && (
        <PhoneSheet title="Actie" close={close}>
          <strong>{detail.action.title}</strong>
          <p>
            {detail.project ? detail.projectLabel : detail.contextLabel}
            {detail.project && detail.topic ? " · " + detail.topic.title : ""}
          </p>
          {detail.action.description && <p>{detail.action.description}</p>}
          {next && (
            <Link to={"/meetings/" + next.id}>
              {next.title} · {formatLocalDate(next.date)}
            </Link>
          )}
          <div className="phone-fields">
            {(
              [
                "ownerActorId",
                "status",
                "deadline",
                "followUpDate",
                "priority",
              ] as const
            ).map((field) => (
              <label key={field}>
                {actionFieldLabels[field]}
                <ActionField
                  action={detail.action}
                  field={field}
                  onSaved={onSaved}
                />
              </label>
            ))}
          </div>
          <div className="phone-detail-links">
            <Link to={"/actions?actie=" + detail.action.id + "&scope=mine"}>
              Actie bewerken
            </Link>
            <button
              onClick={() => {
                setSchedule(detail.action)
                close()
              }}
            >
              <Icon name="meetings" /> Agenderen
            </button>
          </div>
        </PhoneSheet>
      )}
      {schedule && (
        <Suspense fallback={<p role="status">Overleg laden…</p>}>
          <Schedule
            objectType="Action"
            objectId={schedule.id}
            sourceLabel={schedule.code + " · " + schedule.title}
            onClose={() => setSchedule(undefined)}
            onSaved={(message) => {
              setSchedule(undefined)
              onSaved(message)
            }}
          />
        </Suspense>
      )}
      {selected && sheet === "bulk" && (
        <PhoneSheet title={selected.length + " geselecteerd"} close={close}>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              const values = new FormData(e.currentTarget)
              const ownerActorId = values.get("owner") as UUID
              const status = values.get("status") as Action["status"]
              if (!ownerActorId && !status) {
                setError("Kies een eigenaar of status.")
                return
              }
              if (
                update(selected, {
                  ...(ownerActorId && { ownerActorId }),
                  ...(status && { status }),
                })
              ) {
                select(undefined)
                close()
                onSaved(selected.length + " acties bijgewerkt · back-up nodig")
              }
            }}
          >
            <label>
              Eigenaar
              <select name="owner">
                <option value="">Ongewijzigd</option>
                {actors
                  ?.filter((a) => a.active && a.audit.active)
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.displayName}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Status
              <select name="status">
                <option value="">Ongewijzigd</option>
                {actionStatuses.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            {error && <p role="alert">{error}</p>}
            <button type="submit" className="phone-apply">
              Wijziging toepassen
            </button>
          </form>
        </PhoneSheet>
      )}
    </section>
  )
}

function TouchTitle({
  title,
  children,
  open,
  select,
}: {
  title: string
  children: ReactNode
  open: () => void
  select: () => void
}) {
  const start = useRef<{ x: number; y: number; timer: number } | undefined>(
    undefined,
  )
  const handled = useRef(false)
  function cancel() {
    clearTimeout(start.current?.timer)
    start.current = undefined
  }
  useEffect(() => cancel, [])
  return (
    <button
      className="phone-title"
      aria-label={"Details van " + title}
      onPointerDown={(e) => {
        if (!e.isPrimary || e.button !== 0) return
        handled.current = false
        e.currentTarget.setPointerCapture(e.pointerId)
        start.current = {
          x: e.clientX,
          y: e.clientY,
          timer: window.setTimeout(() => {
            handled.current = true
            select()
          }, 500),
        }
      }}
      onContextMenu={(e) => e.preventDefault()}
      onPointerMove={(e) => {
        const p = start.current
        if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 10)
          clearTimeout(p.timer)
      }}
      onPointerUp={(e) => {
        const p = start.current
        cancel()
        if (
          p &&
          !handled.current &&
          p.x - e.clientX > 55 &&
          Math.abs(p.y - e.clientY) < 30
        ) {
          handled.current = true
          open()
        }
      }}
      onPointerCancel={cancel}
      onClick={(e) => {
        if (!handled.current || e.detail === 0) open()
        handled.current = false
      }}
    >
      {title}
      {children}
    </button>
  )
}
