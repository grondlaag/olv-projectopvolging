import { useState } from "react"
import type { MeetingDetailModel } from "../../application/queries"
import { MeetingManagementService } from "../../application/services"
import { useAppStore } from "../../app/state/app-store"
import { Badge, Button, EmptyState } from "../../design-system/components"
import type { AgendaDiscussionStatus, AgendaItem, UUID } from "../../domain"
export { MeetingProcessingWorkspace } from "./meeting-journal-workspace"
import { buildMeetingAgendaHierarchy } from "../../application/queries/meeting-query"
import "../portfolio/portfolio-page.css"
const meetingService = new MeetingManagementService()
interface MeetingAgendaPreparationProps {
  model: MeetingDetailModel
  frozen: boolean
  canCreateTopic: boolean
  onAdd: () => void
  onNewTopic: () => void
  onEdit: (item: AgendaItem) => void
  onMove: (item: AgendaItem, direction: "up" | "down") => void
}

function statusTone(status: AgendaDiscussionStatus) {
  if (status === "Besproken") return "success" as const
  if (status === "Doorgeschoven") return "warning" as const
  return "neutral" as const
}

export function MeetingAgendaPreparation({
  model,
  frozen,
  canCreateTopic,
  onAdd,
  onNewTopic,
  onEdit,
  onMove,
}: MeetingAgendaPreparationProps) {
  const [draggedId, setDraggedId] = useState<UUID>()
  const [dropId, setDropId] = useState<UUID>()
  const visible = model.agendaGroups.flatMap((group) => group.items)
  const [error, setError] = useState("")
  function drop(targetId: UUID) {
    if (!draggedId || frozen) return
    try {
      const result = meetingService.reorderAgendaItem(
        useAppStore.getState().session!.state,
        draggedId,
        targetId,
      )
      useAppStore.getState().replaceDomainState(result.state)
      setError("")
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Verplaatsen mislukt.")
    }
    setDraggedId(undefined)
    setDropId(undefined)
  }
  return (
    <section className="meeting-section meeting-agenda meeting-agenda--grouped">
      <header>
        <div>
          <span className="sr-only">Sleep een punt of gebruik de pijlen</span>
          <h2>Agenda</h2>
        </div>
        {!frozen ? (
          <div>
            <Button variant="secondary" onClick={onAdd}>
              + Project of topic
            </Button>
            {canCreateTopic ? (
              <Button variant="tertiary" onClick={onNewTopic}>
                + Nieuw topic
              </Button>
            ) : null}
          </div>
        ) : null}
      </header>
      {error && <p role="alert">{error}</p>}
      {model.agendaGroups.length ? (
        <div className="meeting-agenda-groups">
          {buildMeetingAgendaHierarchy(model.agendaGroups).map((chapter) => (
            <details className="portfolio-chapter" key={chapter.id} open>
              <summary>
                <span className="portfolio-disclosure" aria-hidden="true" />
                <span>{chapter.chapter?.code}</span>
                <h2>{chapter.chapter?.title ?? "Zonder hoofdstuk"}</h2>
                <small>
                  {chapter.clusters.reduce(
                    (total, cluster) =>
                      total +
                      cluster.groups.reduce(
                        (count, group) => count + group.items.length,
                        0,
                      ),
                    0,
                  )}{" "}
                  punten
                </small>
              </summary>
              {chapter.clusters.map((cluster) => (
                <details className="portfolio-cluster" key={cluster.id} open>
                  <summary className="portfolio-cluster__heading">
                    <span className="portfolio-disclosure" aria-hidden="true" />
                    <h3>
                      {cluster.cluster
                        ? `${cluster.cluster.code} \u00b7 ${cluster.cluster.title}`
                        : "Zonder cluster"}
                    </h3>
                  </summary>
                  {cluster.groups.map((group) => (
                    <details
                      key={group.id}
                      open
                      className={`meeting-agenda-project-group${group.legacy ? " is-legacy" : ""}`}
                    >
                      <summary className="meeting-agenda-project">
                        <span>{group.label}</span>
                        <em>
                          {group.items.length}{" "}
                          {group.items.length === 1 ? "punt" : "punten"}
                        </em>
                      </summary>
                      <ol>
                        {group.items.map((item) => {
                          const globalIndex = visible.findIndex(
                            (candidate) => candidate.id === item.id,
                          )
                          return (
                            <li
                              key={item.id}
                              data-agenda-id={item.id}
                              className={
                                dropId === item.id ? "is-drop-target" : ""
                              }
                              onDragOver={(event) => {
                                if (draggedId && !frozen) {
                                  event.preventDefault()
                                  setDropId(item.id)
                                }
                              }}
                              onDrop={(event) => {
                                event.preventDefault()
                                drop(item.id)
                              }}
                            >
                              <div className="meeting-agenda__order">
                                <strong>{item.order}</strong>
                                {!frozen ? (
                                  <span>
                                    <button
                                      draggable
                                      aria-label={`${item.title} verslepen`}
                                      title="Sleep om de volgorde te wijzigen"
                                      onDragStart={(event) => {
                                        setDraggedId(item.id)
                                        event.dataTransfer.effectAllowed =
                                          "move"
                                        event.dataTransfer.setData(
                                          "text/plain",
                                          item.id,
                                        )
                                      }}
                                      onDragEnd={() => {
                                        setDraggedId(undefined)
                                        setDropId(undefined)
                                      }}
                                    >
                                      ⠿
                                    </button>
                                    <button
                                      aria-label={`${item.title} omhoog`}
                                      disabled={globalIndex === 0}
                                      onClick={() => onMove(item, "up")}
                                    >
                                      ↑
                                    </button>
                                    <button
                                      aria-label={`${item.title} omlaag`}
                                      disabled={
                                        globalIndex === visible.length - 1
                                      }
                                      onClick={() => onMove(item, "down")}
                                    >
                                      ↓
                                    </button>
                                  </span>
                                ) : null}
                              </div>
                              <div className="meeting-agenda__content">
                                <header>
                                  <strong>{item.title}</strong>
                                  <small>
                                    {[
                                      item.section,
                                      item.purpose,
                                      item.minutes ? item.minutes + " min" : "",
                                      item.recurring ? "Vast" : "",
                                    ]
                                      .filter(Boolean)
                                      .join(" · ")}
                                  </small>
                                  <Badge
                                    tone={statusTone(item.discussionStatus)}
                                  >
                                    {item.discussionStatus}
                                  </Badge>
                                </header>
                                {item.reason ? <p>{item.reason}</p> : null}
                                {group.legacy ? (
                                  <small>
                                    Koppel dit punt opnieuw aan een project of
                                    topic.
                                  </small>
                                ) : null}
                              </div>
                              {!frozen ? (
                                <Button
                                  variant="tertiary"
                                  onClick={() => onEdit(item)}
                                >
                                  Bewerken
                                </Button>
                              ) : null}
                            </li>
                          )
                        })}
                      </ol>
                    </details>
                  ))}
                </details>
              ))}
            </details>
          ))}
        </div>
      ) : model.followUpGroups.length ? null : (
        <EmptyState
          title="Agenda is nog leeg"
          description="Koppel een bestaand project of topic, of maak meteen een nieuw topic."
          action={
            !frozen ? (
              <Button onClick={onAdd}>Eerste project of topic toevoegen</Button>
            ) : undefined
          }
        />
      )}
    </section>
  )
}
