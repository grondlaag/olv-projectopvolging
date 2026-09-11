import { useState, type FormEvent } from "react"
import { useAppStore } from "../../app/state/app-store"
import { UpdateManagementService } from "../../application/services"
import { Button, Collapsible } from "../../design-system/components"
import {
  UnsavedChangesDialog,
  UnsavedFormDialog,
  useUnsavedFormGuard,
} from "../../design-system/patterns/use-unsaved-form-guard"
import type { LocalDate, Project, UUID } from "../../domain"
import { formatLocalDate, todayAsLocalDate } from "../../utils"
import { MarkdownContent } from "../journal/markdown-content"
import { InlineActorPanel } from "./project-form-page"

const updates = new UpdateManagementService()

function StatusForm({
  project,
  onClose,
}: {
  project: Project
  onClose: () => void
}) {
  const state = useAppStore((store) => store.session!.state)
  const [text, setText] = useState("")
  const [authorId, setAuthorId] = useState(
    state.records.config[0]?.currentActorId ?? "",
  )
  const [error, setError] = useState("")
  const [discarding, setDiscarding] = useState(false)
  const [addingActor, setAddingActor] = useState(false)
  const { blocker } = useUnsavedFormGuard(Boolean(text.trim()))

  function submit(event: FormEvent) {
    event.preventDefault()
    const latest = useAppStore.getState().session?.state
    if (!latest) return
    try {
      const result = updates.addUpdate(latest, {
        objectType: "Project",
        objectId: project.id,
        type: "Projectstatus",
        date: todayAsLocalDate() as LocalDate,
        text,
        authorActorId: authorId as UUID,
        makeCurrent: true,
      })
      useAppStore.getState().replaceDomainState(result.state)
      onClose()
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "De stand kon niet worden bewaard. Je invoer blijft behouden.",
      )
    }
  }

  return (
    <>
      {addingActor ? (
        <InlineActorPanel
          onClose={() => setAddingActor(false)}
          onSaved={(actor) => {
            setAuthorId(actor.id)
            setAddingActor(false)
          }}
        />
      ) : null}
      <form
        className="project-status-form project-form"
        onSubmit={submit}
        noValidate
      >
        <label>
          <span>Nieuwe actuele stand</span>
          <textarea
            rows={4}
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="Wat is de stand van zaken en wat is de volgende stap?"
            required
          />
        </label>
        <label>
          <span>Auteur</span>
          <select
            value={authorId}
            onChange={(event) => setAuthorId(event.target.value)}
            required
          >
            <option value="">Kies je naam</option>
            {state.records.actors
              .filter((actor) => actor.active && actor.audit.active)
              .map((actor) => (
                <option key={actor.id} value={actor.id}>
                  {actor.displayName}
                </option>
              ))}
          </select>
        </label>
        <Button variant="tertiary" onClick={() => setAddingActor(true)}>
          + Nieuwe actor
        </Button>
        {error ? <p role="alert">{error}</p> : null}
        <div className="project-status-form__actions">
          <Button type="submit" disabled={!text.trim()}>
            Stand vastleggen
          </Button>
          <Button
            variant="tertiary"
            onClick={() => (text.trim() ? setDiscarding(true) : onClose())}
          >
            Annuleren
          </Button>
        </div>
        <small>
          Dit voegt een nieuw statusmoment toe. Eerdere bijdragen blijven
          bewaard.
        </small>
      </form>
      <UnsavedFormDialog blocker={blocker} />
      {discarding ? (
        <UnsavedChangesDialog
          onContinue={() => setDiscarding(false)}
          onDiscard={onClose}
        />
      ) : null}
    </>
  )
}

export function ProjectCurrentStatus({ project }: { project: Project }) {
  const state = useAppStore((store) => store.session!.state)
  const [editing, setEditing] = useState(false)
  const current = project.currentUpdateId
    ? state.indices.updateById.get(project.currentUpdateId)
    : undefined
  const history = (
    state.indices.updatesByObject.get(`Project:${project.id}`) ?? []
  )
    .filter(
      (update) =>
        update.audit.active &&
        update.type === "Projectstatus" &&
        update.id !== current?.id,
    )
    .sort((left, right) =>
      right.audit.createdAt.localeCompare(left.audit.createdAt),
    )

  return (
    <section
      className="project-dashboard__section project-current-status"
      aria-label="Actuele stand"
    >
      <header>
        <h2>Actuele stand</h2>
        {!editing ? (
          <Button variant="secondary" onClick={() => setEditing(true)}>
            {current ? "Stand bijwerken" : "Stand vastleggen"}
          </Button>
        ) : null}
      </header>
      {current ? (
        <>
          <MarkdownContent>{current.text}</MarkdownContent>
          <small>
            {formatLocalDate(current.date)} ·{" "}
            {state.indices.actorById.get(current.authorActorId)?.displayName ??
              "Onbekende auteur"}
          </small>
        </>
      ) : (
        <p>
          Nog geen actuele stand vastgelegd. Beschrijf kort waar dit project
          staat en wat de volgende stap is.
        </p>
      )}
      {editing ? (
        <StatusForm project={project} onClose={() => setEditing(false)} />
      ) : null}
      {history.length ? (
        <Collapsible
          title="Eerdere statusmomenten"
          summary={`${history.length} bijdragen`}
        >
          {history.map((update) => (
            <div key={update.id}>
              <small>
                {formatLocalDate(update.date)} ·{" "}
                {state.indices.actorById.get(update.authorActorId)
                  ?.displayName ?? "Onbekende auteur"}
              </small>
              <MarkdownContent>{update.text}</MarkdownContent>
            </div>
          ))}
        </Collapsible>
      ) : null}
    </section>
  )
}
