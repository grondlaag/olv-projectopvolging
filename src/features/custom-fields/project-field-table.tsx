import { Fragment, useMemo, useState } from "react"
import { useAppStore } from "../../app/state/app-store"
import { Button } from "../../design-system/components"
import type { CustomFieldDefinition, projectChoiceKeys } from "../../domain"
import {
  archivedProjectChoices,
  hasChoices,
  moveProjectField,
  projectFields,
  setProjectChoices,
  setProjectFieldFlags,
  type ProjectField,
} from "../../application/services/project-fields"
import type { NormalizedDomainState } from "../../application/services"
import "./project-field-table.css"

export type ChoiceKey = (typeof projectChoiceKeys)[number]
type Change = (state: NormalizedDomainState) => NormalizedDomainState
const flags = [
  ["showInDetail", "Fiche"],
  ["required", "Verplicht"],
  ["availableInPortfolio", "Portfolio"],
] as const
export function ProjectFieldTable({
  editing,
  edit,
  choiceKey,
  selectChoice,
  save,
  feedback,
}: {
  editing: boolean
  edit: (field: CustomFieldDefinition) => void
  choiceKey: ChoiceKey | undefined
  selectChoice: (key: ChoiceKey | undefined) => void
  save: (field: CustomFieldDefinition) => void
  feedback: (message: string, error?: boolean) => void
}) {
  const records = useAppStore((s) => s.session!.state.records)
  const { fields, archived } = useMemo(() => {
    const list = projectFields(records)
    return {
      fields: list.filter((f) => !f.custom?.archived),
      archived: list.flatMap((f) => (f.custom?.archived ? [f.custom] : [])),
    }
  }, [records])
  const [drag, setDrag] = useState<ProjectField["key"]>()
  const [over, setOver] = useState<ProjectField["key"]>()
  const busy = editing || !!choiceKey
  function change(fn: Change) {
    try {
      const store = useAppStore.getState()
      store.replaceDomainState(fn(store.session!.state))
      feedback("Veldinstellingen opgeslagen in de sessie.")
    } catch (e) {
      feedback(e instanceof Error ? e.message : "Wijziging mislukt.", true)
    }
  }
  function move(from: ProjectField["key"], to: ProjectField["key"]) {
    if (from !== to) change((s) => moveProjectField(s, from, to))
  }
  return (
    <>
      <p className="pf-help">
        Versleep velden om de fiche te ordenen. Klik op een onderstreept type om
        keuzes of eigenschappen te bewerken. Portfolio bepaalt welke kolommen en
        filters beschikbaar zijn.
      </p>
      <div className="pf-table" role="group" aria-label="Projectvelden">
        <div className="pf-head pf-row" aria-hidden="true">
          <span>Veld</span>
          <span>Type</span>
          {flags.map(([, label]) => (
            <span key={label}>{label}</span>
          ))}
          <span>Volgorde</span>
        </div>
        {fields.map((field, i) => {
          const { key, name, custom, native } = field
          const canEdit = custom || (native && hasChoices(native))
          const open = () => {
            feedback("")
            if (custom) edit(custom)
            else if (native && hasChoices(native)) selectChoice(native)
          }
          return (
            <Fragment key={key}>
              <div
                className="pf-row"
                role="group"
                aria-label={name}
                data-position={
                  over === key && drag && drag !== key
                    ? i > fields.findIndex((f) => f.key === drag)
                      ? "after"
                      : "before"
                    : undefined
                }
                data-expanded={key === choiceKey}
                onDragOver={(e) => {
                  if (drag) {
                    e.preventDefault()
                    setOver(key)
                  }
                }}
                onDrop={(e) => {
                  if (drag) {
                    e.preventDefault()
                    move(drag, key)
                  }
                  setDrag(undefined)
                  setOver(undefined)
                }}
              >
                <span
                  className="pf-name"
                  draggable={!busy}
                  title="Versleep om te verplaatsen"
                  onDragStart={(e) => {
                    e.dataTransfer.setData("text/plain", key)
                    e.dataTransfer.effectAllowed = "move"
                    setDrag(key)
                  }}
                  onDragEnd={() => {
                    setDrag(undefined)
                    setOver(undefined)
                  }}
                >
                  <span aria-hidden="true">⠿</span>
                  {name}
                </span>
                {canEdit ? (
                  <button
                    type="button"
                    className="pf-edit"
                    disabled={busy}
                    onClick={open}
                    aria-label={(custom ? "Bewerk " : "Keuzes voor ") + name}
                  >
                    {field.typeName}
                    {field.options.length
                      ? " (" + field.options.length + ")"
                      : ""}{" "}
                    <span aria-hidden="true">⌄</span>
                  </button>
                ) : (
                  <span className="pf-type">{field.typeName}</span>
                )}
                {flags.map(([prop, label]) => (
                  <label key={prop} className="pf-flag">
                    <input
                      type="checkbox"
                      aria-label={label + " · " + name}
                      checked={field[prop]}
                      disabled={
                        busy || (prop === "showInDetail" && field.required)
                      }
                      onChange={(e) => {
                        const checked = e.currentTarget.checked
                        change((s) =>
                          setProjectFieldFlags(s, key, {
                            [prop]: checked,
                            ...(prop === "required" && checked
                              ? { showInDetail: true }
                              : {}),
                          }),
                        )
                      }}
                    />
                    <span>{label}</span>
                  </label>
                ))}
                <span className="pf-move">
                  <button
                    disabled={busy || i === 0}
                    type="button"
                    aria-label={name + " omhoog"}
                    onClick={() => move(key, fields[i - 1]!.key)}
                  >
                    ↑
                  </button>
                  <button
                    disabled={busy || i === fields.length - 1}
                    type="button"
                    aria-label={name + " omlaag"}
                    onClick={() => move(key, fields[i + 1]!.key)}
                  >
                    ↓
                  </button>
                </span>
              </div>
              {choiceKey && key === choiceKey && (
                <ChoiceEditor
                  field={field}
                  archived={archivedProjectChoices(records, choiceKey)}
                  onCancel={() => selectChoice(undefined)}
                  onSave={(options, strict) => {
                    const store = useAppStore.getState()
                    store.replaceDomainState(
                      setProjectChoices(
                        store.session!.state,
                        choiceKey,
                        options,
                        strict,
                      ),
                    )
                    selectChoice(undefined)
                    feedback("Keuzes opgeslagen in de sessie.")
                  }}
                />
              )}
            </Fragment>
          )
        })}
      </div>
      {archived.length > 0 && (
        <details>
          <summary>Gearchiveerde velden ({archived.length})</summary>
          {archived.map((f) => (
            <div className="custom-field-row" key={f.id}>
              <strong>{f.name}</strong>
              <Button
                disabled={busy}
                variant="tertiary"
                onClick={() => save({ ...f, archived: false })}
              >
                Herstellen
              </Button>
            </div>
          ))}
        </details>
      )}
      <details className="catalog-system">
        <summary>Automatisch bijgewerkte velden</summary>
        <p>
          De planningsstatus volgt uit de planning. De actuele stand komt uit
          het journaal.
        </p>
      </details>
    </>
  )
}

