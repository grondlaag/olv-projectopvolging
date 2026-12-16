import { useState, type FormEvent } from "react"
import { EvidenceManagementService } from "../../application/services/evidence-management-service"
import { useAppStore } from "../../app/state/app-store"
import { Button } from "../../design-system/components"
import {
  UnsavedFormDialog,
  useUnsavedFormGuard,
} from "../../design-system/patterns"
import type { Evidence, LocalDate, ObjectType, UUID } from "../../domain"
import { todayAsLocalDate } from "../../utils"

export function EvidenceForm({
  objectType,
  objectId,
  previous,
  onSaved,
  onClose,
}: {
  objectType: ObjectType
  objectId: UUID
  previous?: Evidence
  onSaved: (id: UUID) => void
  onClose: () => void
}) {
  const [error, setError] = useState("")
  const [dirty, setDirty] = useState(false)
  const { blocker, allowNextNavigation } = useUnsavedFormGuard(dirty)
  function cancel() {
    if (
      dirty &&
      !window.confirm("Niet-opgeslagen bestandsverwijzing verwerpen?")
    )
      return
    allowNextNavigation()
    onClose()
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const state = useAppStore.getState().session?.state
    if (!state) return
    try {
      const result = new EvidenceManagementService().save(
        state,
        {
          objectType,
          objectId,
          title: String(data.get("title") ?? ""),
          type: String(data.get("type") ?? "Document"),
          description: String(data.get("description") ?? ""),
          urlOrReference: String(data.get("reference") ?? ""),
          date: String(data.get("date") || todayAsLocalDate()) as LocalDate,
        },
        previous?.id,
      )
      useAppStore.getState().replaceDomainState(result.state)
      allowNextNavigation()
      onSaved(result.record.id)
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Bestandsverwijzing opslaan mislukt.",
      )
    }
  }
  return (
    <>
      <form
        className="project-inspector__form evidence-form"
        data-dirty={dirty}
        onSubmit={submit}
        onChange={() => setDirty(true)}
      >
        <p>
          Alleen de verwijzing en de gegevens hieronder komen in je JSON. Het
          bestand blijft op zijn huidige locatie.
        </p>
        <label>
          Titel of bestandsnaam
          <input name="title" defaultValue={previous?.title ?? ""} required />
        </label>
        <label>
          Bestandstype
          <input
            name="type"
            defaultValue={previous?.type ?? "Document"}
            placeholder="Bijvoorbeeld PDF, foto of verslag"
          />
        </label>
        <label>
          Externe link of bestandspad
          <input
            name="reference"
            placeholder="https://… of een lokaal pad"
            defaultValue={previous?.urlOrReference ?? ""}
          />
        </label>
        <label>
          Datum
          <input
            name="date"
            type="date"
            defaultValue={previous?.date ?? todayAsLocalDate()}
            required
          />
        </label>
        <label>
          Notities
          <textarea
            name="description"
            rows={4}
            defaultValue={previous?.description ?? ""}
          />
        </label>
        {previous ? (
          <p>De vorige versie en haar metadata blijven beschikbaar.</p>
        ) : null}
        {error ? <p role="alert">{error}</p> : null}
        <footer>
          <Button type="submit">Verwijzing opslaan</Button>
          <Button variant="tertiary" onClick={cancel}>
            Annuleren
          </Button>
        </footer>
      </form>
      <UnsavedFormDialog blocker={blocker} />
    </>
  )
}
