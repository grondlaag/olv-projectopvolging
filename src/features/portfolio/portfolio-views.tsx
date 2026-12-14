import { useState } from "react"
import type { CustomFieldDefinition, PortfolioView, UUID } from "../../domain"

import { useAppStore } from "../../app/state/app-store"
import {
  customization,
  defaultPortfolioColumns,
  deletePortfolioView,
  portfolioColumns,
  savePortfolioView,
} from "../../application/services/customization-service"
import { Button } from "../../design-system/components"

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

  const data = customization(state.records)
  const available = Object.entries(portfolioColumns).concat(
    fields
      .filter((f) => !f.archived && f.availableInPortfolio)
      .map((f) => [`custom:${f.id}`, f.name]),
  )
  const labels = new Map(available.map(([key, name]) => [key!, name!]))
  function change(next: PortfolioView) {
    onChange(next)
    setMessage("")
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
    <div className="custom-fields">
      <div className="custom-fields-toolbar">
        <label>
          Opgeslagen weergave
          <select
            aria-label="Opgeslagen weergave"
            value={
              data.portfolioViews.some((v) => v.id === view.id) ? view.id : ""
            }
            onChange={(e) =>
              onSelect(e.target.value ? (e.target.value as UUID) : undefined)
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
            placeholder="Bijvoorbeeld Actieve projecten"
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
                sortDirection: e.target.value as PortfolioView["sortDirection"],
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
                  placeholder={f.type === "boolean" ? "Ja of Nee" : "Bevat…"}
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
  )
}
