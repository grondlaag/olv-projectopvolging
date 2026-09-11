import { columnValue } from "../../application/queries/custom-portfolio-query"
import { useState } from "react"
import type { CustomFieldDefinition, PortfolioView, UUID } from "../../domain"
import type { PortfolioProjectRow } from "../../application/queries"
import { useAppStore } from "../../app/state/app-store"
import {
  customization,
  defaultPortfolioColumns,
  deletePortfolioView,
  portfolioColumns,
  savePortfolioView,
  valueLabel,
} from "../../application/services/customization-service"
import { Badge, Button } from "../../design-system/components"
import { formatLocalDate } from "../../utils"

export function emptyPortfolioView(): PortfolioView {
  return {
    id: crypto.randomUUID() as UUID,
    name: "",
    columns: [...defaultPortfolioColumns],
    filters: {},
    customFilters: {},
    sortBy: "project",
    sortDirection: "asc",
    grouping: "hierarchy",
  }
}
export function PortfolioCell({
  row,
  column,
}: {
  row: PortfolioProjectRow
  column: string
}) {
  if (column === "project")
    return (
      <span className="portfolio-project-name">
        <strong>{row.project.code}</strong>
        <span>{row.project.title}</span>
      </span>
    )
  if (column === "status")
    return (
      <span className="portfolio-status">
        <Badge
          tone={
            row.project.status === "Afgesloten"
              ? "success"
              : row.project.status === "Geannuleerd"
                ? "danger"
                : "info"
          }
        >
          {row.project.status}
        </Badge>
        <small>{row.project.phase}</small>
      </span>
    )
  if (column === "progressPercent")
    return (
      <span className="portfolio-progress">
        <progress max="100" value={row.project.progressPercent ?? 0} />
        <small>{row.project.progressPercent ?? 0}%</small>
      </span>
    )
  if (["startDate", "plannedEndDate", "actualEndDate"].includes(column))
    return (
      <span>
        {formatLocalDate(
          row.project[
            column as "startDate" | "plannedEndDate" | "actualEndDate"
          ],
        )}
      </span>
    )
  return (
    <span
      className={
        column === "overdue" && row.overdueActionCount
          ? "portfolio-count--attention"
          : undefined
      }
    >
      {valueLabel(columnValue(row, column))}
    </span>
  )
}

