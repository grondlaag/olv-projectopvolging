import { useAppStore } from "../../app/state/app-store"
import { ExtraList, InactiveList } from "./native-fields"
import { FieldGroup } from "./field-group"
import { FieldTable, type ChoiceKey } from "./project-field-table"
import {
  objectCatalog,
  type ObjectKey,
} from "../../application/services/object-catalog"
import { useState } from "react"

export function FieldSettings({
  keys,
  pending,
}: {
  keys: readonly ObjectKey[]
  pending: React.RefObject<Set<string>>
}) {
  const [selected, select] = useState<ObjectKey>(keys[0]!)
  const inactive = useAppStore(
    (s) => s.session?.state.records.config[0]?.customization?.inactiveFields,
  )
  const item = objectCatalog[selected]
  const [choiceKey, choose] = useState<ChoiceKey>()
  function selectChoice(key: ChoiceKey | undefined) {
    if (key) pending.current.add("choice")
    else pending.current.delete("choice")
    choose(key)
  }
  function change(key: ObjectKey) {
    if (key === selected) return
    if (
      (pending.current.size || choiceKey) &&
      !window.confirm("De veldbewerking sluiten zonder op te slaan?")
    )
      return
    pending.current.clear()
    selectChoice(undefined)
    select(key)
  }
  return (
    <section
      className="settings-section object-catalog"
      aria-label="Objecten en velden"
    >
      <div className="settings-section__heading">
        <h2>
          {item.target ? "Velden · " : "Gegevens · "}
          {item.label}
        </h2>
        {keys.length > 1 && (
          <select
            aria-label="Object"
            className="catalog-select"
            value={selected}
            onChange={(e) => change(e.target.value as ObjectKey)}
          >
            {keys.map((k) => (
              <option key={k} value={k}>
                {objectCatalog[k].label}
              </option>
            ))}
          </select>
        )}
      </div>
      <div className={keys.length > 1 ? "catalog-layout" : "catalog-single"}>
        {keys.length > 1 && (
          <nav aria-label="Objecten" className="catalog-list">
            {keys.map((k) => (
              <button
                type="button"
                key={k}
                aria-pressed={selected === k}
                onClick={() => change(k)}
              >
                {objectCatalog[k].label}
              </button>
            ))}
          </nav>
        )}
        <div className="catalog-main" key={selected}>
          <FieldGroup
            scope={"settings." + selected}
            title={"Kernvelden voor " + item.label}
            count={item.core.length}
            initial={!item.target}
          >
            <p>{item.hint}</p>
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
                    <td
                      data-input={source === "Invullen" || source === "Kiezen"}
                    >
                      {source}
                    </td>
                    <td>{note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </FieldGroup>
          {selected !== "projects" && Object.keys(item.extra).length > 0 && (
            <FieldGroup
              scope={"settings." + selected}
              title="Aanvullende velden"
              count={
                Object.keys(item.extra).filter(
                  (k) =>
                    !inactive?.some(
                      (f) => f.entity === selected && f.key === k,
                    ),
                ).length
              }
            >
              <ExtraList entity={selected} />
            </FieldGroup>
          )}
          {item.target && (
            <FieldTable
              choiceKey={choiceKey}
              selectChoice={selectChoice}
              entity={item.target}
              mark={(key, dirty) => {
                if (dirty) pending.current.add(key)
                else pending.current.delete(key)
              }}
            />
          )}

          <InactiveList entity={selected} />
          <FieldGroup
            scope={"settings." + selected}
            title="Systeemgegevens"
            initial={false}
          >
            <p>
              De app bewaart automatisch een uniek ID, de aanmaakdatum, de
              laatste wijziging en de archiefstatus. Waar bekend bewaart de app
              ook wie de wijziging deed.
            </p>
          </FieldGroup>
        </div>
      </div>
    </section>
  )
}
