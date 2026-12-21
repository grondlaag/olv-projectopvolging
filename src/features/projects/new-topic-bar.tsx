import { useState, type FormEvent } from "react"
import { useAppStore } from "../../app/state/app-store"
import { Button } from "../../design-system/components/button"
import { ProjectJournalService } from "../../application/services"
import type { UUID } from "../../domain"
const journalService = new ProjectJournalService()
export function NewTopicBar({
  projectId,
  onClose,
  onStatus,
}: {
  projectId: UUID
  onClose: () => void
  onStatus: (message: string, error?: boolean) => void
}) {
  const [title, setTitle] = useState("")
  const replaceDomainState = useAppStore((state) => state.replaceDomainState)
  return (
    <form
      className="new-topic-bar"
      onSubmit={(event: FormEvent) => {
        event.preventDefault()
        try {
          const result = journalService.createTopic(
            useAppStore.getState().session!.state,
            projectId,
            title,
          )
          replaceDomainState(result.state)
          onStatus(result.message)
          onClose()
        } catch (error) {
          onStatus(
            error instanceof Error ? error.message : "Topic toevoegen mislukt",
            true,
          )
        }
      }}
    >
      <label>
        <span className="sr-only">Titel nieuw topic</span>
        <input
          autoFocus
          value={title}
          placeholder="Titel van het nieuwe topic"
          onChange={(event) => setTitle(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") onClose()
          }}
        />
      </label>
      <Button type="submit">Topic toevoegen</Button>
      <Button type="button" variant="tertiary" onClick={onClose}>
        Annuleren
      </Button>
    </form>
  )
}
