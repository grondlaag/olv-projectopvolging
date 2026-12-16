import {
  fieldSections,
  fieldGroups,
} from "../../application/services/field-groups"
import { FieldGroup } from "./field-group"
import { useUnsavedFormGuard } from "../../design-system/patterns/use-unsaved-form-guard"
import { useState } from "react"
import type {
  CustomFieldDefinition,
  CustomFieldEntity,
  CustomFieldValues,
  UUID,
} from "../../domain"
import { useAppStore } from "../../app/state/app-store"
import {
  fieldsFor,
  saveCustomValues,
  valueLabel,
} from "../../application/services/customization-service"
import { Button } from "../../design-system/components"
import "./custom-fields.css"

export function CustomFieldInputs({
  fields,
  inline = false,
  values,
  onChange,
}: {
  inline?: boolean
  fields: readonly CustomFieldDefinition[]
  values: CustomFieldValues
  onChange: (values: CustomFieldValues) => void
}) {
  function change(field: CustomFieldDefinition, raw: string) {
    const next = { ...values }
    if (raw === "") delete next[field.id]
    else
      next[field.id] =
        field.type === "number"
          ? Number(raw)
          : field.type === "boolean"
            ? raw === "true"
            : raw
    onChange(next)
  }
  const groups = useAppStore(
    (s) => s.session?.state.records.config[0]?.customization?.fieldGroups,
  )
  const visible = fields.filter(
    (f) => !f.archived && (f.showInDetail || f.required),
  )
  if (!visible.length) return null
  const input = (field: CustomFieldDefinition) => (
    <label key={field.id}>
      <span>
        {field.name}
        {field.required ? " *" : ""}
      </span>
      {field.type === "choice" || field.type === "boolean" ? (
        <select
          aria-label={field.name}
          aria-required={field.required}
          value={String(values[field.id] ?? "")}
          onChange={(e) => change(field, e.target.value)}
        >
          <option value="">Niet ingevuld</option>
          {field.type === "boolean" ? (
            <>
              <option value="true">Ja</option>
              <option value="false">Nee</option>
            </>
          ) : (
            field.options.map((option) => (
              <option key={option}>{option}</option>
            ))
          )}
        </select>
      ) : (
        <input
          type={field.type === "text" ? "text" : field.type}
          step={field.type === "number" ? "any" : undefined}
          aria-label={field.name}
          aria-required={field.required}
          value={String(values[field.id] ?? "")}
          onChange={(e) => change(field, e.target.value)}
        />
      )}
      {field.description ? <small>{field.description}</small> : null}
    </label>
  )
  const grouped = visible.some((f) => f.groupId)
  if (inline && !grouped) return <>{visible.map(input)}</>
  return (
    <>
      {fieldSections(groups ?? [], visible).map(
        ({ group, fields: rows }) =>
          rows.length > 0 && (
            <FieldGroup
              key={group?.id ?? "default"}
              scope={"own." + (group?.id ?? visible[0]?.entity)}
              title={group?.name ?? (grouped ? "Zonder groep" : "Eigen velden")}
              count={rows.length}
              invalid={rows.some(
                (f) =>
                  f.required &&
                  (!Object.hasOwn(values, f.id) || values[f.id] === ""),
              )}
            >
              <div className="custom-fields">{rows.map(input)}</div>
            </FieldGroup>
          ),
      )}
    </>
  )
}

export function CustomFieldDetails({
  entity,
  recordId,
  archivedOnly = false,
}: {
  archivedOnly?: boolean
  entity: CustomFieldEntity
  recordId: UUID
}) {
  const state = useAppStore((s) => s.session?.state)
  if (!state) return null
  const record = state.records[entity].find((r) => r.id === recordId)
  const fields = fieldsFor(state.records, entity).filter(
    (f) =>
      (!archivedOnly || f.archived) &&
      f.showInDetail &&
      (!f.archived || record?.customFields?.[f.id] !== undefined),
  )
  if (!fields.length) return null
  return (
    <>
      {fieldSections(fieldGroups(state.records, entity), fields).map(
        ({ group, fields: rows }) =>
          rows.length > 0 && (
            <section className="custom-fields" key={group?.id ?? "default"}>
              <h3>
                {group?.name ??
                  (fields.some((f) => f.groupId)
                    ? "Zonder groep"
                    : archivedOnly
                      ? "Archief"
                      : "Eigen velden")}
              </h3>
              <dl>
                {rows.map((f) => (
                  <div key={f.id}>
                    <dt>
                      {f.name}
                      {f.archived ? " (gearchiveerd)" : ""}
                    </dt>
                    <dd>{valueLabel(record?.customFields?.[f.id])}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ),
      )}
    </>
  )
}

export function CustomFieldRecordEditor({
  entity,
  recordId,
}: {
  entity: CustomFieldEntity
  recordId: UUID
}) {
  const state = useAppStore((s) => s.session!.state)
  const record = state.records[entity].find((r) => r.id === recordId)
  const [values, setValues] = useState<CustomFieldValues>(
    record?.customFields ?? {},
  )
  const [changed, change] = useState(false)
  useUnsavedFormGuard(changed)
  const [message, setMessage] = useState("")
  const [error, setError] = useState("")
  const fields = fieldsFor(state.records, entity)
  if (!fields.some((f) => !f.archived && (f.showInDetail || f.required)))
    return (
      <CustomFieldDetails archivedOnly entity={entity} recordId={recordId} />
    )
  return (
    <FieldGroup
      scope={"editor." + entity}
      title="Eigen velden"
      count={
        fields.filter((f) => !f.archived && (f.showInDetail || f.required))
          .length
      }
    >
      <form
        className="custom-fields"
        data-dirty={changed}
        onSubmit={(e) => {
          e.preventDefault()
          try {
            const current = useAppStore.getState().session!.state
            useAppStore
              .getState()
              .replaceDomainState(
                saveCustomValues(current, entity, recordId, values),
              )
            setError("")
            change(false)
            setMessage(
              "Eigen velden opgeslagen in de sessie. Download het bestand om ze mee te nemen.",
            )
          } catch (err) {
            setError(err instanceof Error ? err.message : "Opslaan mislukt.")
          }
        }}
      >
        <CustomFieldInputs
          inline
          fields={fields}
          values={values}
          onChange={(next) => {
            change(true)
            setValues(next)
            setMessage("")
          }}
        />
        <CustomFieldDetails archivedOnly entity={entity} recordId={recordId} />
        {error ? <p role="alert">{error}</p> : null}
        {message ? <p role="status">{message}</p> : null}
        <Button type="submit">Eigen velden opslaan</Button>
      </form>
    </FieldGroup>
  )
}
