import { createPortal } from "react-dom"
import { useLayoutEffect, useRef, useState, type ReactNode } from "react"
import { useAppStore } from "../../app/state/app-store"
import {
  fieldMode,
  fieldImpact,
  manageField,
} from "../../application/services/field-management"
import { configurable, type FieldEntity, type FieldMode } from "../../domain"
import {
  objectCatalog,
  type ObjectKey,
} from "../../application/services/object-catalog"
import {
  projectFields,
  setProjectFieldFlags,
} from "../../application/services/project-fields"

export function OptionalField({
  entity,
  name,
  children,
}: {
  entity: FieldEntity | "other"
  name: string
  children: ReactNode
}) {
  const hidden = useAppStore(
    (s) => s.session && fieldMode(s.session.state.records, entity, name),
  )
  return hidden ? null : children
}

export function NativeMenu({
  entity,
  field,
  name,
  disabled = false,
}: {
  entity: FieldEntity
  field: string
  name: string
  disabled?: boolean
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        className="native-more"
        disabled={disabled}
        title="Veld beheren"
        aria-label={"Details · " + name}
        onClick={() => setOpen(true)}
      >
        ···
      </button>
      {open && (
        <Management
          entity={entity}
          field={field}
          name={name}
          close={() => setOpen(false)}
        />
      )}
    </>
  )
}

