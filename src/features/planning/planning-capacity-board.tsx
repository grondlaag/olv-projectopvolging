import { InspectorDismiss } from "../../design-system/components/inspector-dismiss"
import { resourceHours } from "../../application/queries"
import { useState, type CSSProperties } from "react"
import type {
  CapacityGranularity,
  ResourceCapacityPeriod,
} from "../../application/queries"
import { EmptyState } from "../../design-system/components"
import { useEscapeKey } from "../../design-system/patterns"
import { formatLocalDate } from "../../utils"

interface CapacityBoardProps {
  periods: readonly ResourceCapacityPeriod[]
  selection?: ReadonlySet<string> | undefined
  granularity: CapacityGranularity
  onSelect: (period: ResourceCapacityPeriod) => void
  onSelectResource: (period: ResourceCapacityPeriod) => void
}

const format = new Intl.NumberFormat("nl-BE", { maximumFractionDigits: 2 })
function hours(value: number) {
  return format.format(value) + " u"
}
function balance(p: ResourceCapacityPeriod) {
  if (!p.availableHours && !p.demandHours) return "Niet beschikbaar"
  return p.balanceHours < 0
    ? hours(-p.balanceHours) + " tekort"
    : p.balanceHours > 0
      ? hours(p.balanceHours) + " vrij"
      : "Volzet"
}
function selectedHours(
  period: ResourceCapacityPeriod,
  selection: ReadonlySet<string>,
) {
  return period.breakdown.reduce(
    (total, item) =>
      total +
      (!item.indicative && selection.has(item.project.id) ? item.hours : 0),
    0,
  )
}

export function PlanningCapacityBoard({
  periods: all,
  selection,
  granularity,
  onSelect,
  onSelectResource,
}: CapacityBoardProps) {
  const [conflictsOnly, setConflictsOnly] = useState(false)
  const periods = conflictsOnly ? all.filter((p) => p.conflict) : all
  const cells = new Map(periods.map((p) => [p.id, p]))
  const months = [
    ...new Map(periods.map((period) => [period.startDate, period])).values(),
  ].sort((left, right) => left.startDate.localeCompare(right.startDate))
  const resources = [
    ...new Map(
      periods.map((period) => [period.resource.id, period.resource]),
    ).values(),
  ].sort((left, right) => left.name.localeCompare(right.name, "nl"))

  if (!all.length)
    return (
      <EmptyState
        title="Nog geen capaciteitsvraag"
        description="Maak assets en projecttoewijzingen aan of pas de filters aan."
      />
    )

  return (
    <>
      <div className="capacity-tools">
        <span>
          Ingepland / beschikbaar · uren
          {selection ? " · totaal van alle projecten" : ""}
        </span>
        <label>
          <input
            type="checkbox"
            checked={conflictsOnly}
            onChange={(e) => setConflictsOnly(e.target.checked)}
          />{" "}
          Alleen conflicten
        </label>
      </div>
      {!periods.length ? (
        <p role="status">Geen conflicten in deze selectie.</p>
      ) : (
        <div
          className="capacity-board"
          style={{ "--capacity-periods": months.length } as CSSProperties}
          role="table"
          aria-label={`Capaciteit per ${granularity === "week" ? "week" : "maand"}`}
        >
          <div
            className="capacity-board__row capacity-board__row--header"
            role="row"
          >
            <span role="columnheader">Asset</span>
            {months.map((month) => (
              <span role="columnheader" key={month.startDate}>
                {new Intl.DateTimeFormat("nl-BE", {
                  ...(granularity === "week"
                    ? { day: "2-digit", month: "short", year: "2-digit" }
                    : { month: "short", year: "numeric" }),
                }).format(new Date(`${month.startDate}T00:00:00`))}
              </span>
            ))}
          </div>
          {resources.map((resource) => (
            <div className="capacity-board__row" role="row" key={resource.id}>
              <div role="rowheader" className="capacity-board__resource-header">
                <button
                  className="capacity-board__resource"
                  type="button"
                  onClick={() => {
                    const first = periods.find(
                      (item) => item.resource.id === resource.id,
                    )
                    if (first) onSelectResource(first)
                  }}
                >
                  <strong>{resource.name}</strong>
                  <small>
                    {hours(resourceHours(resource).projectHours)}/week
                  </small>
                </button>
              </div>
              {months.map((month) => {
                const period = cells.get(resource.id + ":" + month.startDate)
                return period ? (
                  <button
                    type="button"
                    role="cell"
                    className={`capacity-board__cell${period.conflict ? " is-conflict" : ""}`}
                    key={month.startDate}
                    onClick={() => onSelect(period)}
                    aria-label={`${resource.name}, ${formatLocalDate(period.startDate)}, ${hours(period.demandHours)} van ${hours(period.availableHours)}, ${balance(period)}${period.conflict ? ", conflict" : ""}`}
                  >
                    <strong>
                      {format.format(period.demandHours)} /{" "}
                      {hours(period.availableHours)}
                    </strong>
                    <small>{balance(period)}</small>
                    {period.conflict && period.balanceHours >= 0 && (
                      <small>Dagpiek</small>
                    )}
                    {selection && (
                      <small>
                        Selectie {hours(selectedHours(period, selection))}
                      </small>
                    )}
                    {period.indicativeHours > 0 && (
                      <small>Raming {hours(period.indicativeHours)}</small>
                    )}
                  </button>
                ) : (
                  <span
                    className="capacity-board__cell is-empty"
                    role="cell"
                    key={month.startDate}
                  >
                    —
                  </span>
                )
              })}
            </div>
          ))}
        </div>
      )}
    </>
  )
}

