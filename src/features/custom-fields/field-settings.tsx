import { useState } from "react"
import { useAppStore } from "../../app/state/app-store"
import {
  customFieldEntities,
  customFieldTypes,
  type CustomFieldDefinition,
  type CustomFieldEntity,
  type UUID,
} from "../../domain"
import {
  entityLabels,
  fieldsFor,
  fieldTypeLabels,
  fixedFields,
  saveField,
} from "../../application/services/customization-service"
import { Button } from "../../design-system/components"
import { CustomFieldRecordEditor } from "./custom-field-inputs"

export function FieldSettings() {
  const state = useAppStore((s) => s.session!.state)
  const [entity, setEntity] = useState<CustomFieldEntity>("projects")
  const [editing, setEditing] = useState<CustomFieldDefinition>()
  const [recordId, setRecordId] = useState("")
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")
  const fields = fieldsFor(state.records, entity)
  function create(name = "") {
    setEditing({
      id: crypto.randomUUID() as UUID,
      entity,
      name,
      type: "text",
      description: "",
      required: false,
      showInDetail: true,
      availableInPortfolio: entity === "projects",
      options: [],
      order: fields.length,
      archived: false,
    })
    setError("")
  }
  function save(field: CustomFieldDefinition) {
    try {
      useAppStore
        .getState()
        .replaceDomainState(
          saveField(useAppStore.getState().session!.state, field),
        )
      setEditing(undefined)
      setError("")
      setMessage("Veldinstellingen opgeslagen in de sessie.")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Opslaan mislukt.")
    }
  }
  return (
    <section className="settings-section">
      <h2>Velden</h2>
      <p>
        Beheer vaste en eigen velden per entiteit. Velddefinities, waarden en
        portfolioweergaven reizen mee met het JSON-bestand.
      </p>
      <div className="custom-fields-toolbar">
        <label>
          Entiteit
          <select
            aria-label="Entiteit"
            value={entity}
            onChange={(e) => {
              setEntity(e.target.value as CustomFieldEntity)
              setEditing(undefined)
              setRecordId("")
              setError("")
            }}
          >
            {customFieldEntities.map((key) => (
              <option key={key} value={key}>
                {entityLabels[key]}
              </option>
            ))}
          </select>
        </label>
        <Button onClick={() => create()}>+ Eigen veld</Button>
        {entity === "projects" &&
        !fields.some(
          (f) => f.name.toLocaleLowerCase("nl") === "begrotingscode",
        ) ? (
          <Button variant="secondary" onClick={() => create("Begrotingscode")}>
            Begrotingscode toevoegen
          </Button>
        ) : null}
      </div>
      {error ? <p role="alert">{error}</p> : null}
      {message ? <p role="status">{message}</p> : null}
      {editing ? (
        <FieldEditor
          key={editing.id}
          field={editing}
          onSave={save}
          onCancel={() => {
            setEditing(undefined)
            setError("")
          }}
        />
      ) : null}
      <div>
        {fields.map((field) => (
          <div className="custom-field-row" key={field.id}>
            <strong>{field.name}</strong>
            <small>
              {fieldTypeLabels[field.type]}
              {field.required ? " · Verplicht" : ""}
              {field.archived ? " · Gearchiveerd" : ""}
            </small>
            <Button
              variant="tertiary"
              onClick={() => {
                setEditing(field)
                setError("")
              }}
            >
              Bewerken
            </Button>
            <Button
              variant="tertiary"
              onClick={() => save({ ...field, archived: !field.archived })}
            >
              {field.archived ? "Herstellen" : "Archiveren"}
            </Button>
          </div>
        ))}
      </div>
      <details>
        <summary>Vaste velden ({fixedFields[entity].length})</summary>
        <p>
          Deze velden volgen de domeinregels en kunnen hier niet worden
          gewijzigd.
        </p>
        {fixedFields[entity].map((name) => (
          <div className="custom-field-row" key={name}>
            <strong>{name}</strong>
            <small>Vast veld</small>
          </div>
        ))}
      </details>
      {fields.length ? (
        <details>
          <summary>Eigen waarden per record beheren</summary>
          <label>
            Record
            <select
              aria-label="Record"
              value={recordId}
              onChange={(e) => setRecordId(e.target.value)}
            >
              <option value="">Kies een record</option>
              {state.records[entity]
                .filter((r) => r.audit.active)
                .map((r) => (
                  <option value={r.id} key={r.id}>
                    {"displayName" in r
                      ? r.displayName
                      : `${"code" in r ? r.code + " · " : ""}${r.title}`}
                  </option>
                ))}
            </select>
          </label>
          {recordId ? (
            <CustomFieldRecordEditor
              key={`${entity}:${recordId}`}
              entity={entity}
              recordId={recordId as UUID}
            />
          ) : null}
        </details>
      ) : null}
    </section>
  )
}

