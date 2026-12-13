import { useRef, type PointerEvent } from "react"
import { phaseIntensities, type PhaseIntensity } from "../../domain"
import { type PlanningRow } from "../../application/queries"
import { formatLocalDate } from "../../utils"
import type { Wbs } from "./use-wbs"

const units = { hours: "u/w", total: "u", fte: "VTE", indicative: "raming" }
export function WbsRow({
  row,
  wbs,
  open,
  assign,
}: {
  row: PlanningRow
  wbs: Wbs
  open: () => void
  assign: () => void
}) {
  const draft = wbs.active?.row.id === row.id ? wbs.active : undefined
  const locked = !!wbs.active && !draft
  const a = row.assignment
  const projected =
    a && wbs.result?.next?.indices.resourceAssignmentById.get(a.id)
  const warning = a ? wbs.conflicts.get(a.id) : undefined
  return (
    <div
      className={
        "wbs-row" + (draft ? " editing" : "") + (a ? " assignment" : "")
      }
      onKeyDown={(e) => {
        if (e.key === "Escape") wbs.cancel()
        if (
          e.key === "Enter" &&
          draft &&
          e.target instanceof HTMLInputElement
        ) {
          e.preventDefault()
          wbs.apply()
        }
      }}
    >
      <div className="wbs-title">
        <button
          type="button"
          disabled={!!wbs.active}
          onClick={open}
          title={row.title}
        >
          <strong>{row.title}</strong>
          {warning ? (
            <small className="wbs-warning" title={warning}>
              {warning.replace(row.title + " overbelast op ", "Overbelast · ")}
            </small>
          ) : (
            <small>{a ? row.subtitle : row.status}</small>
          )}
        </button>
        {row.phase && (
          <button
            type="button"
            disabled={!!wbs.active}
            aria-label={"Toewijzing toevoegen aan " + row.title}
            title="Inzet toevoegen"
            onClick={assign}
          >
            +
          </button>
        )}
      </div>
      {(["startDate", "endDate"] as const).map((field) => (
        <input
          key={field}
          type="date"
          disabled={locked}
          aria-label={(field === "startDate" ? "Start " : "Einde ") + row.title}
          value={draft?.[field] ?? projected?.[field] ?? row[field] ?? ""}
          onChange={(e) => wbs.change(row, { [field]: e.target.value })}
        />
      ))}
      {a ? (
        <label>
          <input
            disabled={locked}
            type="number"
            step="any"
            min="0"
            aria-label={"Inzet " + row.title}
            value={draft?.allocation ?? a.allocation}
            onChange={(e) => wbs.change(row, { allocation: e.target.value })}
          />
          <small>{units[a.allocationMode]}</small>
        </label>
      ) : (
        <select
          disabled={locked}
          aria-label={"Intensiteit " + row.title}
          value={draft?.intensity ?? row.phase?.intensity}
          onChange={(e) =>
            wbs.change(row, { intensity: e.target.value as PhaseIntensity })
          }
        >
          {phaseIntensities.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      )}
    </div>
  )
}

export function WbsPreview({ wbs }: { wbs: Wbs }) {
  const { active, result } = wbs
  if (!active || !result)
    return wbs.message ? (
      <p className="wbs-message" role="status">
        {wbs.message}
      </p>
    ) : null
  const warnings = Array.from(
    new Set(
      [...wbs.conflicts]
        .filter(([id]) => result.affected?.has(id))
        .map(([, warning]) => warning),
    ),
  )
  return (
    <div
      className="wbs-preview"
      role="region"
      aria-label="Wijziging controleren"
    >
      <div aria-live="polite">
        <strong>
          {active.row.title} · {formatLocalDate(active.startDate)} –{" "}
          {formatLocalDate(active.endDate)}
        </strong>
        {result.error ? (
          <span role="alert">{result.error}</span>
        ) : (
          <>
            <small>{result.notes?.join(" · ")}</small>
            {warnings.map((w) => (
              <span className="wbs-warning" key={w}>
                {w}
              </span>
            ))}
          </>
        )}
      </div>
      <button type="button" onClick={wbs.cancel}>
        Annuleren
      </button>
      <button type="button" disabled={!result.next} onClick={wbs.apply}>
        Toepassen
      </button>
    </div>
  )
}

export function MoveBar({
  row,
  wbs,
  left,
  width,
  top,
  scale,
  open,
}: {
  row: PlanningRow
  wbs: Wbs
  left: number
  width: number
  top: number
  scale: number
  open: () => void
}) {
  const drag = useRef<{ id: number; x: number } | null>(null)
  const moved = useRef(false)
  const active = wbs.active?.row.id === row.id
  const locked = !!wbs.active && !active
  const label =
    row.title +
    ", " +
    formatLocalDate(row.startDate) +
    " tot " +
    formatLocalDate(row.endDate)
  function finish(e: PointerEvent<HTMLButtonElement>, cancel = false) {
    if (drag.current?.id !== e.pointerId) return
    const dx = e.clientX - drag.current.x
    drag.current = null
    e.currentTarget.style.transform = ""
    moved.current = cancel || Math.abs(dx) >= 4
    if (!cancel && moved.current) wbs.shift(row, Math.round(dx / scale))
  }
  return (
    <button
      type="button"
      disabled={locked}
      className={`planning-gantt__bar wbs-move planning-gantt__bar--${row.kind}${active ? " editing" : ""}${row.delayed ? " is-delayed" : ""}`}
      style={{ left, top, width }}
      aria-label={label}
      title={label + " · Sleep of gebruik ← → · Shift voor een week"}
      onPointerDown={(e) => {
        if (e.button !== 0 || !e.isPrimary) return
        moved.current = false
        drag.current = { id: e.pointerId, x: e.clientX }
        e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerMove={(e) => {
        if (drag.current?.id !== e.pointerId) return
        const dx = e.clientX - drag.current.x
        if (Math.abs(dx) >= 4) moved.current = true
        e.currentTarget.style.transform =
          "translateX(" + Math.round(dx / scale) * scale + "px)"
      }}
      onPointerUp={(e) => finish(e)}
      onPointerCancel={(e) => finish(e, true)}
      onLostPointerCapture={(e) => finish(e, true)}
      onClick={(e) => {
        if ((!e.detail || !moved.current) && !wbs.active) open()
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault()
          wbs.shift(
            row,
            (e.key === "ArrowLeft" ? -1 : 1) * (e.shiftKey ? 7 : 1),
          )
        } else if (e.key === "Escape") {
          drag.current = null
          e.currentTarget.style.transform = ""
          moved.current = true
          wbs.cancel()
        } else if (e.key === "Enter" && active) {
          e.preventDefault()
          wbs.apply()
        }
      }}
    >
      <span style={{ width: row.progressPercent + "%" }} />
    </button>
  )
}