export function PortfolioViewControls({
  view,
  fields,
  onChange,
  onSelect,
}: {
  view: PortfolioView
  fields: readonly CustomFieldDefinition[]
  onChange: (view: PortfolioView) => void
  onSelect: (id?: UUID) => void
}) {
  const state = useAppStore((s) => s.session!.state)
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")
  const [dragged, setDragged] = useState<string>()
  const [expanded, setExpanded] = useState(false)
  const data = customization(state.records)
  const available = Object.entries(portfolioColumns).concat(
    fields
      .filter((f) => !f.archived && f.availableInPortfolio)
      .map((f) => [`custom:${f.id}`, f.name]),
  )
  const labels = new Map(available.map(([key, name]) => [key!, name!]))
  const ordered = [
    ...view.columns.filter((c) => labels.has(c)),
    ...available.map(([key]) => key!).filter((c) => !view.columns.includes(c)),
  ]
  function change(next: PortfolioView) {
    onChange(next)
    setMessage("")
  }
  function move(key: string, target: string) {
    const columns = view.columns.filter((c) => c !== key)
    columns.splice(Math.max(0, columns.indexOf(target)), 0, key)
    change({ ...view, columns })
  }
  function save(copy: boolean) {
    try {
      const next = copy ? { ...view, id: crypto.randomUUID() as UUID } : view
      const result = savePortfolioView(
        useAppStore.getState().session!.state,
        next,
      )
      useAppStore.getState().replaceDomainState(result)
      onChange(next)
      setError("")
      setMessage(
        "Weergave opgeslagen in de sessie. Download het JSON-bestand om ze mee te nemen.",
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : "Opslaan mislukt.")
    }
  }
  return (
    <details
      className="portfolio-view-controls"
      open={expanded}
      onToggle={(event) => setExpanded(event.currentTarget.open)}
    >
      <summary>
        Weergave en kolommen
        {data.portfolioViews.find((v) => v.id === view.id)?.name
          ? ` · ${data.portfolioViews.find((v) => v.id === view.id)!.name}`
          : ""}
      </summary>
      {expanded ? (
        <div className="custom-fields">
          <div className="custom-fields-toolbar">
            <label>
              Opgeslagen weergave
              <select
                aria-label="Opgeslagen weergave"
                value={
                  data.portfolioViews.some((v) => v.id === view.id)
                    ? view.id
                    : ""
                }
                onChange={(e) =>
                  onSelect(
                    e.target.value ? (e.target.value as UUID) : undefined,
                  )
                }
              >
                <option value="">Standaard</option>
                {data.portfolioViews.map((v) => (
                  <option value={v.id} key={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Naam weergave
              <input
                value={view.name}
                onChange={(e) => change({ ...view, name: e.target.value })}
                placeholder="Bijvoorbeeld Budgetoverzicht"
              />
            </label>
            <Button onClick={() => save(false)}>Weergave opslaan</Button>
            {data.portfolioViews.some((v) => v.id === view.id) ? (
              <>
                <Button variant="secondary" onClick={() => save(true)}>
                  Als nieuwe weergave opslaan
                </Button>
                <Button
                  variant="tertiary"
                  onClick={() => {
                    useAppStore
                      .getState()
                      .replaceDomainState(
                        deletePortfolioView(
                          useAppStore.getState().session!.state,
                          view.id,
                        ),
                      )
                    onSelect()
                    setMessage("Weergave verwijderd uit de sessie.")
                  }}
                >
                  Weergave verwijderen
                </Button>
              </>
            ) : null}
          </div>
          <div className="custom-fields-toolbar">
            <label>
              Sorteren op
              <select
                aria-label="Sorteren op"
                value={labels.has(view.sortBy) ? view.sortBy : "project"}
                onChange={(e) => change({ ...view, sortBy: e.target.value })}
              >
                {available.map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Volgorde
              <select
                aria-label="Volgorde"
                value={view.sortDirection}
                onChange={(e) =>
                  change({
                    ...view,
                    sortDirection: e.target
                      .value as PortfolioView["sortDirection"],
                  })
                }
              >
                <option value="asc">Oplopend</option>
                <option value="desc">Aflopend</option>
              </select>
            </label>
            <label>
              Groepering
              <select
                aria-label="Groepering"
                value={view.grouping}
                onChange={(e) =>
                  change({
                    ...view,
                    grouping: e.target.value as PortfolioView["grouping"],
                  })
                }
              >
                <option value="hierarchy">Hoofdstuk en cluster</option>
                <option value="none">Geen groepering</option>
              </select>
            </label>
          </div>
          <details>
            <summary>Kolommen kiezen en ordenen</summary>
            <p>
              Vink kolommen aan. Verplaats zichtbare kolommen met de pijlen of
              sleep ze in de gewenste volgorde.
            </p>
            {ordered.map((key) => (
              <div
                className="custom-field-row"
                key={key}
                draggable={view.columns.includes(key)}
                onDragStart={() => setDragged(key)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault()
                  if (dragged && view.columns.includes(key)) move(dragged, key)
                  setDragged(undefined)
                }}
              >
                <label>
                  <span>
                    <input
                      type="checkbox"
                      aria-label={`Kolom ${labels.get(key)}`}
                      checked={view.columns.includes(key)}
                      disabled={
                        view.columns.includes(key) && view.columns.length === 1
                      }
                      onChange={(e) =>
                        change({
                          ...view,
                          columns: e.target.checked
                            ? [...view.columns, key]
                            : view.columns.filter((c) => c !== key),
                        })
                      }
                    />{" "}
                    <span className="sr-only">Kolom </span>
                    {labels.get(key)}
                  </span>
                </label>
                {view.columns.includes(key) ? (
                  <>
                    <Button
                      variant="tertiary"
                      aria-label={`${labels.get(key)} naar links`}
                      disabled={view.columns.indexOf(key) === 0}
                      onClick={() =>
                        move(key, view.columns[view.columns.indexOf(key) - 1]!)
                      }
                    >
                      ←
                    </Button>
                    <Button
                      variant="tertiary"
                      aria-label={`${labels.get(key)} naar rechts`}
                      disabled={
                        view.columns.indexOf(key) === view.columns.length - 1
                      }
                      onClick={() => {
                        const cols = [...view.columns]
                        const i = cols.indexOf(key)
                        ;[cols[i], cols[i + 1]] = [cols[i + 1]!, cols[i]!]
                        change({ ...view, columns: cols })
                      }}
                    >
                      →
                    </Button>
                  </>
                ) : null}
              </div>
            ))}
          </details>
          {fields.some((f) => !f.archived && f.availableInPortfolio) ? (
            <details>
              <summary>Filteren op eigen velden</summary>
              {fields
                .filter((f) => !f.archived && f.availableInPortfolio)
                .map((f) => (
                  <label key={f.id}>
                    Filter {f.name}
                    <input
                      aria-label={`Filter ${f.name}`}
                      value={view.customFilters[f.id] ?? ""}
                      placeholder={
                        f.type === "boolean" ? "Ja of Nee" : "Bevat…"
                      }
                      onChange={(e) =>
                        change({
                          ...view,
                          customFilters: {
                            ...view.customFilters,
                            [f.id]: e.target.value,
                          },
                        })
                      }
                    />
                  </label>
                ))}
            </details>
          ) : null}
          {error ? <p role="alert">{error}</p> : null}
          {message ? (
            <p role="status">{message}</p>
          ) : (
            <small>
              Kolommen, filters, sortering en groepering worden samen opgeslagen
              wanneer je ‘Weergave opslaan’ kiest.
            </small>
          )}
        </div>
      ) : null}
    </details>
  )
}
