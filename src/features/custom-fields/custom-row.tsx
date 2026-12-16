import { useState, type ReactNode, type HTMLAttributes } from "react"
import { saveField } from "../../application/services/customization-service"
import {
  emptyField,
  parseChoices,
  pasteFields,
} from "../../application/services/custom-field-table"
import type { NormalizedDomainState as State } from "../../application/services/domain-state"
import type {
  CustomFieldTarget,
  CustomFieldGroup,
  CustomFieldDefinition as Field,
} from "../../domain"
import { assignGroup } from "../../application/services/field-groups"
import { FieldTypes } from "./field-types"

type Props = {
  entity: CustomFieldTarget
  order: number
  field?: Field
  group?: CustomFieldGroup | undefined
  groups: CustomFieldGroup[]
  placement?: HTMLAttributes<HTMLDivElement>
  handle?: HTMLAttributes<HTMLSpanElement>
  arrows?: ReactNode
  onDelete?: () => void
  disabled: boolean
  apply: (fn: (s: State) => State) => void
  mark: (key: string, dirty: boolean) => void
}
export function CustomRow({
  entity,
  order,
  field,
  group,
  groups,
  placement,
  handle,
  arrows,
  onDelete,
  disabled,
  apply,
  mark,
}: Props) {
  const project = entity === "projects"
  const [blank, setBlank] = useState(() => emptyField(entity, order))
  const [draft, setDraft] = useState<Field>()
  const [options, setOptions] = useState<string>()
  const [extra, setExtra] = useState(false)
  const [error, setError] = useState("")
  const value = draft ?? field ?? blank
  const key = field?.id ?? "new." + group?.id
  const name =
    field?.name ?? (group ? "Nieuw veld · " + group.name : "Nieuw veld")
  const choices = options ?? value.options.join("\n")
  function update(patch: Partial<Field>) {
    setError("")
    setDraft({ ...value, ...patch })
    mark(key, true)
  }
  function reset() {
    mark(key, false)
    setError("")
    setDraft(undefined)
    setOptions(undefined)
    setExtra(false)
    if (!field) setBlank(emptyField(entity, order))
  }
  function commit(archive = false) {
    if (!draft && !archive) return true
    try {
      if (!value.name.trim()) throw Error("Vul een veldnaam in.")
      apply((s) =>
        saveField(s, {
          ...value,
          ...(!field && group ? { groupId: group.id } : {}),
          order: field?.order ?? order,
          archived: archive,
          showInDetail: value.showInDetail || value.required,
          options: value.type === "choice" ? parseChoices(choices) : [],
        }),
      )
      reset()
      return true
    } catch (e) {
      setError((e as Error).message)
      return false
    }
  }
  return (
    <div
      className="pf-row pf-own"
      {...placement}
      role="group"
      aria-label={name}
      data-new={!field}
      onBlur={(e) => {
        if (e.currentTarget.contains(e.relatedTarget)) return
        if (!field && !value.name.trim() && !value.description && !choices) {
          reset()
          return
        }
        if (draft) commit()
      }}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) return
        if (e.key === "Escape") {
          e.preventDefault()
          e.stopPropagation()
          reset()
        }
        if (
          e.key === "Enter" &&
          (e.target instanceof HTMLInputElement || e.ctrlKey || e.metaKey)
        ) {
          e.preventDefault()
          const row = e.currentTarget
          if (commit())
            requestAnimationFrame(() => {
              const next = field
                ? row.nextElementSibling?.querySelector<HTMLInputElement>(
                    ".pf-input",
                  )
                : row.querySelector<HTMLInputElement>(".pf-input")
              next?.focus()
              next?.select()
            })
        }
      }}
    >
      <div className="pf-name">
        <span aria-hidden="true" {...handle}>
          {field ? "⠿" : "＋"}
        </span>
        <input
          className="pf-input"
          aria-label={
            field
              ? "Veldnaam · " + name
              : group
                ? "Veldnaam · " + group.name
                : "Veldnaam"
          }
          placeholder="Veldnaam…"
          value={value.name}
          autoComplete="off"
          disabled={disabled}
          onChange={(e) => update({ name: e.target.value })}
          onPaste={(e) => {
            const text = e.clipboardData.getData("text/plain")
            if (!/[\r\n\t]/.test(text)) return
            e.preventDefault()
            if (field || draft) {
              setError(
                "Plak meerdere velden in een lege rij. Esc wist de bewerking.",
              )
              return
            }
            try {
              apply((s) => pasteFields(s, entity, text, group?.id))
              reset()
            } catch (err) {
              setError((err as Error).message)
            }
          }}
        />
        <button
          type="button"
          className="pf-more"
          disabled={disabled}
          title="Toelichting en veldbeheer"
          aria-label={"Details · " + name}
          aria-expanded={extra}
          onClick={() => setExtra(!extra)}
        >
          ···
        </button>
      </div>
      <FieldTypes
        value={value.type}
        disabled={disabled}
        onChange={(type) => {
          if (type !== value.type) update({ type })
          if (type === "choice") setExtra(true)
        }}
      />
      {(
        [
          ["showInDetail", "Fiche"],
          ["required", "Verplicht"],
          ["availableInPortfolio", "Portfolio"],
        ] as const
      )
        .slice(0, project ? 3 : 2)
        .map(([prop, label]) => (
          <label key={prop} className="pf-flag">
            <input
              type="checkbox"
              aria-label={label + " · " + name}
              checked={
                value[prop] || (prop === "showInDetail" && value.required)
              }
              disabled={disabled || (prop === "showInDetail" && value.required)}
              onChange={(e) => {
                const checked = e.currentTarget.checked
                const patch = {
                  [prop]: checked,
                  ...(prop === "required" && checked
                    ? { showInDetail: true }
                    : {}),
                }
                if (field && !draft) {
                  try {
                    apply((s) => saveField(s, { ...field, ...patch }))
                  } catch (err) {
                    setError((err as Error).message)
                  }
                } else update(patch)
              }}
            />
            <span>{label}</span>
          </label>
        ))}
      {field && !draft ? (
        arrows
      ) : (
        <span className="pf-move">
          <button
            disabled={disabled || !value.name.trim()}
            type="button"
            aria-label={
              field
                ? "Veld opslaan · " + name
                : group
                  ? "Veld opslaan · " + group.name
                  : "Veld opslaan"
            }
            title="Opslaan (Enter)"
            onClick={() => commit()}
          >
            ✓
          </button>
          <button
            disabled={disabled || !draft}
            type="button"
            aria-label={"Annuleren · " + name}
            title="Annuleren (Esc)"
            onClick={reset}
          >
            ×
          </button>
        </span>
      )}
      {field && field.entity !== entity && (
        <small className="pf-scope">
          Beperkt bereik · alleen beschikbaar in de bewerkbare cellen hieronder
        </small>
      )}
      {(extra || (draft && value.type === "choice")) && (
        <div className="pf-extra">
          {field && groups.length > 0 && (
            <label>
              Veldgroep
              <select
                aria-label={"Veldgroep · " + name}
                value={value.groupId ?? ""}
                disabled={disabled || !!draft}
                onChange={(e) => {
                  const selected = groups.find((g) => g.id === e.target.value)
                  try {
                    apply((s) => saveField(s, assignGroup(field, selected?.id)))
                  } catch (err) {
                    setError((err as Error).message)
                  }
                }}
              >
                <option value="">Zonder groep</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {value.type === "choice" && (
            <label>
              Keuzes · één per regel
              <textarea
                rows={3}
                disabled={disabled}
                value={choices}
                onChange={(e) => {
                  setOptions(e.target.value)
                  update({})
                }}
              />
            </label>
          )}
          <label>
            Toelichting
            <textarea
              rows={2}
              disabled={disabled}
              value={value.description}
              onChange={(e) => update({ description: e.target.value })}
            />
          </label>
          {field && (
            <button
              type="button"
              disabled={disabled}
              title="Bewaar bestaande waarden in het archief"
              onClick={() => commit(true)}
            >
              Archiveren
            </button>
          )}
          {field && onDelete && (
            <button
              className="pf-delete"
              type="button"
              disabled={disabled || !!draft}
              onClick={onDelete}
            >
              Verwijderen
            </button>
          )}
        </div>
      )}
      {error && <span role="alert">{error}</span>}
    </div>
  )
}
