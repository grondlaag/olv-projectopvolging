import { ProjectFieldTable, type ChoiceKey } from "./project-field-table"
import {
  objectCatalog,
  objectKeys,
  relatedObjects,
  type ObjectKey,
} from "../../application/services/object-catalog"
import { useState, useMemo } from "react"
import { useAppStore } from "../../app/state/app-store"
import {
  type CustomFieldTarget,
  customFieldTypes,
  type CustomFieldDefinition,
  type CustomFieldEntity,
  type UUID,
} from "../../domain"
import {
  fieldsFor,
  fieldTypeLabels,
  saveField,
} from "../../application/services/customization-service"
import { Button } from "../../design-system/components"
import { CustomFieldRecordEditor } from "./custom-field-inputs"

const sections = Array.from(
  new Set(objectKeys.map((k) => objectCatalog[k].section)),
)
export function FieldSettings() {
  const [selected, select] = useState<ObjectKey>("projects")
  const item = objectCatalog[selected]
  const [editing, setEditing] = useState<CustomFieldDefinition>()
  const [choiceKey, selectChoice] = useState<ChoiceKey>()
  function change(key: ObjectKey) {
    if (key === selected) return
    if (
      (editing || choiceKey) &&
      !window.confirm("De veldbewerking sluiten zonder op te slaan?")
    )
      return
    setEditing(undefined)
    selectChoice(undefined)
    select(key)
  }
  return (
    <section
      className="settings-section object-catalog"
      aria-label="Objecten en velden"
    >
      <div className="settings-section__heading">
        <h2>Objecten en velden</h2>
        <select
          aria-label="Object"
          className="catalog-select"
          value={selected}
          onChange={(e) => change(e.target.value as ObjectKey)}
        >
          {sections.map((section) => (
            <optgroup key={section} label={section}>
              {objectKeys
                .filter((k) => objectCatalog[k].section === section)
                .map((k) => (
                  <option key={k} value={k}>
                    {objectCatalog[k].label}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
      </div>
      <div className="catalog-layout">
        <nav aria-label="Objecten" className="catalog-list">
          {sections.map((section) => (
            <div key={section}>
              <strong>{section}</strong>
              {objectKeys
                .filter((k) => objectCatalog[k].section === section)
                .map((k) => (
                  <button
                    type="button"
                    key={k}
                    aria-pressed={selected === k}
                    onClick={() => change(k)}
                  >
                    {objectCatalog[k].label}
                  </button>
                ))}
            </div>
          ))}
        </nav>
        <div className="catalog-main" key={selected}>
          <div className="catalog-intro">
            <h3>{item.label}</h3>
            <p>{item.hint}</p>
          </div>
          <div className="catalog-links">
            <span>Gerelateerd</span>
            {relatedObjects[selected].map((key) => (
              <button
                type="button"
                key={key}
                aria-label={"Bekijk kernvelden van " + objectCatalog[key].label}
                onClick={() => change(key)}
              >
                {objectCatalog[key].label}
              </button>
            ))}
          </div>
          <table
            className="catalog-table"
            aria-label={"Kernvelden voor " + item.label}
          >
            <thead>
              <tr>
                <th>Kernveld</th>
                <th>Bij aanmaak</th>
                <th>Gebruik</th>
              </tr>
            </thead>
            <tbody>
              {item.core.map(([key, name, source, note]) => (
                <tr key={key}>
                  <th scope="row">{name}</th>
                  <td data-input={source === "Invullen" || source === "Kiezen"}>
                    {source}
                  </td>
                  <td>{note}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {selected !== "projects" && Object.keys(item.extra).length > 0 && (
            <details className="catalog-extra">
              <summary>
                Aanvullende velden ({Object.keys(item.extra).length})
              </summary>
              <ul>
                {Object.entries(item.extra).map(([key, name]) => (
                  <li key={key}>{name}</li>
                ))}
              </ul>
            </details>
          )}
          {item.target && (
            <EditableFields
              choiceKey={choiceKey}
              selectChoice={selectChoice}
              entity={item.target}
              editing={editing}
              setEditing={setEditing}
            />
          )}
          <details className="catalog-system">
            <summary>Systeemgegevens</summary>
            <p>
              De app bewaart automatisch een uniek ID, de aanmaakdatum, de
              laatste wijziging en de archiefstatus. Waar bekend bewaart de app
              ook wie de wijziging deed.
            </p>
          </details>
        </div>
      </div>
    </section>
  )
}

function EditableFields({
  choiceKey,
  selectChoice,
  entity,
  editing,
  setEditing,
}: {
  choiceKey: ChoiceKey | undefined
  selectChoice: (key: ChoiceKey | undefined) => void
  entity: CustomFieldTarget
  editing: CustomFieldDefinition | undefined
  setEditing: (f: CustomFieldDefinition | undefined) => void
}) {
  const state = useAppStore((s) => s.session!.state)
  const [recordId, setRecordId] = useState("")
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")
  const fields = useMemo(
    () => fieldsFor(state.records, entity),
    [state.records, entity],
  )
  const groups = useMemo(() => {
    if (entity !== "groups" || !fields.length) return
    const chapters = fields.some((f) => f.entity !== "clusters")
      ? state.records.chapters.filter(
          (g) => g.audit.active && g.code !== "H-000",
        )
      : []
    const clusters = fields.some((f) => f.entity !== "chapters")
      ? state.records.clusters.filter((g) => g.audit.active)
      : []
    return { chapters, clusters, all: [...chapters, ...clusters] }
  }, [entity, fields, state.records])
  const storage: CustomFieldEntity =
    entity === "groups"
      ? state.indices.clusterById.has(recordId as UUID)
        ? "clusters"
        : "chapters"
      : entity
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
    <div className="catalog-custom">
      <div className="custom-fields-toolbar">
        <h4>{entity === "projects" ? "Projectvelden" : "Eigen velden"}</h4>
        {entity === "projects" && (
          <span className="pf-saved" role="status">
            {message}
          </span>
        )}
        {!editing && !choiceKey && (
          <Button
            onClick={() => {
              setMessage("")
              create()
            }}
          >
            + Eigen veld
          </Button>
        )}
      </div>
      {error ? <p role="alert">{error}</p> : null}
      {entity !== "projects" && message ? <p role="status">{message}</p> : null}
      {editing ? (
        <FieldEditor
          key={editing.id}
          field={editing}
          onSave={save}
          onArchive={
            entity === "projects" && fields.some((f) => f.id === editing.id)
              ? () => save({ ...editing, archived: true })
              : undefined
          }
          onCancel={() => {
            setEditing(undefined)
            setError("")
          }}
        />
      ) : null}
      {entity === "projects" ? (
        <ProjectFieldTable
          editing={!!editing}
          edit={setEditing}
          save={save}
          choiceKey={choiceKey}
          selectChoice={selectChoice}
          feedback={(text, isError) => {
            setMessage(isError ? "" : text)
            setError(isError ? text : "")
          }}
        />
      ) : (
        <div>
          {fields.map((field) => (
            <div className="custom-field-row" key={field.id}>
              <strong>
                {field.name}
                {groups &&
                  (field.entity === "chapters" ||
                    field.entity === "clusters") && (
                    <small
                      title={groups[field.entity]
                        .map((g) => g.code + " · " + g.title)
                        .join(", ")}
                    >
                      {" · Beperkt tot "}
                      {groups[field.entity].length}{" "}
                      {groups[field.entity].length === 1 ? "groep" : "groepen"}
                    </small>
                  )}
              </strong>
              <small>
                {fieldTypeLabels[field.type]}
                {field.required ? " · Verplicht" : ""}
                {field.archived ? " · Gearchiveerd" : ""}
              </small>
              <Button
                variant="tertiary"
                disabled={!!editing}
                onClick={() => {
                  setMessage("")
                  setEditing(field)
                  setError("")
                }}
              >
                Bewerken
              </Button>
              <Button
                variant="tertiary"
                disabled={!!editing}
                onClick={() => save({ ...field, archived: !field.archived })}
              >
                {field.archived ? "Herstellen" : "Archiveren"}
              </Button>
            </div>
          ))}
        </div>
      )}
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
              {(entity === "groups"
                ? (groups?.all ?? [])
                : state.records[entity]
              )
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
              entity={storage}
              recordId={recordId as UUID}
            />
          ) : null}
        </details>
      ) : null}
    </div>
  )
}

function FieldEditor({
  onArchive,
  field,
  onSave,
  onCancel,
}: {
  field: CustomFieldDefinition
  onArchive: (() => void) | undefined
  onSave: (field: CustomFieldDefinition) => void
  onCancel: () => void
}) {
  const project = field.entity === "projects"
  const [draft, setDraft] = useState(
    project && field.required ? { ...field, showInDetail: true } : field,
  )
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
                  .split(/\r?\n|\t/)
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
          autoFocus
          autoComplete="off"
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
      {!project && (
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
      )}
      <label>
        <span>
          <input
            type="checkbox"
            checked={draft.required}
            onChange={(e) =>
              setDraft({
                ...draft,
                required: e.target.checked,
                ...(project && e.target.checked ? { showInDetail: true } : {}),
              })
            }
          />{" "}
          {project
            ? "Verplicht in de projectfiche"
            : "Verplicht bij opslaan van eigen velden"}
        </span>
      </label>
      <label>
        <span>
          <input
            type="checkbox"
            disabled={project && draft.required}
            checked={draft.showInDetail}
            onChange={(e) =>
              setDraft({ ...draft, showInDetail: e.target.checked })
            }
          />{" "}
          {project
            ? "Tonen in projectfiche en dossierdetails"
            : "Tonen in dossierdetails"}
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
        {onArchive && (
          <Button variant="tertiary" onClick={onArchive}>
            Archiveren
          </Button>
        )}
        <Button variant="tertiary" onClick={onCancel}>
          Annuleren
        </Button>
      </div>
    </form>
  )
}
