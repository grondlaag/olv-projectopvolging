import { useMemo, useState } from "react"
import { useAppStore } from "../../app/state/app-store"
import {
  accepts,
  fieldRecords,
  pasteValues,
} from "../../application/services/custom-field-table"
import {
  fieldTypeLabels,
  valueLabel,
} from "../../application/services/customization-service"
import type {
  CustomFieldDefinition as Field,
  CustomFieldTarget,
} from "../../domain"

const pageSize = 50
function hint(field: Field) {
  if (field.type === "choice") return field.options.join(" · ")
  if (field.type === "date") return "dd/mm/jjjj"
  return fieldTypeLabels[field.type]
}

export function FieldValuesTable({
  entity,
  fields,
  mark,
}: {
  entity: CustomFieldTarget
  fields: Field[]
  mark: (key: string, dirty: boolean) => void
}) {
  const records = useAppStore((s) => s.session!.state.records)
  const [query, search] = useState("")
  const [offset, setOffset] = useState(0)
  const rows = useMemo(
    () =>
      fieldRecords(records, entity).filter((r) =>
        r.title.toLowerCase().includes(query.trim().toLowerCase()),
      ),
    [records, entity, query],
  )
  const page = rows.slice(offset, offset + pageSize)
  const [feedback, setFeedback] = useState("")
  const [error, setError] = useState("")
  function save(i: number, j: number, text: string) {
    try {
      const store = useAppStore.getState()
      const next = pasteValues(
        store.session!.state,
        page.slice(i),
        fields.slice(j),
        text,
      )
      store.replaceDomainState(next)
      setFeedback("Opgeslagen in de sessie.")
      setError("")
      return true
    } catch (e) {
      setFeedback("")
      setError((e as Error).message)
      return false
    }
  }
  return (
    <section className="pf-values" aria-label="Veldwaarden">
      <div className="custom-fields-toolbar">
        <h4>Waarden</h4>
        <span role="status" className="pf-saved">
          {feedback}
        </span>
        <input
          type="search"
          aria-label="Zoek in waarden op naam of code"
          placeholder="Zoek op naam of code…"
          value={query}
          onChange={(e) => {
            search(e.target.value)
            setOffset(0)
          }}
        />
      </div>
      {error && <p role="alert">{error}</p>}
      {page.length ? (
        <>
          <p className="pf-help">
            Typ of plak vanuit Excel. Enter gaat omlaag, Tab naar rechts. Esc
            annuleert de bewerking.
          </p>
          <div className="pf-scroll">
            <table aria-label="Eigen waarden">
              <thead>
                <tr>
                  <th scope="col">Naam</th>
                  {fields.map((f) => (
                    <th scope="col" key={f.id}>
                      {f.name}
                      {f.required ? " *" : ""}
                      <small title={hint(f)}>{hint(f)}</small>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {page.map((row, i) => (
                  <tr key={row.id}>
                    <th scope="row" title={row.title}>
                      {row.title}
                    </th>
                    {fields.map((f, j) => {
                      const raw = row.values[f.id]
                      const initial = raw === undefined ? "" : valueLabel(raw)
                      return (
                        <td key={f.id}>
                          {accepts(f, row) ? (
                            <ValueCell
                              label={f.name + " · " + row.title}
                              initial={initial}
                              clearError={() => setError("")}
                              field={f}
                              save={(text) => save(i, j, text)}
                              mark={(dirty) => mark(row.id + ":" + f.id, dirty)}
                            />
                          ) : (
                            <span title="Niet beschikbaar voor deze groep">
                              —
                            </span>
                          )}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {rows.length > pageSize && (
            <div className="pf-pages">
              <button
                type="button"
                disabled={offset === 0}
                onClick={() => setOffset(offset - pageSize)}
              >
                Vorige
              </button>
              {offset + 1}–{offset + page.length} van {rows.length}
              <button
                type="button"
                disabled={offset + pageSize >= rows.length}
                onClick={() => setOffset(offset + pageSize)}
              >
                Volgende
              </button>
            </div>
          )}
        </>
      ) : (
        <p className="pf-help">
          {query
            ? "Geen resultaten."
            : "Er zijn nog geen gegevens om in te vullen."}
        </p>
      )}
    </section>
  )
}

function ValueCell({
  label,
  initial,
  clearError,
  field,
  save,
  mark,
}: {
  label: string
  initial: string
  clearError: () => void
  field: Field
  save: (text: string) => boolean
  mark: (dirty: boolean) => void
}) {
  const [draft, setDraft] = useState<string>()
  const [invalid, setInvalid] = useState(false)
  function reset() {
    setDraft(undefined)
    mark(false)
    setInvalid(false)
  }
  function finish() {
    if (draft !== undefined && draft !== initial && !save(draft)) {
      setInvalid(true)
      return false
    }
    reset()
    return true
  }
  return (
    <input
      aria-label={label}
      aria-invalid={invalid}
      autoComplete="off"
      title={hint(field)}
      value={draft ?? initial}
      inputMode={field.type === "number" ? "decimal" : "text"}
      onChange={(e) => {
        mark(true)
        setDraft(e.target.value)
        setInvalid(false)
      }}
      onBlur={() => {
        if (draft !== undefined && !finish()) reset()
      }}
      onPaste={(e) => {
        const text = e.clipboardData.getData("text/plain")
        if (!/[\r\n\t]/.test(text)) return
        e.preventDefault()
        if (save(text)) reset()
      }}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) return
        if (e.key === "Escape") {
          e.preventDefault()
          e.stopPropagation()
          clearError()
          reset()
        }
        if (e.key === "Enter") {
          e.preventDefault()
          if (!finish()) return
          const cell = e.currentTarget.closest("td")!
          const row = cell.closest("tr")!
          const next = e.shiftKey
            ? row.previousElementSibling
            : row.nextElementSibling
          const input = next?.children[cell.cellIndex]?.querySelector("input")
          if (input)
            requestAnimationFrame(() => {
              input.focus()
              input.select()
            })
        }
      }}
    />
  )
}
