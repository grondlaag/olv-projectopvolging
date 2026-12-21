import {
  lazy,
  Suspense,
  useEffect,
  useRef,
  useMemo,
  useState,
  type ReactNode,
} from "react"
import { Link } from "react-router-dom"
import { useAppStore } from "../../app/state/app-store"
import {
  isActionOpen,
  isActionOverdue,
  type ActionListItem,
  type upcomingActionMeetings,
} from "../../application/queries"
import { ModuleHeading } from "../../design-system/components/page-header"
import { changeAction, type ActionEdit } from "../../application/services"
import { actionStatuses, type Action, type UUID } from "../../domain"
import { formatLocalDate } from "../../utils"
import { Icon } from "../../design-system/components/icon"
import { PhoneSheet } from "../../design-system/components/phone-sheet"
import { ActionField, actionFieldLabels } from "./action-field"
import { type ViewMode } from "./action-groups"
import { PhoneGroups } from "./phone-groups"
import "./phone-action-list.css"

const Schedule = lazy(() =>
  import("../meetings/agenda-schedule-panel").then((m) => ({
    default: m.AgendaSchedulePanel,
  })),
)

interface ListProps {
  today: string
  visible: readonly ActionListItem[]
  agenda: ReturnType<typeof upcomingActionMeetings> | undefined
  view: ViewMode
  changeView: (mode: ViewMode) => void
  groupKey: string
  filtered: boolean
  quick: ReactNode
  chips: ReactNode
  filters: (close: () => void) => ReactNode
  query: string
  setQuery: (value: string) => void
  onSaved: (message: string) => void
  personal?: { picks: Set<UUID>; togglePick: (id: UUID) => void }
  source?: (item: ActionListItem) => ReactNode
  onEdit?: (id: UUID) => void
  returnId?: UUID | undefined
}

function initials(name: string) {
  const words = name.trim().split(/\s+/)
  return (
    (
      (words[0]?.[0] ?? "") +
      (words.length > 1 ? (words.at(-1)?.[0] ?? "") : "")
    ).toLocaleUpperCase() || "?"
  )
}

