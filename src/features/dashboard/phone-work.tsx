import "./phone-work.css"
import { useMemo, useState, type ReactNode } from "react"
import { Link, useSearchParams } from "react-router-dom"
import {
  personalPeriods,
  filterActionListItems,
  defaultActionFilters,
  type PersonalPeriod,
  type ActionListItem,
  type buildDashboardModel,
} from "../../application/queries"
import type { UUID } from "../../domain"
import { groupRows } from "../actions/action-groups"
import { useActionGrouping } from "../actions/use-action-grouping"
import { PhoneActionList } from "../actions/phone-action-list"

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
  const [query, setQuery] = useState("")
  const projects = useMemo(
    () => groupRows(model.personal[""], "project"),
    [model],
  )
  const chosen = projects.find((g) => g.id === project)
  const visible = chosen
    ? items.filter((i) => (i.project?.id ?? "~") === chosen.id)
    : items
  function count(p: PersonalPeriod) {
    const matches = model.personal[p]
    return chosen
      ? matches.filter((i) => (i.project?.id ?? "~") === chosen.id).length
      : matches.length
  }
  const params = new URLSearchParams({ scope: "mine" })
  if (query) params.set("zoeken", query)
  if (period) params.set("timing", period)
  if (chosen && chosen.id !== "~") params.set("project", chosen.id)

  const matches = query
    ? filterActionListItems(
        visible,
        { ...defaultActionFilters, search: query },
        today,
      )
    : visible
  return (
    <PhoneActionList
      today={today}
      visible={matches}
      view={view}
      changeView={remember}
      agenda={model.agenda}
      onSaved={onSaved}
      query={query}
      setQuery={setQuery}
      personal={{ picks, togglePick }}
      filtered={!!chosen || !!period}
      groupKey={[project, period, focused].join(":")}
      quick={
        <>
          <button
            aria-pressed={!period && !focused && !chosen}
            onClick={() => {
              filter("", true)
              setQuery("")
            }}
          >
            Alles {model.myActionCount}
          </button>
          <button
            aria-pressed={focused}
            disabled={!picks.size}
            onClick={() => {
              showPicks(!focused)
            }}
          >
            <span aria-hidden="true">★ </span>Dagkeuze {picks.size}/3
          </button>
          <button
            aria-pressed={period === "followUp"}
            onClick={() => filter(period === "followUp" ? "" : "followUp")}
          >
            Opvolgen {count("followUp")}
          </button>
        </>
      }
      chips={
        <>
          {chosen && (
            <button onClick={() => setProject("")}>{chosen.title} ×</button>
          )}
          {period && period !== "followUp" && (
            <button onClick={() => filter("")}>
              {personalPeriods[period]} ×
            </button>
          )}
        </>
      }
      filters={(close) => (
        <>
          <label>
            Project
            <select
              value={chosen?.id ?? ""}
              onChange={(e) => {
                setProject(e.target.value)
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
            onClick={() => {
              filter("")
              close()
            }}
          >
            Alle open acties
          </button>
          {periods.map((p) => (
            <button
              className="phone-option"
              key={p}
              aria-pressed={period === p}
              onClick={() => {
                filter(p)
                close()
              }}
            >
              {personalPeriods[p]} <b>{count(p)}</b>
            </button>
          ))}

          {!focused && chosen?.id !== "~" && (
            <Link className="phone-option" to={"/actions?" + params}>
              Actieregister
            </Link>
          )}
          {upcoming && <div className="phone-upcoming">{upcoming}</div>}
        </>
      )}
    />
  )
}
