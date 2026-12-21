import { usePhone } from "../../design-system/components/use-phone"
import { PhoneFocus } from "./phone-focus"
import { useComposerLayout } from "../journal/use-composer-layout"
import { revealInspector } from "../../design-system/components/reveal-inspector"
import { PointControl, ConnectPoint, AddPoint } from "./point-controls"
import { ActionPanel } from "../actions/action-panel"
import { FollowUpFields } from "../actions/follow-up-fields"
import { Link } from "react-router-dom"
import { completeDuringMeeting } from "../../application/services/meeting-workflow"
import { minutesActions } from "../../application/queries/meeting-query"
import { PreviousReports, QuickSubject, ActionFollow } from "./workflow"
import { LiveEntries, MeetingNavigator } from "./live-journal"
import { useMemo, useRef, useState } from "react"
import { useAppStore } from "../../app/state/app-store"
import type { MeetingDetailModel } from "../../application/queries"
import { buildMeetingJournal } from "../../application/queries/meeting-journal-query"
import { MeetingManagementService } from "../../application/services"
import { type AgendaItem, type UUID } from "../../domain"
import { Button, EmptyState } from "../../design-system/components"
import {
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
  startAt,
  model,
  frozen,
  onMessage,
  onBuildReport,
  onEditAgenda,
}: {
  model: MeetingDetailModel
  startAt: "focus" | "attendance" | undefined
  frozen: boolean
  onMessage: (message: string) => void
  onBuildReport: () => void
  onEditAgenda: (item: AgendaItem) => void
}) {
  const state = useAppStore((store) => store.session!.state)
  const phone = usePhone()
  const root = useRef<HTMLElement>(null)
  useComposerLayout(root)
  const journal = useMemo(
    () => buildMeetingJournal(state, model.meeting.id),
    [state, model.meeting.id],
  )
  const files = useMemo(() => {
    const index = new Map<UUID, typeof state.records.evidence>()
    for (const file of state.records.evidence) {
      if (
        !file.audit.active ||
        file.type !== "Document" ||
        !["Topic", "Project"].includes(file.objectType)
      )
        continue
      const list = index.get(file.objectId) ?? []
      list.push(file)
      index.set(file.objectId, list)
    }
    return index
  }, [state])
  const [full, setFull] = useState(false)
  const [focus, setFocus] = useState(startAt === "focus")
  const [selection, setSelection] = useState<JournalSelection>()
  const [ownerFilter, setOwnerId] = useState("")
  const ownerId = journal.actionOwnerGroups.some(
    (g) => g.ownerActorId === ownerFilter,
  )
    ? ownerFilter
    : ""
  const [newTopicParent, setNewTopicParent] = useState<{
    type: "Project" | "Cluster"
    id: UUID
  }>()
  const selectedBlock = journal.blocks.find(
    (block) =>
      block.topics.some((topic) => topic.topic.id === selection?.topicId) ||
      (selection?.kind === "entry" &&
        block.context.project?.id === selection.topicId &&
        block.projectEntries.some((entry) => entry.id === selection.entryId)),
  )
  const selectedWorkspace = selectedBlock?.workspace
  const generalAction =
    selection?.kind === "entry" &&
    selectedBlock?.projectEntries.find(
      (entry) => entry.type === "action" && entry.id === selection.entryId,
    )
  function selectRow(next?: JournalSelection) {
    const panel = document.querySelector<HTMLElement>(
      ".meeting-continuous-workspace :is(.journal-properties,.action-panel).record-inspector",
    )
    if (
      next &&
      selection?.topicId === next.topicId &&
      selection.kind === next.kind &&
      (selection.kind === "topic" ||
        (next.kind === "entry" && selection.entryId === next.entryId))
    ) {
      revealInspector(panel)
      return
    }
    if (
      panel?.querySelector('[data-dirty="true"]') &&
      !window.confirm("Niet-bewaarde invoer in het paneel verwerpen?")
    )
      return
    setSelection(next)
  }
  function mutate(action: () => { state: typeof state }) {
    try {
      useAppStore.getState().replaceDomainState(action().state)
      onMessage("Opgeslagen in sessie · back-up nodig")
    } catch (error) {
      onMessage(error instanceof Error ? error.message : "Opslaan mislukt.")
    }
  }
  const followUp = (
    <>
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
                    {!frozen && model.actionAgenda.has(action.id) && (
                      <ConnectPoint item={model.actionAgenda.get(action.id)!} />
                    )}
                    {model.actionAgenda.has(action.id) && (
                      <small>
                        {model.actionAgenda.get(action.id)?.reason} ·{" "}
                        {model.actionAgenda.get(action.id)?.discussionStatus}
                        {!frozen && (
                          <Button
                            variant="tertiary"
                            onClick={() =>
                              onEditAgenda(model.actionAgenda.get(action.id)!)
                            }
                          >
                            Agendering bewerken
                          </Button>
                        )}
                      </small>
                    )}
                  </div>
                  <span className="meeting-action-progress">
                    {!frozen && (
                      <button
                        type="button"
                        aria-label={"Afvinken · " + action.title}
                        onClick={() =>
                          mutate(() =>
                            completeDuringMeeting(
                              useAppStore.getState().session!.state,
                              model.meeting.id,
                              action.id,
                            ),
                          )
                        }
                      >
                        Afvinken
                      </button>
                    )}
                    <small>
                      {action.status}
                      {action.deadline &&
                        " · Deadline " + formatLocalDate(action.deadline)}
                      {action.followUpDate && (
                        <span className="follow-caption">
                          {" "}
                          · Opvolgen {formatLocalDate(action.followUpDate)}
                        </span>
                      )}
                    </small>
                    {!frozen && (
                      <ActionFollow id={model.meeting.id} action={action} />
                    )}
                  </span>
                  {!frozen && (
                    <FollowUpFields action={action} onSaved={onMessage} />
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}
      {!frozen &&
        minutesActions(state, model.meeting)
          .filter((g) => !ownerId || ownerId === g.ownerActorId)
          .flatMap((g) =>
            g.actions
              .filter((x) =>
                ["Afgerond", "Geannuleerd"].includes(x.action.status),
              )
              .map(({ action }) => (
                <p key={action.id}>
                  {g.owner?.displayName} · {action.status} · {action.code} ·{" "}
                  {action.title}
                </p>
              )),
          )}
      {!journal.actionOwnerGroups.length && (
        <p>Geen openstaande acties voor deze agenda.</p>
      )}
    </>
  )
  return (
    <div
      className={`meeting-continuous-workspace${selection ? " has-properties" : ""}`}
    >
      {!!model.participants.length && (
        <details
          className="meeting-process-attendance"
          open={startAt === "attendance"}
        >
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
              <div key={participant.id}>
                <label>
                  <input
                    type="checkbox"
                    checked={participant.attended}
                    disabled={frozen || !actor?.active || !actor.audit.active}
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
                <button
                  type="button"
                  className="minutes-toggle"
                  disabled={frozen || !actor?.active || !actor.audit.active}
                  aria-pressed={!!participant.excused}
                  onClick={() =>
                    mutate(() =>
                      service.setParticipantAttendance(
                        useAppStore.getState().session!.state,
                        participant.id,
                        participant.excused ? false : "excused",
                      ),
                    )
                  }
                >
                  {participant.excused ? "✓ " : ""}Verontschuldigd
                </button>
              </div>
            ))}
          </div>
        </details>
      )}
      {!frozen && <PreviousReports meeting={model.meeting} />}
      {phone ? (
        <section ref={root}>
          <PhoneFocus
            journal={journal}
            model={model}
            files={files}
            selection={selection}
            onSelect={selectRow}
            edit={onEditAgenda}
            onMessage={onMessage}
            report={onBuildReport}
            newTopic={(type, id) => setNewTopicParent({ type, id })}
          />
        </section>
      ) : (
        <>
          {!frozen && <QuickSubject model={model} />}
          <MeetingNavigator
            focus={focus}
            setFocus={setFocus}
            agenda={journal.blocks.map((block) => block.item)}
          />
          <div
            role="group"
            aria-label="Journaalhistoriek"
            className="point-tabs"
          >
            <button
              type="button"
              aria-pressed={!full}
              onClick={() => setFull(false)}
            >
              Compact
            </button>
            <button
              type="button"
              aria-pressed={full}
              onClick={() => setFull(true)}
            >
              Volledige historiek
            </button>
          </div>
          <section
            ref={root}
            className="meeting-continuous-journal project-journal"
            aria-label="Overlegjournaal"
          >
            {journal.blocks.map(
              (
                { item, context, workspace, topics, projectEntries, automatic },
                blockIndex,
              ) => (
                <section
                  key={item.id}
                  tabIndex={-1}
                  id={`meeting-point-${item.id}`}
                  className="meeting-journal-point"
                  aria-label={item.title}
                >
                  <header className="meeting-journal-point__header">
                    <div>
                      {(focus ||
                        blockIndex === 0 ||
                        journal.blocks[blockIndex - 1]?.context.chapter?.id !==
                          context.chapter?.id) && (
                        <h3 className="meeting-journal-chapter">
                          {context.chapter?.title ?? "Algemeen"}
                        </h3>
                      )}
                      {(focus ||
                        blockIndex === 0 ||
                        journal.blocks[blockIndex - 1]?.context.cluster?.id !==
                          context.cluster?.id ||
                        journal.blocks[blockIndex - 1]?.context.project?.id !==
                          context.project?.id) && (
                        <small>
                          {context.cluster?.title}
                          {context.cluster && context.project ? " · " : ""}
                          {context.project && (
                            <Link
                              className="meeting-project-link"
                              to={
                                "/projects/" +
                                context.project.id +
                                "/journal" +
                                (context.topic
                                  ? "?topicId=" + context.topic.id
                                  : "")
                              }
                            >
                              {context.project.code} · {context.project.title}
                            </Link>
                          )}
                        </small>
                      )}
                      {context.topic && item.objectType !== "Action" ? (
                        <button
                          className="journal-topic__header meeting-point-title"
                          aria-label={`${topicDisplayId(context.topic)} ${context.topic.title}`}
                          disabled={frozen}
                          onClick={() =>
                            selectRow({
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
                      {item.section || item.purpose || item.minutes ? (
                        <small>
                          {[
                            item.section,
                            item.purpose,
                            item.minutes ? item.minutes + " min" : "",
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </small>
                      ) : null}
                    </div>
                    {frozen ? (
                      <small>{item.discussionStatus}</small>
                    ) : (
                      <div className="point-tools">
                        <PointControl
                          item={item}
                          process
                          automatic={automatic}
                        />
                        <ConnectPoint item={item} />
                        <AddPoint meetingId={item.meetingId} after={item} />
                      </div>
                    )}
                    {!frozen && (
                      <Button
                        variant="tertiary"
                        onClick={() => onEditAgenda(item)}
                      >
                        Agendapunt bewerken
                      </Button>
                    )}
                  </header>

                  {item.notes && (
                    <MarkdownContent>{item.notes}</MarkdownContent>
                  )}
                  {item.objectType === "Project" && context.project && (
                    <section
                      className="journal-topic general-live"
                      aria-label={"T-000 · " + context.project.title}
                    >
                      <h3>T-000 · Algemeen</h3>
                      <LiveEntries
                        full={full}
                        meeting={model.meeting}
                        agendaId={item.id}
                        project={context.project.id}
                        topic={{
                          id: context.project.id,
                          title: "Algemeen · " + context.project.title,
                          priority: "Normaal",
                        }}
                        entries={projectEntries}
                        files={files.get(context.project.id) ?? []}
                        selection={selection}
                        onSelect={selectRow}
                        onMessage={onMessage}
                      />
                    </section>
                  )}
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
                              selectRow({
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
                            {topic.owner?.displayName ??
                              "Geen verantwoordelijke"}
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
                      <LiveEntries
                        full={full}
                        meeting={model.meeting}
                        agendaId={item.id}
                        project={topic.topic.projectId}
                        topic={topic.topic}
                        entries={topic.entries}
                        files={files.get(topic.topic.id) ?? []}
                        selection={selection}
                        onSelect={selectRow}
                        onMessage={onMessage}
                      />
                    </section>
                  ))}
                  {item.objectType === "Action" && item.objectId && (
                    <AgendaAction id={item.objectId} frozen={frozen} />
                  )}
                  {item.objectType !== "Action" &&
                    item.objectType !== "Project" &&
                    !topics.length &&
                    !projectEntries.length && (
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
            {!journal.blocks.length && !journal.actionOwnerGroups.length && (
              <EmptyState
                title="Geen agenda om te verwerken"
                description="Voeg in de voorbereiding een project of topic toe."
              />
            )}
          </section>
        </>
      )}
      <section className="meeting-open-actions" aria-label="Openstaande acties">
        {phone && journal.blocks.length ? (
          <details className="mc-owners">
            <summary>
              Acties per eigenaar ·{" "}
              {journal.actionOwnerGroups.reduce(
                (n, g) => n + g.actions.length,
                0,
              )}
            </summary>
            {followUp}
          </details>
        ) : (
          followUp
        )}
      </section>
      {!phone && !frozen && model.agenda.length > 0 && (
        <div className="meeting-report-callout">
          <p>
            Verslag met nieuwe bijdragen en openstaande acties van deze agenda.
          </p>
          <Button onClick={onBuildReport}>Conceptverslag opbouwen</Button>
        </div>
      )}
      {generalAction && !frozen ? (
        <ActionPanel
          journalTitle
          key={generalAction.id}
          actionId={generalAction.id}
          contextLabel="T-000 · Algemeen"
          onClose={() => selectRow(undefined)}
        />
      ) : (
        selection &&
        selectedWorkspace &&
        !frozen && (
          <JournalPropertiesPanel
            key={`${selection.kind}:${selection.kind === "entry" ? selection.entryId : selection.topicId}`}
            selection={selection}
            workspace={selectedWorkspace}
            meetingId={model.meeting.id}
            floating
            onClose={() => selectRow(undefined)}
            onStatus={onMessage}
          />
        )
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

function AgendaAction({ id, frozen }: { id: UUID; frozen: boolean }) {
  const state = useAppStore((s) => s.session!.state)
  const action = state.indices.actionById.get(id)
  if (!action || frozen) return null
  return (
    <div className="agenda-action">
      <RecordInspectorTrigger type="action" id={id}>
        {action.code} · {action.title}
      </RecordInspectorTrigger>
      <span>
        {state.indices.actorById.get(action.ownerActorId)?.displayName} ·{" "}
        {formatLocalDate(action.deadline)} · {action.status}
      </span>
    </div>
  )
}