export function CapacityDetailPanel({
  period,
  selection,
  onClose,
}: {
  period: ResourceCapacityPeriod
  selection?: ReadonlySet<string> | undefined
  onClose: () => void
}) {
  useEscapeKey(onClose)
  return (
    <aside
      className="planning-panel record-inspector"
      role="dialog"
      aria-modal="false"
      aria-labelledby="capacity-detail-title"
    >
      <header className="planning-panel__header">
        <div>
          <span>Capaciteitsdetail</span>
          <h2 id="capacity-detail-title">{period.resource.name}</h2>
          <p>
            {formatLocalDate(period.startDate)} –{" "}
            {formatLocalDate(period.endDate)}
          </p>
        </div>
        <InspectorDismiss onClick={onClose} />
      </header>
      <div className="planning-selection">
        <div
          className={`capacity-detail__summary${period.conflict ? " is-conflict" : ""}`}
        >
          <span>Alle projecten</span>
          <strong>{balance(period)}</strong>
          <small>
            {hours(period.demandHours)} ingepland van{" "}
            {hours(period.availableHours)} beschikbaar
          </small>
          <small>
            Voltijds {hours(period.normHours)}/week · projecten{" "}
            {hours(period.normHours * period.baseCapacityFte)}/week
          </small>
          {selection && (
            <small>
              Binnen selectie {hours(selectedHours(period, selection))}
            </small>
          )}
          {period.indicativeHours > 0 && (
            <small>Raming buiten totaal {hours(period.indicativeHours)}</small>
          )}
          {period.conflict && (
            <small>
              Overbelast op{" "}
              {period.overloadDates.map((d) => formatLocalDate(d)).join(", ")}
            </small>
          )}
          {period.availabilityPercent < 100 ? (
            <small>
              {Math.round(period.availabilityPercent)}% beschikbaar door
              kalenderafwijkingen
            </small>
          ) : null}
        </div>
        <section className="capacity-detail__breakdown">
          <h3>Projecten en fasen</h3>
          {!period.breakdown.length && <p>Geen inzet gepland.</p>}
          {period.breakdown.map((item) => (
            <article key={item.assignment.id}>
              <div>
                <strong>
                  {item.project.code} · {item.project.title}
                </strong>
                <span>
                  {item.phase?.name ?? "Projectniveau"}
                  {item.factor !== 1 ? " × " + format.format(item.factor) : ""}
                </span>
                {selection && !selection.has(item.project.id) && (
                  <small>Buiten selectie</small>
                )}
              </div>
              <strong>
                {item.indicative ? "Raming " : ""}
                {hours(item.hours)}
              </strong>
            </article>
          ))}
        </section>
      </div>
    </aside>
  )
}
