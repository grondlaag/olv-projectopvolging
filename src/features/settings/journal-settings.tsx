import { useState } from "react"
import { useAppStore } from "../../app/state/app-store"
import {
  commitCustomization,
  customization,
} from "../../application/services/customization-service"
import { useUnsavedFormGuard } from "../../design-system/patterns"
import { Button } from "../../design-system/components"
import {
  defaultJournalLabels,
  journalKinds,
  type JournalVariant,
  type UUID,
} from "../../domain"
import { journalOptionsSchema } from "../../validation/customization"
import {
  KindIcon,
  useJournalLabels,
  useJournalVariants,
} from "../journal/journal-kind"

export function JournalSettings() {
  const current = useJournalLabels(),
    existing = useJournalVariants()
  const [draft, setDraft] = useState(current)
  const [variants, setVariants] = useState(existing)
  const [saved, setSaved] = useState(false)
  const dirty =
    journalKinds.some((k) => draft[k] !== current[k]) ||
    JSON.stringify(variants) !== JSON.stringify(existing)
  useUnsavedFormGuard(dirty)
  const parsed = journalOptionsSchema.safeParse({
    journalLabels: draft,
    journalVariants: variants,
  })
  function change(id: UUID, patch: Partial<JournalVariant>) {
    setVariants(variants.map((v) => (v.id === id ? { ...v, ...patch } : v)))
    setSaved(false)
  }
  return (
    <section className="settings-section journal-settings">
      <h2>Soorten bijdragen</h2>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (!dirty || !parsed.success) return
          const app = useAppStore.getState(),
            state = app.session!.state
          const config = { ...customization(state.records) }
          const names = parsed.data.journalLabels!
          if (journalKinds.every((k) => names[k] === defaultJournalLabels[k]))
            delete config.journalLabels
          else config.journalLabels = names
          const custom = parsed.data.journalVariants!
          if (custom.length) config.journalVariants = custom
          else delete config.journalVariants
          app.replaceDomainState(commitCustomization(state, config))
          setDraft(names)
          setVariants(custom)
          setSaved(true)
        }}
      >
        <h3>Systeemsoorten</h3>
        <p>
          Wijzig de naam naast het symbool. De vier soorten behouden hun werking
          in het journaal en tijdens overleg.
        </p>
        {journalKinds.map((k) => (
          <label key={k}>
            <KindIcon kind={k} />
            <input
              aria-label={defaultJournalLabels[k]}
              maxLength={28}
              required
              value={draft[k]}
              onChange={(e) => {
                setDraft({ ...draft, [k]: e.target.value })
                setSaved(false)
              }}
            />
          </label>
        ))}
        <h3>Eigen soorten</h3>
        <p>
          Kies een naam en de werking van een systeemsoort. Na opslaan ligt die
          werking vast. Archiveren bewaart eerdere bijdragen.
        </p>
        {variants.map((v, i) => {
          const fixed = existing.some((e) => e.id === v.id)
          return (
            <div key={v.id} className="kind-setting">
              <KindIcon kind={v.base} />
              <input
                autoFocus={!fixed}
                maxLength={28}
                required
                placeholder="Naam"
                aria-label={"Naam eigen soort " + (i + 1)}
                value={v.label}
                onChange={(e) => change(v.id, { label: e.target.value })}
              />
              <select
                disabled={fixed}
                aria-label={"Werkt als " + (i + 1)}
                value={v.base}
                onChange={(e) =>
                  change(v.id, {
                    base: e.target.value as JournalVariant["base"],
                  })
                }
              >
                {journalKinds.map((k) => (
                  <option value={k} key={k}>
                    {draft[k]}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() =>
                  fixed
                    ? change(v.id, { archived: !v.archived })
                    : setVariants(variants.filter((item) => item !== v))
                }
              >
                {fixed
                  ? v.archived
                    ? "Herstellen"
                    : "Archiveren"
                  : "Annuleren"}
              </button>
            </div>
          )
        })}
        <Button
          type="button"
          variant="tertiary"
          onClick={() => {
            setVariants([
              ...variants,
              {
                id: crypto.randomUUID() as UUID,
                label: "",
                base: "update",
                archived: false,
              },
            ])
            setSaved(false)
          }}
        >
          + Eigen soort
        </Button>
        {!parsed.success && (
          <p role="alert">
            Gebruik verschillende namen van 1 tot 28 tekens. Document, Topics en
            Alle soorten zijn voorbehouden.
          </p>
        )}
        <footer>
          <Button type="submit" disabled={!dirty || !parsed.success}>
            Benamingen opslaan
          </Button>
          <Button
            type="button"
            variant="tertiary"
            onClick={() => {
              setDraft(defaultJournalLabels)
              setSaved(false)
            }}
          >
            Standaardnamen herstellen
          </Button>
        </footer>
        {saved && !dirty && (
          <p role="status">
            Opgeslagen in de sessie. Download het gegevensbestand om de
            benamingen mee te nemen.
          </p>
        )}
      </form>
    </section>
  )
}
