import { useMemo, useState } from "react"
import { useAppStore } from "../../app/state/app-store"
import type { MeetingDetailModel } from "../../application/queries"
import {
  buildMeetingJournal,
  isNewMeetingEntry,
} from "../../application/queries/meeting-journal-query"
import { MeetingManagementService } from "../../application/services"
import {
  agendaDiscussionStatuses,
  type AgendaItem,
  type UUID,
} from "../../domain"
import { Button, EmptyState } from "../../design-system/components"
import {
  JournalEntryRow,
  TopicComposer,
  topicDisplayId,
  type JournalSelection,
} from "../journal/project-journal"
import { JournalPropertiesPanel } from "../journal/journal-properties-panel"
import { MarkdownContent } from "../journal/markdown-content"
import { RecordInspectorTrigger } from "../record-inspector/record-inspector-controller"
import { NewTopicPanel } from "../topics/topic-workspace"
import { formatLocalDate } from "../../utils"
import "../journal/project-journal.css"

const service = new MeetingManagementService()

export function MeetingProcessingWorkspace({
  model,
  frozen,
  onMessage,
  onBuildReport,
  onEditAgenda,
}: {
  model: MeetingDetailModel
  frozen: boolean
  onMessage: (message: string) => void
  onBuildReport: () => void
  onEditAgenda: (item: AgendaItem) => void
}) {
  const state = useAppStore((store) => store.session!.state)
  const journal = useMemo(
    () => buildMeetingJournal(state, model.meeting.id),
    [state, model.meeting.id],
  )
  const [selection, setSelection] = useState<JournalSelection>()
  const [ownerId, setOwnerId] = useState("")
  const [newTopicParent, setNewTopicParent] = useState<{
    type: "Project" | "Cluster"
    id: UUID
  }>()
  const selectedWorkspace = journal.blocks.find((block) =>
    block.topics.some((topic) => topic.topic.id === selection?.topicId),
  )?.workspace
  function mutate(action: () => { state: typeof state }) {
    try {
      useAppStore.getState().replaceDomainState(action().state)
      onMessage("Opgeslagen in sessie · back-up nodig")
    } catch (error) {
      onMessage(error instanceof Error ? error.message : "Opslaan mislukt.")
    }
  }
  return (
    <div
      className={`meeting-continuous-workspace${selection ? " has-properties" : ""}`}
    >
      <details className="meeting-process-attendance">
        <summary>
          Aanwezigheid ·{" "}
          {
            model.participants.filter((item) => item.participant.attended)
              .length
          }
          /{model.participants.length} geregistreerd
        </summary>
        <div>
          {model.participants.map(({ participant, actor }) => (
            <label key={participant.id}>
              <input
                type="checkbox"
                checked={participant.attended}
                disabled={frozen}
                onChange={(event) =>
                  mutate(() =>
                    service.setParticipantAttendance(
                      useAppStore.getState().session!.state,
                      participant.id,
                      event.target.checked,
                    ),
                  )
                }
              />
              {actor?.displayName ?? "Onbekende actor"}
            </label>
          ))}
        </div>
      </details>
      <details className="meeting-points-disclosure">
        <summary>Te bespreken punten ({model.agenda.length})</summary>
        <nav
          className="meeting-journal-index"
          aria-label="Agenda tijdens overleg"
        >
          {model.agenda.map((item) => (
            <button
              key={item.id}
              onClick={() =>
                document
                  .getElementById(`meeting-point-${item.id}`)
                  ?.scrollIntoView({ block: "start" })
              }
            >
              {item.order}. {item.title}
            </button>
          ))}
        </nav>
      </details>
      <section
        className="meeting-continuous-journal project-journal"
        aria-label="Overlegjournaal"
      >
        {journal.blocks.map(
          (
            { item, context, workspace, topics, projectEntries },
            blockIndex,
          ) => (
            <section
              key={item.id}
              id={`meeting-point-${item.id}`}
              className="meeting-journal-point"
              aria-label={item.title}
            >
              <header className="meeting-journal-point__header">
                <div>
                  {(blockIndex === 0 ||
                    journal.blocks[blockIndex - 1]?.context.chapter?.id !==
                      context.chapter?.id) && (
                    <h3 className="meeting-journal-chapter">
                      {context.chapter?.title ?? "Zonder hoofdstuk"}
                    </h3>
                  )}
                  {(blockIndex === 0 ||
                    journal.blocks[blockIndex - 1]?.context.cluster?.id !==
                      context.cluster?.id ||
                    journal.blocks[blockIndex - 1]?.context.project?.id !==
                      context.project?.id) && (
                    <small>
                      {[context.cluster?.title, context.project?.title]
                        .filter(Boolean)
                        .join(" \u00b7 ")}
                    </small>
                  )}
                  {context.topic ? (
                    <button
                      className="journal-topic__header meeting-point-title"
                      aria-label={`${topicDisplayId(context.topic)} ${context.topic.title}`}
                      disabled={frozen}
                      onClick={() =>
                        setSelection({
                          kind: "topic",
                          topicId: context.topic!.id,
                        })
                      }
                    >
                      <span className="meeting-point-number">
                        {item.order}.
                      </span>
                      <strong>{item.title}</strong>
                    </button>
                  ) : (
                    <h2>
                      {item.order}. {item.title}
                    </h2>
                  )}
                </div>
                <label>
                  <span>Agendastatus</span>
                  <select
                    aria-label={`Agendastatus van ${item.title}`}
                    value={item.discussionStatus}
                    disabled={
                      frozen ||
                      !item.objectId ||
                      !["Project", "Topic"].includes(item.objectType ?? "")
                    }
                    onChange={(event) =>
                      mutate(() =>
                        service.saveAgendaItem(
                          useAppStore.getState().session!.state,
                          model.meeting.id,
                          {
                            ...item,
                            objectType: item.objectType as "Project" | "Topic",
                            objectId: item.objectId!,
                            discussionStatus: event.target
                              .value as AgendaItem["discussionStatus"],
                          },
                          item.id,
                        ),
                      )
                    }
                  >
                    {agendaDiscussionStatuses.map((status) => (
                      <option key={status}>{status}</option>
                    ))}
                  </select>
                </label>
                {!frozen && (
                  <Button variant="tertiary" onClick={() => onEditAgenda(item)}>
                    Agendapunt bewerken
                  </Button>
                )}
              </header>

              {item.notes && <MarkdownContent>{item.notes}</MarkdownContent>}
              {projectEntries.map((entry) => (
                <article
                  key={entry.id}
                  className={
                    isNewMeetingEntry(entry, model.meeting.id)
                      ? "meeting-entry-new"
                      : ""
                  }
                >
                  <small>
                    {formatLocalDate(entry.date)} ·{" "}
                    {entry.createdBy?.displayName}
                  </small>
                  <MarkdownContent>{entry.content}</MarkdownContent>
                </article>
              ))}
              {topics.map((topic) => (
                <section
                  key={topic.topic.id}
                  className={`journal-topic${journal.newTopicIds.has(topic.topic.id) ? " meeting-topic-new" : ""}`}
                >
                  {journal.newTopicIds.has(topic.topic.id) && (
                    <strong className="meeting-entry-new__label">
                      Nieuw topic in dit overleg
                    </strong>
                  )}
                  {!context.topic && (
                    <header className="journal-topic__heading">
                      <button
                        className="journal-topic__header"
                        disabled={frozen}
                        onClick={() =>
                          setSelection({
                            kind: "topic",
                            topicId: topic.topic.id,
                          })
                        }
                      >
                        <span className="journal-topic__identity">
                          <strong>{topicDisplayId(topic.topic)}</strong>
                          <b>{topic.topic.title}</b>
                        </span>
                      </button>
                      <p className="journal-topic__metadata">
                        {topic.topic.status} ·{" "}
                        {topic.owner?.displayName ?? "Geen verantwoordelijke"}
                      </p>
                    </header>
                  )}
                  {context.topic && (
                    <small className="meeting-topic-meta">
                      {topic.topic.status} ·{" "}
                      {topic.owner?.displayName ?? "Geen verantwoordelijke"}
                    </small>
                  )}
                  {topic.topic.context && (
                    <MarkdownContent>{topic.topic.context}</MarkdownContent>
                  )}
                  {topic.entries.map((entry) => (
                    <div
                      key={entry.id}
                      className={
                        isNewMeetingEntry(entry, model.meeting.id)
                          ? "meeting-entry-new"
                          : ""
                      }
                    >
                      {isNewMeetingEntry(entry, model.meeting.id) && (
                        <strong className="meeting-entry-new__label">
                          Nieuw in dit overleg
                        </strong>
                      )}
                      {frozen ? (
                        <article className="meeting-readonly-entry">
                          <small>{formatLocalDate(entry.date)}</small>
                          <MarkdownContent>{entry.content}</MarkdownContent>
                        </article>
                      ) : (
                        <JournalEntryRow
                          entry={entry}
                          meetingId={model.meeting.id}
                          topicId={topic.topic.id}
                          selected={
                            selection?.kind === "entry" &&
                            selection.entryId === entry.id
                          }
                          onSelect={setSelection}
                          onMutation={onMessage}
                        />
                      )}
                    </div>
                  ))}
                  {!topic.entries.length && (
                    <p className="journal-topic__empty">
                      Nog geen bijdragen. Schrijf hieronder de eerste update.
                    </p>
                  )}
                  {!frozen && (
                    <TopicComposer
                      topic={topic}
                      agendaItemId={item.id}
                      onMutation={onMessage}
                    />
                  )}
                </section>
              ))}
              {!topics.length && !projectEntries.length && (
                <p>
                  {workspace
                    ? "Dit bronjournaal staat al bij een eerder agendapunt, of bevat nog geen topics."
                    : "Deze historische bron kan worden bekeken via Agendapunt bewerken."}
                </p>
              )}
              {!frozen && context.project && (
                <Button
                  variant="tertiary"
                  onClick={() =>
                    setNewTopicParent({
                      type: "Project",
                      id: context.project!.id,
                    })
                  }
                >
                  + Nieuw topic in {context.project.title}
                </Button>
              )}
              {!frozen && !context.project && context.cluster && (
                <Button
                  variant="tertiary"
                  onClick={() =>
                    setNewTopicParent({
                      type: "Cluster",
                      id: context.cluster!.id,
                    })
                  }
                >
                  + Nieuw topic in {context.cluster.title}
                </Button>
              )}
            </section>
          ),
        )}
        {!journal.blocks.length && (
          <EmptyState
            title="Geen agenda om te verwerken"
            description="Voeg in de voorbereiding een project of topic toe."
          />
        )}
      </section>
      <section className="meeting-open-actions" aria-label="Openstaande acties">
        <header>
          <h2>Openstaande acties</h2>
          <label>
            Verantwoordelijke
            <select
              aria-label="Verantwoordelijke"
              value={ownerId}
              onChange={(event) => setOwnerId(event.target.value)}
            >
              <option value="">Alle verantwoordelijken</option>
              {journal.actionOwnerGroups.map((group) => (
                <option key={group.ownerActorId} value={group.ownerActorId}>
                  {group.owner?.displayName ?? "Onbekende actor"}
                </option>
              ))}
            </select>
          </label>
        </header>
        {journal.actionOwnerGroups
          .filter((group) => !ownerId || ownerId === group.ownerActorId)
          .map((group) => (
            <section key={group.ownerActorId}>
              <h3>{group.owner?.displayName ?? "Onbekende actor"}</h3>
              <ul>
                {group.actions.map(({ action, contextLabel }) => (
                  <li
                    key={action.id}
                    className={
                      action.sourceMeetingId === model.meeting.id
                        ? "meeting-entry-new"
                        : ""
                    }
                  >
                    <div>
                      <RecordInspectorTrigger type="action" id={action.id}>
                        {action.code} · {action.title}
                      </RecordInspectorTrigger>
                      <small>{contextLabel}</small>
                    </div>
                    <span>
                      {action.status} · {formatLocalDate(action.deadline)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        {!journal.actionOwnerGroups.length && (
          <p>Geen openstaande acties voor deze agenda.</p>
        )}
      </section>
      {!frozen && model.agenda.length > 0 && (
        <div className="meeting-report-callout">
          <p>
            Verslag met nieuwe bijdragen en openstaande acties van deze agenda.
          </p>
          <Button onClick={onBuildReport}>Conceptverslag opbouwen</Button>
        </div>
      )}
      {selection && selectedWorkspace && !frozen && (
        <JournalPropertiesPanel
          key={`${selection.kind}:${selection.kind === "entry" ? selection.entryId : selection.topicId}`}
          selection={selection}
          workspace={selectedWorkspace}
          meetingId={model.meeting.id}
          floating
          onClose={() => setSelection(undefined)}
          onStatus={onMessage}
        />
      )}
      {newTopicParent && (
        <NewTopicPanel
          parentType={newTopicParent.type}
          parentId={newTopicParent.id}
          onClose={() => setNewTopicParent(undefined)}
          onSaved={(topic) => {
            mutate(() =>
              service.addCreatedMeetingTopic(
                useAppStore.getState().session!.state,
                model.meeting.id,
                topic.id,
              ),
            )
            setNewTopicParent(undefined)
          }}
        />
      )}
    </div>
  )
}
