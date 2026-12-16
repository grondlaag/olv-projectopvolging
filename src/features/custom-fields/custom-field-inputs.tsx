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
  if (!fields.some((f) => !f.archived)) return null
  const inputs = fields
    .filter((f) => !f.archived)
    .map((field) => (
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
    ))
  if (inline) return <>{inputs}</>
  return (
    <FieldGroup
      scope={"own." + fields[0]?.entity}
      title="Eigen velden"
      count={inputs.length}
    >
      <div className="custom-fields">{inputs}</div>
    </FieldGroup>
  )
}

export function CustomFieldDetails({
  entity,
  recordId,
}: {
  entity: CustomFieldEntity
  recordId: UUID
}) {
  const state = useAppStore((s) => s.session?.state)
  if (!state) return null
  const record = state.records[entity].find((r) => r.id === recordId)
  const fields = fieldsFor(state.records, entity).filter(
    (f) =>
      f.showInDetail &&
      (!f.archived || record?.customFields?.[f.id] !== undefined),
  )
  if (!fields.length) return null
  return (
    <section className="custom-fields">
      <h3>Eigen velden</h3>
      <dl>
        {fields.map((f) => (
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
  if (!fields.some((f) => !f.archived)) return null
  return (
    <FieldGroup
      scope={"editor." + entity}
      title="Eigen velden"
      count={fields.filter((f) => !f.archived).length}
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
        <CustomFieldDetails entity={entity} recordId={recordId} />
        {error ? <p role="alert">{error}</p> : null}
        {message ? <p role="status">{message}</p> : null}
        <Button type="submit">Eigen velden opslaan</Button>
      </form>
    </FieldGroup>
  )
}
