import { useState } from "react"
import { useAppStore } from "../../app/state/app-store"
import {
  commitCustomization,
  customization,
} from "../../application/services/customization-service"
import { useUnsavedFormGuard } from "../../design-system/patterns"
import { Button } from "../../design-system/components"
import { defaultJournalLabels, journalKinds } from "../../domain"
import { journalLabelsSchema } from "../../validation/customization"
import { KindIcon, useJournalLabels } from "../journal/journal-kind"

export function JournalSettings() {
  const current = useJournalLabels()
  const [draft, setDraft] = useState(current)
  const [saved, setSaved] = useState(false)
  const dirty = journalKinds.some((k) => current[k] !== draft[k])
  useUnsavedFormGuard(dirty)
  const parsed = journalLabelsSchema.safeParse(draft)
  return (
    <section className="settings-section journal-settings">
      <h2>Soorten bijdragen</h2>
      <p>
        Kies de benamingen voor het projectjournaal en het liveoverleg. De
        werking van elke soort blijft dezelfde.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (!dirty || !parsed.success) return
          const app = useAppStore.getState()
          const state = app.session!.state
          const config = { ...customization(state.records) }
          if (
            journalKinds.every(
              (k) => parsed.data[k] === defaultJournalLabels[k],
            )
          )
            delete config.journalLabels
          else config.journalLabels = parsed.data
          app.replaceDomainState(commitCustomization(state, config))
          setDraft(parsed.data)
          setSaved(true)
        }}
      >
        {journalKinds.map((k) => (
          <label key={k}>
            <KindIcon kind={k} />
            {defaultJournalLabels[k]}
            <input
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
        {saved && (
          <p role="status">
            Opgeslagen in de sessie. Download het gegevensbestand om de
            benamingen mee te nemen.
          </p>
        )}
      </form>
    </section>
  )
}
