import { useState } from "react"
import type { CustomFieldGroup, CustomFieldTarget } from "../../domain"
import type { NormalizedDomainState } from "../../application/services"
import {
  moveFieldGroup,
  saveFieldGroup,
  dissolveFieldGroup,
} from "../../application/services/field-groups"

type Props = {
  entity: CustomFieldTarget
  groups: CustomFieldGroup[]
  group?: CustomFieldGroup
  disabled: boolean
  apply: (fn: (s: NormalizedDomainState) => NormalizedDomainState) => void
  mark: (key: string, dirty: boolean) => void
}
export function GroupControls({
  entity,
  groups,
  group,
  disabled,
  apply,
  mark,
}: Props) {
  const [name, edit] = useState<string>()
  const [error, fail] = useState("")
  const key = "group." + (group?.id ?? "new")
  const index = groups.findIndex((g) => g.id === group?.id)
  function change(fn: Parameters<Props["apply"]>[0]) {
    try {
      apply(fn)
      cancel()
    } catch (error) {
      fail((error as Error).message)
    }
  }
  function cancel() {
    edit(undefined)
    mark(key, false)
    fail("")
  }
  function save() {
    if (name !== undefined)
      change((s) => saveFieldGroup(s, group?.entity ?? entity, name, group?.id))
  }
  return (
    <div className="pf-controls">
      {name === undefined ? (
        <>
          <button
            type="button"
            disabled={disabled}
            onClick={() => edit(group?.name ?? "")}
            aria-label={group ? "Hernoem " + group.name : "+ Veldgroep"}
          >
            {group ? "Hernoemen" : "+ Veldgroep"}
          </button>
          {group && (
            <>
              {(
                [
                  [-1, "omhoog", "↑"],
                  [1, "omlaag", "↓"],
                ] as const
              ).map(([step, label, arrow]) => {
                const target = groups[index + step]
                return (
                  <button
                    key={step}
                    type="button"
                    aria-label={"Veldgroep " + group.name + " " + label}
                    disabled={disabled || !target}
                    onClick={() =>
                      target &&
                      change((s) => moveFieldGroup(s, group.id, target.id))
                    }
                  >
                    {arrow}
                  </button>
                )
              })}
              <button
                type="button"
                disabled={disabled}
                aria-label={"Hef " + group.name + " op"}
                title="Groep opheffen en alle velden behouden"
                onClick={() => {
                  if (
                    window.confirm(
                      "Veldgroep ‘" +
                        group.name +
                        "’ opheffen? Alle velden en waarden blijven bewaard.",
                    )
                  )
                    change((s) => dissolveFieldGroup(s, group.id))
                }}
              >
                Opheffen
              </button>
            </>
          )}
        </>
      ) : (
        <>
          <input
            autoFocus
            autoComplete="off"
            disabled={disabled}
            aria-label="Naam veldgroep"
            placeholder="Naam veldgroep"
            maxLength={80}
            value={name}
            onChange={(e) => {
              mark(key, true)
              edit(e.target.value)
            }}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return
              if (e.key === "Enter" || e.key === "Escape") {
                e.preventDefault()
                e.stopPropagation()
                if (e.key === "Enter") save()
                else cancel()
              }
            }}
          />
          <button
            type="button"
            onClick={save}
            disabled={disabled || !name.trim()}
          >
            {group ? "Opslaan" : "Toevoegen"}
          </button>
          <button type="button" onClick={cancel}>
            Annuleren
          </button>
        </>
      )}
      {error && <span role="alert">{error}</span>}
    </div>
  )
}