function FieldEditor({
  field,
  onSave,
  onCancel,
}: {
  field: CustomFieldDefinition
  onSave: (field: CustomFieldDefinition) => void
  onCancel: () => void
}) {
  const [draft, setDraft] = useState(field)
  const [options, setOptions] = useState(field.options.join("\n"))
  return (
    <form
      className="custom-fields"
      onSubmit={(e) => {
        e.preventDefault()
        onSave({
          ...draft,
          options:
            draft.type === "choice"
              ? options
                  .split("\n")
                  .map((s) => s.trim())
                  .filter(Boolean)
              : [],
        })
      }}
    >
      <h3>Veldeigenschappen</h3>
      <label>
        Veldnaam
        <input
          value={draft.name}
          onChange={(e) => setDraft({ ...draft, name: e.target.value })}
        />
      </label>
      <label>
        Type
        <select
          aria-label="Type"
          value={draft.type}
          onChange={(e) =>
            setDraft({
              ...draft,
              type: e.target.value as CustomFieldDefinition["type"],
            })
          }
        >
          {customFieldTypes.map((type) => (
            <option key={type} value={type}>
              {fieldTypeLabels[type]}
            </option>
          ))}
        </select>
      </label>
      <label>
        Toelichting
        <textarea
          value={draft.description}
          onChange={(e) => setDraft({ ...draft, description: e.target.value })}
        />
      </label>
      {draft.type === "choice" ? (
        <label>
          Keuzemogelijkheden (één per regel)
          <textarea
            rows={5}
            value={options}
            onChange={(e) => setOptions(e.target.value)}
          />
        </label>
      ) : null}
      <label>
        Volgorde
        <input
          type="number"
          min="0"
          step="1"
          value={draft.order}
          onChange={(e) =>
            setDraft({ ...draft, order: Number(e.target.value) })
          }
        />
      </label>
      <label>
        <span>
          <input
            type="checkbox"
            checked={draft.required}
            onChange={(e) => setDraft({ ...draft, required: e.target.checked })}
          />{" "}
          Verplicht bij opslaan van eigen velden
        </span>
      </label>
      <label>
        <span>
          <input
            type="checkbox"
            checked={draft.showInDetail}
            onChange={(e) =>
              setDraft({ ...draft, showInDetail: e.target.checked })
            }
          />{" "}
          Tonen in dossierdetails
        </span>
      </label>
      {draft.entity === "projects" ? (
        <label>
          <span>
            <input
              type="checkbox"
              checked={draft.availableInPortfolio}
              onChange={(e) =>
                setDraft({ ...draft, availableInPortfolio: e.target.checked })
              }
            />{" "}
            Beschikbaar als portfoliokolom en filter
          </span>
        </label>
      ) : null}
      <p>
        Archiveren bewaart bestaande waarden. Een gebruikt type of gebruikte
        keuzemogelijkheid kan niet zomaar worden gewijzigd.
      </p>
      <div className="custom-fields-toolbar">
        <Button type="submit">Veld opslaan</Button>
        <Button variant="tertiary" onClick={onCancel}>
          Annuleren
        </Button>
      </div>
    </form>
  )
}