function ChoiceEditor({
  field,
  archived,
  onSave,
  onCancel,
}: {
  field: ProjectField
  archived: string[]
  onSave: (labels: string[], strict: boolean) => void
  onCancel: () => void
}) {
  const [value, setValue] = useState(field.options.join("\n"))
  const [strict, setStrict] = useState(field.strict)
  const pending = value.split(/\r?\n|\t/).map((x) => x.trim())
  const inactive = [...new Set(archived)].filter(
    (label) => !pending.includes(label),
  )
  const [error, setError] = useState("")
  return (
    <form
      className="pf-options"
      onSubmit={(e) => {
        e.preventDefault()
        try {
          onSave(value.split(/\r?\n|\t/), strict)
        } catch (e) {
          setError(e instanceof Error ? e.message : "Opslaan mislukt.")
        }
      }}
    >
      <label>
        {field.name} · één keuze per regel
        <textarea
          rows={4}
          autoFocus
          aria-label={"Keuzes " + field.name}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Typ of plak een kolom uit Excel"
        />
      </label>
      <div>
        <label>
          <input
            type="checkbox"
            checked={strict}
            onChange={(e) => setStrict(e.target.checked)}
          />{" "}
          Alleen waarden uit de lijst
        </label>
        <p>
          {strict
            ? "Bestaande afwijkende waarden blijven behouden."
            : "Je kunt ook vrije tekst invoeren. Laat de lijst leeg voor tekst zonder suggesties."}
        </p>
        {inactive.length > 0 && (
          <details>
            <summary>Gearchiveerde keuzes ({inactive.length})</summary>
            {inactive.map((label) => (
              <button
                type="button"
                className="pf-restore"
                key={label}
                onClick={() =>
                  setValue([...pending.filter(Boolean), label].join("\n"))
                }
              >
                Herstel {label}
              </button>
            ))}
          </details>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="custom-fields-toolbar">
          <Button type="submit">Keuzes opslaan</Button>
          <Button variant="tertiary" onClick={onCancel}>
            Annuleren
          </Button>
        </div>
      </div>
    </form>
  )
}
