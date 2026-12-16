import { GroupControls } from "./group-controls"
import {
  fieldGroups,
  fieldSections,
  assignGroup,
} from "../../application/services/field-groups"
import { NativeMenu, ExtraList, InactiveList } from "./native-fields"
import { objectCatalog } from "../../application/services/object-catalog"
import { configurable } from "../../domain"
import { fieldMode } from "../../application/services/field-management"
import { FieldGroup } from "./field-group"
import {
  deleteCustomField,
  fieldUsage,
  fieldsFor,
  saveField,
} from "../../application/services/customization-service"
import {
  moveCustomField,
  nextOrder,
} from "../../application/services/custom-field-table"
import { CustomRow } from "./custom-row"
import { FieldValuesTable } from "./field-values-table"
import { Fragment, useLayoutEffect, useMemo, useState, useRef } from "react"
import { useAppStore } from "../../app/state/app-store"
import { Button } from "../../design-system/components"
import type {
  CustomFieldDefinition,
  CustomFieldTarget,
  projectChoiceKeys,
} from "../../domain"
import {
  archivedProjectChoices,
  customFieldRow,
  hasChoices,
  moveProjectField,
  projectFields,
  setProjectChoices,
  renameProjectChoice,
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
export function FieldTable({
  choiceKey,
  selectChoice,
  entity,
  mark,
}: {
  choiceKey: ChoiceKey | undefined
  selectChoice: (key: ChoiceKey | undefined) => void
  entity: CustomFieldTarget
  mark: (key: string, dirty: boolean) => void
}) {
  const records = useAppStore((s) => s.session!.state.records)
  const project = entity === "projects"
  const title = project ? "Projectvelden" : "Eigen velden"
  const dialog = useRef<HTMLDialogElement>(null)
  const [target, setTarget] = useState<CustomFieldDefinition>()
  const count = target ? fieldUsage(records, target) : 0
  useLayoutEffect(() => {
    if (target) dialog.current?.showModal()
  }, [target])
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")
  function feedback(text: string, isError = false) {
    setError(isError ? text : "")
    setMessage(isError ? "" : text)
  }
  const { fields, archived, customFields, order } = useMemo(() => {
    const own = fieldsFor(records, entity)
    const list = project ? projectFields(records) : own.map(customFieldRow)
    return {
      fields: list.filter(
        (f) => !f.custom?.archived && !fieldMode(records, entity, f.key),
      ),
      archived: own.filter((f) => f.archived),
      customFields: own.filter((f) => !f.archived),
      order: nextOrder(own),
    }
  }, [records, entity, project])
  const [drag, setDrag] = useState<ProjectField["key"]>()
  const [over, setOver] = useState<ProjectField["key"] | "ungrouped">()
  const nativeCount =
    project || entity === "chapters" || entity === "clusters"
      ? 0
      : Object.keys(objectCatalog[entity].extra).filter(
          (key) =>
            configurable(entity, key) && !fieldMode(records, entity, key),
        ).length
  const groups = fieldGroups(records, entity)
  const grouped = groups.length > 0
  const sections = fieldSections(groups, customFields)
  const busy = !!choiceKey
  const controls = { entity, groups, disabled: busy, apply, mark }
  const dragging = fields.find((f) => f.key === drag)?.custom
  function apply(fn: Change) {
    const store = useAppStore.getState()
    store.replaceDomainState(fn(store.session!.state))
    feedback("Veldinstellingen opgeslagen in de sessie.")
  }
  function change(fn: Change) {
    try {
      apply(fn)
    } catch (e) {
      feedback(e instanceof Error ? e.message : "Wijziging mislukt.", true)
    }
  }
  function move(from: ProjectField["key"], to: ProjectField["key"]) {
    if (from === to) return
    const a = fields.find((f) => f.key === from)?.custom,
      b = fields.find((f) => f.key === to)?.custom
    if (grouped && !!a !== !!b) return
    change((s) => {
      const next = project
        ? moveProjectField(s, from, to)
        : moveCustomField(s, entity, from, to)
      if (!a || !b || a.groupId === b.groupId) return next
      const moved = fieldsFor(next.records, entity).find((f) => f.id === a.id)!
      return saveField(next, assignGroup(moved, b.groupId))
    })
  }
  function renderRow(field: ProjectField, i: number, fields: ProjectField[]) {
    const { key, name, custom, native } = field
    const canEdit = native && hasChoices(native)
    const open = () => {
      feedback("")
      if (native && hasChoices(native)) selectChoice(native)
    }
    const placement = {
      "data-position":
        over === key && drag && drag !== key
          ? i > fields.findIndex((f) => f.key === drag)
            ? "after"
            : "before"
          : undefined,
      onDragOver: (e: React.DragEvent) => {
        if (drag && (!grouped || !!custom === !!dragging)) {
          e.preventDefault()
          setOver(key)
        }
      },
      onDrop: (e: React.DragEvent) => {
        if (drag && (!grouped || !!custom === !!dragging)) {
          e.preventDefault()
          move(drag, key)
        }
        setDrag(undefined)
        setOver(undefined)
      },
    }
    const handle = {
      draggable: !busy,
      title: "Versleep om te verplaatsen",
      onDragStart: (e: React.DragEvent) => {
        e.dataTransfer.setData("text/plain", key)
        e.dataTransfer.effectAllowed = "move"
        setDrag(key)
      },
      onDragEnd: () => {
        setDrag(undefined)
        setOver(undefined)
      },
    }
    const arrows = (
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
    )
    if (custom)
      return (
        <CustomRow
          key={key}
          entity={entity}
          order={order}
          groups={groups}
          field={custom}
          onDelete={() => setTarget(custom)}
          placement={placement}
          handle={handle}
          arrows={arrows}
          disabled={busy}
          apply={apply}
          mark={mark}
        />
      )
    return (
      <Fragment key={key}>
        <div
          className="pf-row"
          role="group"
          aria-label={name}
          data-expanded={key === choiceKey}
          {...placement}
        >
          <span className="pf-name" {...handle}>
            <span aria-hidden="true">⠿</span>
            {name}
            <NativeMenu
              entity="projects"
              field={key}
              name={name}
              disabled={busy}
            />{" "}
          </span>
          {canEdit ? (
            <button
              type="button"
              className="pf-edit"
              disabled={busy}
              onClick={open}
              aria-label={"Keuzes voor " + name}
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
                disabled={busy || (prop === "showInDetail" && field.required)}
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
          {arrows}
        </div>
        {choiceKey && key === choiceKey && (
          <ChoiceEditor
            field={field}
            archived={archivedProjectChoices(records, choiceKey)}
            onCancel={() => selectChoice(undefined)}
            onRename={(before, after) => {
              apply((s) => renameProjectChoice(s, choiceKey, before, after))
              selectChoice(undefined)
              feedback(
                "Keuze bijgewerkt in de lijst, projecten en opgeslagen filters.",
              )
            }}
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
  }
  return (
    <div className="catalog-custom">
      <dialog
        className="pf-confirm"
        ref={dialog}
        aria-labelledby="delete-field-title"
        aria-describedby="delete-field-impact"
        onClose={() => setTarget(undefined)}
      >
        <h3 id="delete-field-title">Veld ‘{target?.name}’ verwijderen?</h3>
        <p id="delete-field-impact">
          Weet je zeker dat je dit veld wilt verwijderen? Alle ingevulde waarden
          voor dit veld worden definitief verwijderd uit deze gegevensset.
        </p>
        <p>
          <strong>
            {count} {count === 1 ? "ingevulde waarde" : "ingevulde waarden"}
          </strong>
          {target?.entity === "projects" &&
            " · Het veld verdwijnt ook uit opgeslagen portfolioweergaven."}
        </p>
        <div>
          <Button variant="tertiary" onClick={() => dialog.current?.close()}>
            Annuleren
          </Button>
          <button
            type="button"
            disabled={!target}
            onClick={() => {
              if (!target) return
              try {
                apply((s) => deleteCustomField(s, target.id))
                mark(target.id, false)
                feedback("Veld ‘" + target.name + "’ verwijderd.")
              } catch (e) {
                feedback(
                  e instanceof Error ? e.message : "Verwijderen mislukt.",
                  true,
                )
              }
              dialog.current?.close()
            }}
          >
            Definitief verwijderen
          </button>
        </div>
      </dialog>
      <FieldGroup
        scope={"settings." + entity}
        title="Eigen velden"
        count={fields.length + nativeCount}
      >
        <div className="custom-fields-toolbar">
          <details className="pf-help">
            <summary>Invoer en volgorde</summary>
            <p>
              Typ in de lege rij of plak uit Excel (naam, type, keuzes,
              toelichting). Enter gaat naar de volgende rij. Versleep rijen om
              ze te ordenen. Sleep een eigen veld naar een groepsnaam of kies de
              veldgroep via ···.
              {project &&
                " Portfolio bepaalt welke kolommen en filters beschikbaar zijn."}
            </p>
          </details>
          <span className="pf-saved" role="status">
            {message}
          </span>
          <GroupControls {...controls} />
        </div>
        {error && <p role="alert">{error}</p>}
        <div
          className="pf-table"
          data-project={project}
          role="group"
          aria-label={title}
        >
          <div className="pf-head pf-row" aria-hidden="true">
            <span>Veld</span>
            <span>Type</span>
            {flags.slice(0, project ? 3 : 2).map(([, label]) => (
              <span key={label}>{label}</span>
            ))}
            <span>Volgorde</span>
          </div>
          {project
            ? (grouped ? fields.filter((f) => f.native) : fields).map(renderRow)
            : entity !== "chapters" &&
              entity !== "clusters" && (
                <ExtraList entity={entity} disabled={busy} />
              )}
          {sections.map(({ group, fields: own }) => (
            <Fragment key={group?.id ?? "ungrouped"}>
              {grouped && (
                <div
                  className="pf-group-title"
                  data-over={dragging && over === (group?.id ?? "ungrouped")}
                  onDragOver={(e) => {
                    if (dragging) {
                      e.preventDefault()
                      setOver(group?.id ?? "ungrouped")
                    }
                  }}
                  onDrop={(e) => {
                    if (dragging) {
                      e.preventDefault()
                      change((s) =>
                        saveField(s, assignGroup(dragging, group?.id)),
                      )
                      setDrag(undefined)
                      setOver(undefined)
                    }
                  }}
                >
                  <strong>
                    {group?.name ?? "Zonder groep"} <small>{own.length}</small>
                  </strong>
                  {group && <GroupControls {...controls} group={group} />}
                </div>
              )}
              {(!project || grouped) && own.map(customFieldRow).map(renderRow)}
              <CustomRow {...controls} group={group} order={order} />
            </Fragment>
          ))}
        </div>
        {entity !== "chapters" && entity !== "clusters" && (
          <InactiveList entity={entity} />
        )}
        {archived.length > 0 && (
          <details>
            <summary>Gearchiveerde velden ({archived.length})</summary>
            {archived.map((f) => (
              <div className="custom-field-row" key={f.id}>
                <strong>{f.name}</strong>
                <Button
                  disabled={busy}
                  variant="tertiary"
                  onClick={() =>
                    change((s) => saveField(s, { ...f, archived: false }))
                  }
                >
                  Herstellen
                </Button>
                <button
                  className="pf-delete"
                  type="button"
                  disabled={busy}
                  onClick={() => setTarget(f)}
                >
                  Verwijderen
                </button>
              </div>
            ))}
          </details>
        )}
        {customFields.length > 0 && (
          <FieldGroup
            scope={"settings." + entity}
            title="Waarden"
            count={customFields.length}
          >
            <FieldValuesTable
              entity={entity}
              fields={customFields}
              mark={mark}
            />
          </FieldGroup>
        )}
      </FieldGroup>
    </div>
  )
}

function ChoiceEditor({
  field,
  archived,
  onSave,
  onRename,
  onCancel,
}: {
  field: ProjectField
  archived: string[]
  onRename: (before: string, after: string) => void
  onSave: (labels: string[], strict: boolean) => void
  onCancel: () => void
}) {
  const [value, setValue] = useState(field.options.join("\n"))
  const [rename, setRename] = useState(false)
  const [before, select] = useState(field.options[0] ?? "")
  const [after, setAfter] = useState("")
  const records = useAppStore((s) => s.session!.state.records)
  const [strict, setStrict] = useState(field.strict)
  const pending = value.split(/\r?\n|\t/).map((x) => x.trim())
  const inactive = [...new Set(archived)].filter(
    (label) => !pending.includes(label),
  )
  const [error, setError] = useState("")
  if (rename && field.native) {
    const key = field.native
    const count = records.projects.filter((p) => p[key] === before).length
    return (
      <form
        className="pf-options"
        onSubmit={(e) => {
          e.preventDefault()
          try {
            onRename(before, after)
          } catch (err) {
            setError((err as Error).message)
          }
        }}
      >
        <label>
          Huidige keuze
          <select
            value={before}
            onChange={(e) => {
              select(e.target.value)
              setError("")
            }}
          >
            {field.options.map((label) => (
              <option key={label}>{label}</option>
            ))}
          </select>
        </label>
        <div>
          <label>
            Nieuwe naam
            <input
              autoFocus
              autoComplete="off"
              value={after}
              onChange={(e) => setAfter(e.target.value)}
            />
          </label>
          <p>
            Wijzigt ook dezelfde waarde in {count}{" "}
            {count === 1 ? "project" : "projecten"} en in opgeslagen filters
            voor {field.name}.
          </p>
          {error && <p role="alert">{error}</p>}
          <div className="custom-fields-toolbar">
            <Button
              type="submit"
              disabled={!after.trim() || after.trim() === before}
            >
              Keuze hernoemen
            </Button>
            <Button
              variant="tertiary"
              onClick={() => {
                setRename(false)
                setError("")
              }}
            >
              Terug
            </Button>
          </div>
        </div>
      </form>
    )
  }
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
        {field.options.length > 0 && (
          <Button
            variant="tertiary"
            disabled={
              value !== field.options.join("\n") || strict !== field.strict
            }
            onClick={() => {
              setRename(true)
              setError("")
            }}
          >
            Hernoemen in bestaande projecten…
          </Button>
        )}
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
