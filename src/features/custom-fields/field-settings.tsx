import { FieldTable, type ChoiceKey } from "./project-field-table"
import {
  objectCatalog,
  objectKeys,
  relatedObjects,
  type ObjectKey,
} from "../../application/services/object-catalog"
import { useState, useRef } from "react"

const sections = Array.from(
  new Set(objectKeys.map((k) => objectCatalog[k].section)),
)
export function FieldSettings() {
  const [selected, select] = useState<ObjectKey>("projects")
  const item = objectCatalog[selected]
  const pending = useRef(new Set<string>())
  const [choiceKey, selectChoice] = useState<ChoiceKey>()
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
