import { PhoneAgenda } from "./phone-agenda"
import { usePhone } from "../../design-system/components/use-phone"
import { sortTopics } from "../../application/services/meeting-calendar"
import { AddPoint, PointControl, ConnectPoint } from "./point-controls"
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
  onNewTopic: () => void
  onEdit: (item: AgendaItem) => void
  onMove: (item: AgendaItem, direction: "up" | "down") => void
}

function pointCount(count: number) {
  return count === 1 ? "1 punt" : count + " punten"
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
  onNewTopic,
  onEdit,
  onMove,
}: MeetingAgendaPreparationProps) {
  const phone = usePhone()
  const [draggedId, setDraggedId] = useState<UUID>()
  const [dropId, setDropId] = useState<UUID>()
  const state = useAppStore((store) => store.session!.state)
  const visible = model.agendaGroups.flatMap((group) => group.items)
  const [error, setError] = useState("")
  function drop(targetId: UUID, from = draggedId) {
    if (!from || frozen) return
    try {
      const result = meetingService.reorderAgendaItem(
        useAppStore.getState().session!.state,
        from,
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
  const sort = (
    <>
      {" "}
      {visible.filter((row) => row.objectType === "Topic").length > 1 && (
        <select
          aria-label="Topics sorteren"
          value=""
          onChange={(event) => {
            try {
              const store = useAppStore.getState()
              store.replaceDomainState(
                sortTopics(
                  store.session!.state,
                  model.meeting.id,
                  visible.map((row) => row.id),
                  event.target.value === "recent",
                ),
              )
              setError("")
            } catch (e) {
              setError(e instanceof Error ? e.message : "Sorteren mislukt.")
            }
          }}
        >
          <option value="" disabled>
            Topics sorteren
          </option>
          <option value="recent">Nieuwste eerst</option>
          <option value="old">Oudste eerst</option>
        </select>
      )}
    </>
  )
  if (phone)
    return (
      <>
        {error && <p role="alert">{error}</p>}
        <PhoneAgenda
          model={model}
          frozen={frozen}
          move={onMove}
          edit={onEdit}
          sort={sort}
          reorder={(from, to) => drop(to, from)}
        />
      </>
    )
  return (
    <section className="meeting-section meeting-agenda meeting-agenda--grouped">
      <header>
        <div>
          <span className="sr-only">Sleep een punt of gebruik de pijlen</span>
          <h2>Agenda</h2>
        </div>
        {!frozen ? (
          <div>
            {sort}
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
              <summary className="sr-only">
                {chapter.chapter?.title ?? "Algemeen"}
              </summary>
              {chapter.clusters.map((cluster) => (
                <details className="portfolio-cluster" key={cluster.id} open>
                  <summary className="sr-only">
                    {cluster.cluster?.title ?? "Groep"}
                  </summary>
                  {cluster.groups.map((group) => (
                    <details
                      key={group.id}
                      open
                      className={`meeting-agenda-project-group${group.legacy ? " is-legacy" : ""}`}
                    >
                      <summary className="meeting-agenda-project">
                        <span>
                          {[
                            chapter.chapter?.code === "H-000"
                              ? undefined
                              : chapter.chapter?.title,
                            cluster.cluster?.title,
                            group.label,
                          ]
                            .filter(Boolean)
                            .join("  /  ")}
                        </span>
                        <em>{pointCount(group.items.length)}</em>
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
                                      item.objectType === "Topic" &&
                                      item.objectId
                                        ? state.indices.topicById.get(
                                            item.objectId,
                                          )?.code
                                        : "",
                                      item.section,
                                      frozen ? item.purpose : "",
                                      item.minutes ? item.minutes + " min" : "",
                                      item.recurring ? "Vast" : "",
                                    ]
                                      .filter(Boolean)
                                      .join(" · ")}
                                  </small>
                                  {(frozen ||
                                    item.discussionStatus !==
                                      "Te bespreken") && (
                                    <Badge
                                      tone={statusTone(item.discussionStatus)}
                                    >
                                      {item.discussionStatus}
                                    </Badge>
                                  )}
                                </header>
                                {!frozen && (
                                  <div className="point-tools">
                                    <PointControl item={item} />
                                    <ConnectPoint item={item} />
                                    <AddPoint
                                      meetingId={item.meetingId}
                                      after={item}
                                    />
                                  </div>
                                )}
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
          description="Open de projectboom hierboven of voeg een vrij punt toe."
        />
      )}
    </section>
  )
}