function Management({
  entity,
  field,
  name,
  close,
}: {
  entity: FieldEntity
  field: string
  name: string
  close: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [confirm, ask] = useState(false)
  const [error, setError] = useState("")
  const records = useAppStore((s) => s.session!.state.records)
  const impact = fieldImpact(records, entity, field)
  const mode = fieldMode(records, entity, field)
  const project =
    entity === "projects"
      ? projectFields(records).find((f) => f.key === field)
      : undefined
  useLayoutEffect(() => {
    ref.current?.showModal()
  }, [])
  useLayoutEffect(() => {
    ref.current?.querySelector("button")?.focus()
  }, [confirm])
  function apply(action: FieldMode | "active") {
    const store = useAppStore.getState()
    try {
      store.replaceDomainState(
        manageField(store.session!.state, entity, field, action),
      )
      if (
        action === "removed" &&
        entity === "projects" &&
        Object.hasOwn(store.portfolioFilters, field)
      )
        store.setPortfolioFilters({ ...store.portfolioFilters, [field]: "" })
      ref.current?.close()
    } catch (e) {
      setError((e as Error).message)
    }
  }
  return createPortal(
    <dialog
      className="pf-confirm native-dialog"
      ref={ref}
      onClose={close}
      aria-labelledby="manage-native-name"
      aria-describedby="manage-native-impact"
    >
      <h3 id="manage-native-name">
        {confirm ? "Veld ‘" + name + "’ verwijderen?" : name}
      </h3>
      <p id="manage-native-impact">
        {impact.count}{" "}
        {impact.count === 1 ? "ingevulde waarde" : "ingevulde waarden"}
        {impact.views > 0 && " · " + impact.views + " opgeslagen weergave(n)"}
        {impact.planning > 0 &&
          " · " + impact.planning + " gekoppelde planningsregels"}
      </p>
      {confirm ? (
        <>
          <p>
            Weet je zeker dat je dit veld wilt verwijderen? Alle ingevulde
            waarden voor dit veld worden definitief verwijderd uit de fiches.
            Historiek blijft bewaard.
          </p>
          {impact.views > 0 && (
            <p>
              De kolom, filters en sortering op dit veld verdwijnen uit
              opgeslagen weergaven.
            </p>
          )}
          {field === "priority" && (
            <p>De interne prioriteit wordt teruggezet naar Normaal.</p>
          )}
        </>
      ) : (
        <>
          {project && !mode && (
            <fieldset>
              <legend>Bewerken</legend>
              {(
                [
                  ["showInDetail", "Fiche"],
                  ["required", "Verplicht"],
                  ["availableInPortfolio", "Portfolio"],
                ] as const
              ).map(([prop, label]) => (
                <label key={prop}>
                  <input
                    type="checkbox"
                    checked={project[prop]}
                    disabled={project.required && prop === "showInDetail"}
                    onChange={(e) => {
                      const store = useAppStore.getState()
                      try {
                        store.replaceDomainState(
                          setProjectFieldFlags(
                            store.session!.state,
                            project.key,
                            {
                              [prop]: e.target.checked,
                              ...(prop === "required" && e.target.checked
                                ? { showInDetail: true }
                                : {}),
                            },
                          ),
                        )
                        setError("")
                      } catch (e) {
                        setError((e as Error).message)
                      }
                    }}
                  />
                  {label}
                </label>
              ))}
            </fieldset>
          )}
          <p>
            {mode
              ? "Herstellen maakt dit veld opnieuw zichtbaar."
              : "Archiveren verbergt het veld in de fiche en bewaart de waarden."}
          </p>
          {impact.locked && (
            <p>
              Dit veld is ingevuld in definitief overleg en kan daarom alleen
              worden gearchiveerd.
            </p>
          )}
        </>
      )}
      {impact.planning > 0 && (
        <p>
          De afzonderlijke planningstaken, fasen en mijlpalen blijven behouden.
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      <div>
        <button type="button" onClick={() => ref.current?.close()}>
          {confirm ? "Annuleren" : "Sluiten"}
        </button>
        {!confirm && (
          <button
            type="button"
            onClick={() => apply(mode ? "active" : "archived")}
          >
            {mode ? "Herstellen" : "Archiveren"}
          </button>
        )}
        <button
          type="button"
          disabled={impact.locked}
          onClick={() => (confirm ? apply("removed") : ask(true))}
        >
          {confirm ? "Definitief verwijderen" : "Verwijderen"}
        </button>
      </div>
    </dialog>,
    document.body,
  )
}

const types: Record<string, string> = {
  email: "E-mail",
  organization: "Tekst",
  role: "Tekst",
  number: "Tekst",
  ownerActorId: "Actor",
  chairActorId: "Actor",
  reporterActorId: "Actor",
  deadline: "Datum",
  followUpDate: "Datum",
  description: "Lange tekst",
  context: "Lange tekst",
  priority: "Vaste keuzes",
}
export function ExtraList({
  entity,
  disabled,
}: {
  entity: ObjectKey
  disabled: boolean
}) {
  const records = useAppStore((s) => s.session!.state.records)
  const rows = Object.entries(objectCatalog[entity].extra).filter(
    ([key]) => configurable(entity, key) && !fieldMode(records, entity, key),
  )
  if (!rows.length) return null
  return (
    <div className="catalog-extra pf-native">
      {rows.map(
        ([key, name]) =>
          configurable(entity, key) && (
            <div key={key} className="pf-row" role="group" aria-label={name}>
              <span className="pf-name">
                {name}
                <NativeMenu
                  entity={entity}
                  name={name}
                  field={key}
                  disabled={disabled}
                />
              </span>
              <span className="pf-type">{types[key] ?? "Tekst"}</span>
              <label className="pf-flag">
                <input
                  type="checkbox"
                  checked
                  disabled={disabled}
                  aria-label={"Fiche · " + name}
                  title="Archiveren met behoud van gegevens"
                  onChange={() => {
                    const store = useAppStore.getState()
                    store.replaceDomainState(
                      manageField(
                        store.session!.state,
                        entity,
                        key,
                        "archived",
                      ),
                    )
                  }}
                />
                <span>Fiche</span>
              </label>
              <small title="Optioneel standaardveld">Optioneel</small>
              <small title="De plaats van dit standaardveld is vast">
                Vast
              </small>
            </div>
          ),
      )}
    </div>
  )
}

export function InactiveList({ entity }: { entity: ObjectKey }) {
  const records = useAppStore((s) => s.session!.state.records)
  const inactive = records.config[0]?.customization?.inactiveFields?.filter(
    (f) => f.entity === entity,
  )
  if (!inactive?.length) return null
  return (
    <details className="native-inactive">
      <summary>Inactieve standaardvelden ({inactive.length})</summary>
      {inactive.map(({ key, mode, entity }) => {
        const name = (objectCatalog[entity].extra as Record<string, string>)[
          key
        ]!
        return (
          <div key={key}>
            {name}
            <small>{mode === "archived" ? "Gearchiveerd" : "Verwijderd"}</small>
            <button
              type="button"
              onClick={() => {
                const s = useAppStore.getState()
                s.replaceDomainState(
                  manageField(s.session!.state, entity, key, "active"),
                )
              }}
            >
              {mode === "archived" ? "Herstellen" : "Leeg terugzetten"}
            </button>
            {mode === "archived" && (
              <NativeMenu entity={entity} name={name} field={key} />
            )}
          </div>
        )
      })}
    </details>
  )
}
