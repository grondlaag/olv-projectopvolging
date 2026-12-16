import { actorTypeLabel } from "../../application/services/actor-types"
import { InspectorDismiss } from "../../design-system/components/inspector-dismiss"
import { CustomFieldDetails } from "../custom-fields/custom-field-inputs"
import { lazy, Suspense, useState } from "react"
import { Link } from "react-router-dom"
import { useAppStore } from "../../app/state/app-store"
import { Button } from "../../design-system/components"
import { useEscapeKey } from "../../design-system/patterns"
import type { UUID } from "../../domain"
import { RecordInspectorTrigger } from "./record-inspector-controller"
import "../projects/project-inspector.css"

const ActorForm = lazy(async () => ({
  default: (await import("../settings/settings-page")).ActorForm,
}))

export function ActorInspector({
  actorId,
  onClose,
}: {
  actorId: UUID
  onClose: () => void
}) {
  const state = useAppStore((store) => store.session!.state)
  const [editing, setEditing] = useState(false)
  useEscapeKey(onClose)
  const actor = state.indices.actorById.get(actorId)
  if (!actor) return null
  const actions = state.indices.actionsByOwner.get(actorId) ?? []
  const actionProjectIds = new Set(
    actions.flatMap((action) => {
      const id =
        action.objectType === "Project"
          ? action.objectId
          : action.objectType === "Topic"
            ? state.indices.topicById.get(action.objectId)?.projectId
            : undefined
      return id ? [id] : []
    }),
  )
  const projects = state.records.projects.filter(
    (project) =>
      project.coordinatorActorId === actorId ||
      actionProjectIds.has(project.id),
  )
  const meetingIds = new Set(
    state.records.meetingParticipants
      .filter((item) => item.actorId === actorId)
      .map((item) => item.meetingId),
  )
  const meetings = state.records.meetings.filter(
    (item) =>
      meetingIds.has(item.id) ||
      item.chairActorId === actorId ||
      item.reporterActorId === actorId,
  )
  return (
    <aside
      className="project-inspector record-inspector"
      role="dialog"
      aria-modal="false"
      aria-labelledby="actor-inspector-title"
    >
      <header className="project-inspector__header">
        <div>
          <span>Actor · {actor.active ? "Actief" : "Inactief"}</span>
          <h2 id="actor-inspector-title">{actor.displayName}</h2>
        </div>
        <InspectorDismiss onClick={onClose} />
      </header>
      <div className="project-inspector__form">
        {editing ? (
          <Suspense fallback={<p>Actorformulier laden…</p>}>
            <ActorForm record={actor} onClose={() => setEditing(false)} />
          </Suspense>
        ) : (
          <>
            <dl>
              <dt>Type</dt>
              <dd>{actorTypeLabel(state.records, actor.type)}</dd>
              <dt>Organisatie</dt>
              <dd>{actor.organization || "Niet ingevuld"}</dd>
              <dt>Rol</dt>
              <dd>{actor.role || "Niet ingevuld"}</dd>
              <dt>E-mail</dt>
              <dd>
                {actor.email ? (
                  <a href={`mailto:${actor.email}`}>{actor.email}</a>
                ) : (
                  "Niet ingevuld"
                )}
              </dd>
            </dl>
            <CustomFieldDetails entity="actors" recordId={actorId} />
            <Button onClick={() => setEditing(true)}>Actor bewerken</Button>
          </>
        )}
        <section>
          <h3>Projecten</h3>
          {projects.length ? (
            <ul>
              {projects.map((project) => (
                <li key={project.id}>
                  <RecordInspectorTrigger type="project" id={project.id}>
                    {project.title}
                  </RecordInspectorTrigger>
                </li>
              ))}
            </ul>
          ) : (
            <p>Geen gekoppelde projecten.</p>
          )}
        </section>
        <section>
          <h3>Acties</h3>
          {actions.length ? (
            <ul>
              {actions.map((action) => (
                <li key={action.id}>
                  <RecordInspectorTrigger type="action" id={action.id}>
                    {action.title}
                  </RecordInspectorTrigger>{" "}
                  · {action.status}
                </li>
              ))}
            </ul>
          ) : (
            <p>Geen gekoppelde acties.</p>
          )}
        </section>
        <section>
          <h3>Overleg</h3>
          {meetings.length ? (
            <ul>
              {meetings.map((meeting) => (
                <li key={meeting.id}>
                  <Link to={`/meetings/${meeting.id}`}>{meeting.title}</Link> ·{" "}
                  {meeting.date}
                </li>
              ))}
            </ul>
          ) : (
            <p>Geen gekoppeld overleg.</p>
          )}
        </section>
        <Link to={`/planning?eigenaar=${actor.id}`}>
          Planningverantwoordelijkheden
        </Link>
      </div>
    </aside>
  )
}