export function PhoneActionList({
  today,
  visible,
  agenda,
  view,
  changeView,
  groupKey,
  filtered,
  quick,
  chips,
  filters,
  query,
  setQuery,
  onSaved,
  personal,
  source,
  onEdit,
  returnId,
}: ListProps) {
  const [searchOpen, setSearchOpen] = useState(false)
  const searching = searchOpen || !!query
  const heading = personal ? "Mijn werk" : "Acties"
  function closeSearch() {
    setQuery("")
    setSearchOpen(false)
  }
  const [sheet, setSheet] = useState<"filters" | "bulk" | UUID>()
  const [selection, select] = useState<UUID[]>()
  const [schedule, setSchedule] = useState<Action>()
  const [undo, setUndo] = useState<Action>()
  const [error, setError] = useState("")
  const actors = useAppStore((s) => s.session?.state.records.actors)
  const [ownerId, setOwnerId] = useState<UUID>()
  const owner = ownerId && visible.find((i) => i.action.id === ownerId)
  const detail = sheet && visible.find((i) => i.action.id === sheet)
  const next = detail && agenda?.nextByAction.get(detail.action.id)
  const visibleIds = useMemo(
    () => new Set(visible.map((i) => i.action.id)),
    [visible],
  )
  const selected = selection?.filter((id) => visibleIds.has(id))
  // An edit may remove the current row from the filter. Do not reopen it
  // or silently reselect it when the filter is later cleared.
  if (sheet && sheet !== "filters" && sheet !== "bulk" && !detail)
    setSheet(undefined)
  if (selected && selected.length !== selection?.length) select(selected)
  const selectionIds = new Set(selected)
  useEffect(() => {
    if (!undo) return
    const timeout = setTimeout(() => setUndo(undefined), 7000)
    return () => clearTimeout(timeout)
  }, [undo])
  function close() {
    setSheet(undefined)
    setOwnerId(undefined)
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

  return (
    <section
      className="phone-work"
      aria-label={personal ? "Mijn open acties" : "Actieregister"}
    >
      <ModuleHeading title={heading} className="phone-action-heading">
        {searching ? (
          <>
            <input
              type="search"
              autoFocus={searchOpen}
              aria-label="Zoek actie of project"
              placeholder="Zoek actie of project…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") closeSearch()
              }}
            />
            <button aria-label="Zoeken sluiten" onClick={closeSearch}>
              ×
            </button>
          </>
        ) : (
          <>
            <span>{visible.length}</span>
            <button
              aria-label="Zoek actie of project"
              onClick={() => setSearchOpen(true)}
            >
              <Icon name="search" />
            </button>
          </>
        )}
      </ModuleHeading>
      <PhoneGroups
        key={JSON.stringify([view, groupKey, query])}
        items={visible}
        view={view}
        changeView={changeView}
        personal={!!personal}
        collapsed={!personal && view === "project" && !filtered && !query}
        returnId={returnId}
        scopes={
          <>
            {quick}
            <button
              aria-label="Filters"
              aria-pressed={filtered}
              onClick={() => setSheet("filters")}
            >
              <Icon name="filter" />
            </button>
          </>
        }
        chips={chips}
      >
        {(group) => (
          <ul>
            {group.actions.map((item) => {
              const { action: a } = item
              const picked = personal?.picks.has(a.id)
              const meeting = agenda?.nextByAction.get(a.id)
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
                a.followUpDate && "Opvolgen " + formatLocalDate(a.followUpDate),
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
                        (selected
                          ? "Selecteer "
                          : isActionOpen(a)
                            ? "Afronden van "
                            : a.status + " · ") + a.title
                      }
                      disabled={!selected && !isActionOpen(a)}
                      checked={
                        selected
                          ? selectionIds.has(a.id)
                          : a.status === "Afgerond"
                      }
                      onChange={() => {
                        if (selected) toggle(a.id)
                        else if (update([a.id], { status: "Afgerond" }))
                          setUndo(a)
                      }}
                    />
                  </label>
                  <TouchTitle
                    id={a.id}
                    title={a.title}
                    open={() => (selected ? toggle(a.id) : setSheet(a.id))}
                    select={() => toggle(a.id)}
                  >
                    {meta && (
                      <small
                        className={isActionOverdue(a, today) ? "late" : ""}
                      >
                        {meta}
                      </small>
                    )}
                  </TouchTitle>
                  {!selected && personal && (
                    <button
                      className="phone-star"
                      aria-label={"Dagkeuze · " + a.code}
                      aria-pressed={picked}
                      disabled={!picked && personal.picks.size >= 3}
                      onClick={() => personal.togglePick(a.id)}
                    >
                      {picked ? "★" : "☆"}
                    </button>
                  )}

                  {!selected && !personal && view !== "eigenaar" && (
                    <button
                      className="phone-owner"
                      aria-label={
                        "Wijzig eigenaar van " +
                        a.title +
                        " · " +
                        (item.owner?.displayName ?? "Onbekend")
                      }
                      onClick={() => setOwnerId(a.id)}
                    >
                      <span>{initials(item.owner?.displayName ?? "")}</span>
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </PhoneGroups>

      {!visible.length && (
        <p>
          {personal
            ? "Geen open acties in deze selectie."
            : "Geen acties binnen deze selectie"}
        </p>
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
          <button
            className="phone-option"
            onClick={() => {
              select(selected ? undefined : [])
              close()
            }}
          >
            {selected ? "Selectie annuleren" : "Selecteren"}
          </button>
          {!personal && (
            <button
              className="phone-option"
              aria-pressed={view === "list"}
              onClick={() => {
                changeView("list")
                close()
              }}
            >
              Lijst
            </button>
          )}
          {filters(close)}
          <button className="phone-apply" onClick={close}>
            Toon {visible.length} {visible.length === 1 ? "actie" : "acties"}
          </button>
        </PhoneSheet>
      )}
      {owner && (
        <PhoneSheet title="Eigenaar wijzigen" close={close}>
          <strong>{owner.action.title}</strong>
          <label>
            Eigenaar
            <ActionField
              action={owner.action}
              field="ownerActorId"
              onSaved={(message) => {
                close()
                onSaved(message)
              }}
            />
          </label>
        </PhoneSheet>
      )}
      {detail && (
        <PhoneSheet title="Actie" close={close}>
          <strong>
            {detail.action.code} · {detail.action.title}
          </strong>
          <p>
            {source
              ? source(detail)
              : detail.project
                ? detail.projectLabel
                : detail.contextLabel}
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
            {onEdit ? (
              <button
                onClick={() => {
                  close()
                  onEdit(detail.action.id)
                }}
              >
                Actie bewerken
              </button>
            ) : (
              <Link to={"/actions?actie=" + detail.action.id + "&scope=mine"}>
                Actie bewerken
              </Link>
            )}
            {isActionOpen(detail.action) && (
              <button
                onClick={() => {
                  setSchedule(detail.action)
                  close()
                }}
              >
                <Icon name="meetings" /> Agenderen
              </button>
            )}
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
  id,
  title,
  children,
  open,
  select,
}: {
  id: UUID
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
      id={"phone-action-" + id}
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
