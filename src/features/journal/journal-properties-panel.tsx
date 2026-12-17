import { RichTextField } from "./rich-text-field"
import { useJournalLabels, useJournalVariants } from "./journal-kind"
import { useUnsavedFormGuard } from "../../design-system/patterns"
import { OptionalField } from "../custom-fields/native-fields"
import { FieldGroup } from "../custom-fields/field-group"
import { ActionField, actionFieldLabels } from "../actions/action-field"
import { budgetEnabled } from "../../config/features"
import { ConversionDialog } from "../projects/conversion-dialog"
import { CustomFieldRecordEditor } from "../custom-fields/custom-field-inputs"
import { useMemo, useState, type FormEvent } from "react"
import type {
  JournalEntryType,
  ProjectJournalWorkspace,
} from "../../application/queries"
import {
  PlanningManagementService,
  ProjectJournalService,
} from "../../application/services"
import { useAppStore } from "../../app/state/app-store"
import { Button, SidePanel } from "../../design-system/components"
import type {
  ActionStatus,
  LocalDate,
  Priority,
  TopicStatus,
  UUID,
} from "../../domain"
import { actionStatuses, priorities, topicStatuses } from "../../domain"
import { formatLocalDate } from "../../utils"
import { type JournalSelection, topicDisplayId } from "./project-journal"

const journalService = new ProjectJournalService()
const planningService = new PlanningManagementService()

function objectTypeForEntry(
  type: JournalEntryType,
): "Update" | "Action" | "Evidence" {
  if (type === "action") return "Action"
  if (type === "decision_request") return "Evidence"
  return "Update"
}

export function JournalPropertiesPanel({
  selection,
  workspace,
  onClose,
  onStatus,
  floating = false,
  meetingId: processingMeetingId,
}: {
  selection: JournalSelection
  workspace: Pick<ProjectJournalWorkspace, "activeTopics" | "closedTopics"> &
    Partial<Pick<ProjectJournalWorkspace, "project" | "projectEntries">>
  onClose: () => void
  onStatus: (message: string, error?: boolean) => void
  floating?: boolean
  meetingId?: UUID
}) {
  const journalTypeLabels = useJournalLabels()
  const variants = useJournalVariants()
  const replaceDomainState = useAppStore((state) => state.replaceDomainState)
  const state = useAppStore((store) => store.session!.state)
  const customFieldNames = useMemo(
    () =>
      new Map(
        (state.records.config[0]?.customization?.fields ?? []).map((field) => [
          `custom:${field.id}`,
          field.name,
        ]),
      ),
    [state.records.config],
  )
  const topicModel = [
    ...workspace.activeTopics,
    ...workspace.closedTopics,
  ].find((item) => item.topic.id === selection.topicId)
  const entry =
    selection.kind === "entry"
      ? (
          topicModel?.entries ??
          (selection.topicId === workspace.project?.id
            ? workspace.projectEntries
            : undefined)
        )?.find((item) => item.id === selection.entryId)
      : undefined
  const request = entry
    ? topicModel?.decisionRequests.find((item) => item.evidence.id === entry.id)
    : undefined
  const [convert, setConvert] = useState(false)
  const [titleDraft, setTopicTitle] = useState<string>()
  const [contentDraft, setEntryContent] = useState<string>()
  const topicTitle = titleDraft ?? topicModel?.topic.title ?? ""
  const entryContent = contentDraft ?? entry?.content ?? ""
  const [question, setQuestion] = useState("")
  const [decisionText, setDecisionText] = useState("")
  const [requestedActorId, setRequestedActorId] = useState("")
  const [targetTopicId, setTargetTopicId] = useState(selection.topicId)
  const [meetingId, setMeetingId] = useState("")
  const [timingStartDate, setTimingStartDate] = useState(
    topicModel?.planning?.startDate ?? "",
  )
  const [timingEndDate, setTimingEndDate] = useState(
    topicModel?.planning?.plannedEndDate ?? "",
  )
  const ownerId = entry?.owner?.id ?? topicModel?.topic.ownerActorId
  const owner = ownerId && state.indices.actorById.get(ownerId)
  const actors = state.records.actors.filter(
    (actor) => actor.active && actor.audit.active,
  )
  const meetings = useMemo(
    () =>
      state.records.meetings
        .filter(
          (meeting) =>
            meeting.audit.active &&
            meeting.status === "Concept" &&
            (meeting.scopeType === "Portfolio" ||
              (meeting.scopeType === "Project" &&
                meeting.scopeId === workspace.project?.id) ||
              (meeting.scopeType === "Cluster" &&
                meeting.scopeId === workspace.project?.clusterId) ||
              (meeting.scopeType === "Hoofdstuk" &&
                meeting.scopeId === workspace.project?.chapterId)),
        )
        .sort((left, right) => left.date.localeCompare(right.date)),
    [state, workspace.project],
  )

  const dirty = Boolean(
    question.trim() ||
    (request?.status === "pending" && decisionText.trim()) ||
    (entry
      ? entryContent !== entry.content
      : topicModel &&
        (topicTitle !== topicModel.topic.title ||
          timingStartDate !== (topicModel.planning?.startDate ?? "") ||
          timingEndDate !== (topicModel.planning?.plannedEndDate ?? ""))),
  )
  useUnsavedFormGuard(dirty)
  if (selection.kind === "entry" && !entry) return null

  const run = (
    operation: () => ReturnType<ProjectJournalService["editEntry"]>,
    close = false,
  ) => {
    try {
      const result = operation()
      replaceDomainState(
        processingMeetingId
          ? journalService.captureMeetingChanges(
              state,
              result.state,
              processingMeetingId,
            )
          : result.state,
      )
      onStatus(
        result.message === "Geen wijzigingen" ? "Opgeslagen" : result.message,
      )
      if (close) onClose()
      return true
    } catch (error) {
      onStatus(error instanceof Error ? error.message : "Opslaan mislukt", true)
      return false
    }
  }

  const saveEntry = (
    overrides: Partial<{
      content: string
      status: ActionStatus
      ownerActorId: UUID
      dueDate: LocalDate
      priority: Priority
      decisionRequestStatus: "pending" | "decided" | "cancelled"
    }> = {},
  ) => {
    if (!entry) return
    if (
      Object.keys(overrides).length === 1 &&
      overrides.content === entry.content
    )
      return
    if (
      run(() =>
        journalService.editEntry(state, entry.id, {
          content: overrides.content ?? entryContent,
          ...((overrides.status ?? entry.status)
            ? { status: overrides.status ?? entry.status }
            : {}),
          ...((overrides.ownerActorId ?? entry.owner?.id)
            ? { ownerActorId: overrides.ownerActorId ?? entry.owner!.id }
            : {}),
          ...((overrides.dueDate ?? entry.dueDate)
            ? { dueDate: overrides.dueDate ?? entry.dueDate }
            : {}),
          ...((overrides.priority ?? entry.priority)
            ? { priority: overrides.priority ?? entry.priority }
            : {}),
          ...(request
            ? {
                requestedFromIds: overrides.ownerActorId
                  ? [overrides.ownerActorId]
                  : request.requestedFrom.map((actor) => actor.id),
              }
            : {}),
          ...(overrides.decisionRequestStatus
            ? { decisionRequestStatus: overrides.decisionRequestStatus }
            : {}),
        }),
      )
    )
      setEntryContent(undefined)
  }

  const entryLabel =
    entry &&
    (variants.find((v) => v.id === entry.source.journalKindId)?.label ??
      journalTypeLabels[entry.type])
  const content = entry && (
    <div className="properties-form__content">
      <span>{entry.type === "decision_request" ? "Vraag" : "Inhoud"}</span>
      <RichTextField
        label={entry.type === "decision_request" ? "Vraag" : "Inhoud"}
        rows={Math.min(10, Math.max(4, entryContent.split("\n").length + 1))}
        value={entryContent}
        onChange={setEntryContent}
        onLeave={() => {
          if (entryContent !== entry.content)
            saveEntry({ content: entryContent })
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
            event.preventDefault()
            saveEntry({ content: entryContent })
          }
          if (event.key === "Escape") {
            event.preventDefault()
            event.stopPropagation()
            setEntryContent(undefined)
          }
        }}
      />
    </div>
  )
  const entryControls = (
    <>
      {entry && (
        <label>
          Type
          <select
            value={entry.source.journalKindId ?? entry.type}
            onChange={(event) => {
              const kind = variants.find((v) => v.id === event.target.value)
              run(
                () =>
                  journalService.convertEntry(
                    state,
                    entry.id,
                    kind?.base ?? (event.target.value as JournalEntryType),
                    { journalKindId: kind?.id },
                  ),
                true,
              )
            }}
          >
            {variants
              .filter((v) => !v.archived || entry.source.journalKindId === v.id)
              .map((v) => (
                <option key={v.id} value={v.id} disabled={v.archived}>
                  {v.label}
                </option>
              ))}
            {Object.entries(journalTypeLabels).map(([value, label]) => (
              <option value={value} key={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      )}
      {entry?.type === "action" ? (
        <label>
          Status
          <select
            value={entry.status}
            onChange={(event) =>
              saveEntry({ status: event.target.value as ActionStatus })
            }
          >
            {actionStatuses.map((status) => (
              <option key={status}>{status}</option>
            ))}
          </select>
        </label>
      ) : null}
      {entry?.type === "decision_request" ? (
        <label>
          Status
          <select
            disabled={entry.requestStatus === "decided"}
            value={entry.requestStatus ?? "pending"}
            onChange={(event) =>
              saveEntry({
                decisionRequestStatus: event.target.value as
                  "pending" | "decided" | "cancelled",
              })
            }
          >
            <option value="pending">Open</option>
            {entry.requestStatus === "decided" && (
              <option value="decided">{entry.resolutionLabel}</option>
            )}
            <option value="cancelled">Afgesloten zonder besluit</option>
          </select>
        </label>
      ) : null}
      {entry && (entry.type === "update" || entry.type === "decision") ? (
        <Button
          variant="tertiary"
          onClick={() =>
            run(() =>
              journalService.setUpdateCompleted(
                state,
                entry.id,
                !entry.completed,
              ),
            )
          }
        >
          {entryLabel} {entry.completed ? "heropenen" : "afsluiten"}
        </Button>
      ) : null}
    </>
  )
  // Project-level contributions (T-000) have no topic or topic planning.
  if (!topicModel) {
    if (!entry) return null
    return (
      <SidePanel
        compact={floating}
        title="Algemeen"
        ariaLabel="Entry-eigenschappen"
        className="journal-properties journal-properties--floating record-inspector"
        summary={`T-000 · ${entryLabel} · ${formatLocalDate(entry.date)}`}
        onOpenChange={(open) => {
          if (!open) onClose()
        }}
      >
        <div className="properties-form" data-dirty={dirty}>
          <FieldGroup scope="entry" title="Kernvelden">
            {content}
            {entryControls}
            {entry.createdBy && <p>Door {entry.createdBy.displayName}</p>}
          </FieldGroup>
        </div>
      </SidePanel>
    )
  }

  const saveTopic = (
    overrides: Partial<{
      title: string
      status: TopicStatus
      ownerActorId: UUID
      priority: Priority
    }> = {},
  ) => {
    if (
      run(() =>
        journalService.editTopic(state, topicModel.topic.id, {
          title: overrides.title ?? topicTitle,
          status: overrides.status ?? topicModel.topic.status,
          ...(overrides.ownerActorId || topicModel.topic.ownerActorId
            ? {
                ownerActorId:
                  overrides.ownerActorId ?? topicModel.topic.ownerActorId,
              }
            : {}),
          priority: overrides.priority ?? topicModel.topic.priority,
        }),
      )
    )
      setTopicTitle(undefined)
  }

  const saveTiming = () => {
    if (!timingStartDate || !timingEndDate) {
      onStatus("Vul een start- en einddatum in.", true)
      return
    }
    try {
      const result = planningService.saveTopicTiming(
        state,
        topicModel.topic.id,
        {
          startDate: timingStartDate as LocalDate,
          plannedEndDate: timingEndDate as LocalDate,
          progressPercent: topicModel.planning?.progressPercent ?? 0,
          status: topicModel.planning?.status ?? "Niet gestart",
          isMilestone: false,
        },
      )
      replaceDomainState(result.state)
      onStatus("Topicplanning opgeslagen")
    } catch (error) {
      onStatus(
        error instanceof Error ? error.message : "Planning opslaan mislukt",
        true,
      )
    }
  }

  const links = entry?.meetingLinks ?? topicModel.agendaLinks
  const history = state.records.evidence
    .filter(
      (item) =>
        item.audit.active &&
        item.type === "JournalHistory" &&
        item.objectId === (entry?.id ?? topicModel.topic.id),
    )
    .sort((left, right) =>
      right.audit.createdAt.localeCompare(left.audit.createdAt),
    )
  const sourceAction =
    entry?.type === "action"
      ? state.indices.actionById.get(entry.id)
      : undefined
  const actionHistory =
    entry?.type === "action"
      ? (state.indices.actionHistoryByAction.get(entry.id) ?? [])
      : []

  return (
    <SidePanel
      compact={floating}
      open
      className={`journal-properties${floating ? " journal-properties--floating record-inspector" : ""}`}
      ariaLabel={entry ? "Entry-eigenschappen" : "Topiceigenschappen"}
      title={entry ? `${entryLabel}-eigenschappen` : "Topiceigenschappen"}
      summary={
        entry
          ? `${entryLabel} · ${formatLocalDate(entry.date)} · ${topicDisplayId(topicModel.topic)}`
          : `${topicDisplayId(topicModel.topic)} · ${topicModel.topic.title}`
      }
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      closeLabel="Sluiten"
    >
      <div className="properties-form" data-dirty={dirty}>
        <FieldGroup scope={entry ? "entry" : "topic"} title="Kernvelden">
          {entry ? (
            content
          ) : (
            <>
              <label>
                Topicdatum
                <input
                  type="date"
                  key={topicModel.topic.id}
                  defaultValue={
                    topicModel.topic.journalDate ??
                    topicModel.topic.audit.createdAt.slice(0, 10)
                  }
                  onBlur={(event) => {
                    const field = event.currentTarget
                    if (!field.value || field.value === field.defaultValue) {
                      field.value = field.defaultValue
                      return
                    }
                    const date = field.value as LocalDate
                    const saved = run(() =>
                      journalService.setJournalDate(
                        useAppStore.getState().session!.state,
                        topicModel.topic.id,
                        date,
                      ),
                    )
                    if (saved) field.defaultValue = date
                    else field.value = field.defaultValue
                  }}
                />
              </label>
              <label>
                Titel
                <input
                  value={topicTitle}
                  onChange={(event) => setTopicTitle(event.target.value)}
                  onBlur={() => {
                    if (topicTitle !== topicModel.topic.title)
                      saveTopic({ title: topicTitle })
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      e.preventDefault()
                      e.stopPropagation()
                      setTopicTitle(undefined)
                    }
                  }}
                />
              </label>
            </>
          )}

          <section className="properties-section">
            {entry ? (
              <label>
                Topic
                <select
                  value={targetTopicId || topicModel.topic.id}
                  onChange={(event) =>
                    setTargetTopicId(event.target.value as UUID)
                  }
                >
                  <option value={topicModel.topic.id}>
                    {topicDisplayId(topicModel.topic)} {topicModel.topic.title}
                  </option>
                  {workspace.activeTopics
                    .filter((item) => item.topic.id !== topicModel.topic.id)
                    .map((item) => (
                      <option key={item.topic.id} value={item.topic.id}>
                        {topicDisplayId(item.topic)} {item.topic.title}
                      </option>
                    ))}
                </select>
              </label>
            ) : null}
            {entry ? (
              entryControls
            ) : (
              <label>
                Status
                <select
                  value={topicModel.topic.status}
                  onChange={(event) =>
                    saveTopic({ status: event.target.value as TopicStatus })
                  }
                >
                  {topicStatuses.map((status) => (
                    <option key={status}>{status}</option>
                  ))}
                </select>
              </label>
            )}
          </section>
        </FieldGroup>
        {(!entry ||
          entry.type === "action" ||
          entry.type === "decision_request") && (
          <FieldGroup
            scope={entry ? "entry" : "topic"}
            title="Aanvullende velden"
          >
            <section className="properties-section">
              <OptionalField
                entity={entry ? "other" : "topics"}
                name="ownerActorId"
              >
                <label>
                  Eigenaar{" "}
                  {entry?.type === "decision_request" ? "/ beslisser" : ""}
                  <select
                    value={ownerId ?? ""}
                    onChange={(event) => {
                      const ownerActorId = event.target.value as UUID
                      if (entry) saveEntry({ ownerActorId })
                      else saveTopic({ ownerActorId })
                    }}
                  >
                    <option value="">Niet toegewezen</option>
                    {owner && (!owner.active || !owner.audit.active) && (
                      <option value={owner.id}>
                        {owner.displayName} (inactief)
                      </option>
                    )}
                    {actors.map((actor) => (
                      <option value={actor.id} key={actor.id}>
                        {actor.displayName}
                      </option>
                    ))}
                  </select>
                </label>
              </OptionalField>
              {entry?.type === "action" || !entry ? (
                <OptionalField
                  entity={entry ? "actions" : "topics"}
                  name="priority"
                >
                  <label>
                    Prioriteit
                    <select
                      value={entry?.priority ?? topicModel.topic.priority}
                      onChange={(event) => {
                        const priority = event.target.value as Priority
                        if (entry) saveEntry({ priority })
                        else saveTopic({ priority })
                      }}
                    >
                      {priorities.map((priority) => (
                        <option key={priority}>{priority}</option>
                      ))}
                    </select>
                  </label>
                </OptionalField>
              ) : null}
              {entry?.type === "action" ||
              entry?.type === "decision_request" ? (
                <OptionalField
                  entity={entry.type === "action" ? "actions" : "other"}
                  name="deadline"
                >
                  <label>
                    Deadline
                    <input
                      type="date"
                      defaultValue={entry.dueDate}
                      onBlur={(event) =>
                        event.target.value &&
                        saveEntry({ dueDate: event.target.value as LocalDate })
                      }
                    />
                  </label>
                </OptionalField>
              ) : null}
              {sourceAction && (
                <OptionalField entity="actions" name="followUpDate">
                  <label>
                    Opvolgdatum
                    <ActionField
                      action={sourceAction}
                      field="followUpDate"
                      onSaved={onStatus}
                    />
                  </label>
                </OptionalField>
              )}
            </section>
          </FieldGroup>
        )}
        {!entry ? (
          <FieldGroup scope="topic" title="Planning">
            <label>
              Startdatum
              <input
                type="date"
                value={timingStartDate}
                onChange={(event) => setTimingStartDate(event.target.value)}
              />
            </label>
            <label>
              Einddatum
              <input
                type="date"
                value={timingEndDate}
                onChange={(event) => setTimingEndDate(event.target.value)}
              />
            </label>
            <Button variant="tertiary" onClick={saveTiming}>
              Datums opslaan
            </Button>
          </FieldGroup>
        ) : null}

        {!entry ? (
          <CustomFieldRecordEditor
            key={topicModel.topic.id}
            entity="topics"
            recordId={topicModel.topic.id}
          />
        ) : entry.type === "action" ? (
          <CustomFieldRecordEditor
            key={entry.id}
            entity="actions"
            recordId={entry.id}
          />
        ) : null}
        {!entry &&
          !processingMeetingId &&
          topicModel.topic.projectId &&
          topicModel.topic.status === "Open" && (
            <>
              <Button variant="secondary" onClick={() => setConvert(true)}>
                Topic naar project
              </Button>
              {convert && (
                <ConversionDialog
                  projectId={topicModel.topic.projectId}
                  topicId={topicModel.topic.id}
                  close={() => setConvert(false)}
                />
              )}
            </>
          )}
        <section className="properties-section">
          <h3>Vergadering</h3>
          {links.length ? (
            <ul className="properties-links">
              {links.map((link) => (
                <li key={link.evidence?.id ?? link.agendaItem?.id}>
                  <span>{link.meeting?.title ?? "Onbekend overleg"}</span>
                  <small>
                    {link.meeting ? formatLocalDate(link.meeting.date) : ""} ·{" "}
                    {link.status === "discussed"
                      ? "Besproken"
                      : link.status === "pending"
                        ? "In afwachting"
                        : "Ingepland"}
                  </small>
                </li>
              ))}
            </ul>
          ) : (
            <p>Nog niet aan een vergadering gekoppeld.</p>
          )}
          {workspace.project && (
            <div className="properties-inline-action">
              <select
                value={meetingId}
                onChange={(event) => setMeetingId(event.target.value)}
                aria-label="Vergadering kiezen"
              >
                <option value="">Kies vergadering...</option>
                {meetings.map((meeting) => (
                  <option key={meeting.id} value={meeting.id}>
                    {meeting.title} — {formatLocalDate(meeting.date)}
                  </option>
                ))}
              </select>
              <Button
                variant="tertiary"
                disabled={!meetingId}
                onClick={() =>
                  run(() =>
                    journalService.linkToMeeting(
                      state,
                      workspace.project!.id,
                      topicModel.topic.id,
                      entry ? objectTypeForEntry(entry.type) : "Topic",
                      entry?.id ?? topicModel.topic.id,
                      meetingId as UUID,
                    ),
                  )
                }
              >
                + Voeg toe
              </Button>
            </div>
          )}
        </section>

        {entry ? (
          <section className="properties-section properties-section--actions">
            <h3>Vervolg</h3>
            {targetTopicId && targetTopicId !== topicModel.topic.id ? (
              <Button
                variant="tertiary"
                onClick={() =>
                  run(
                    () =>
                      journalService.moveEntry(
                        state,
                        entry.id,
                        targetTopicId as UUID,
                      ),
                    true,
                  )
                }
              >
                Verplaats naar Topic
              </Button>
            ) : null}
            {entry.type === "decision_request" &&
            request?.status === "pending" ? (
              <div className="properties-inline-action">
                <label>
                  Genomen beslissing
                  <input
                    value={decisionText}
                    onChange={(event) => setDecisionText(event.target.value)}
                    placeholder="Beschrijf de beslissing..."
                  />
                </label>
                <Button
                  variant="tertiary"
                  disabled={!decisionText.trim()}
                  onClick={() =>
                    run(() =>
                      journalService.resolveDecisionRequest(
                        state,
                        entry.id,
                        topicModel.topic.id,
                        decisionText.trim(),
                      ),
                    )
                  }
                >
                  Los op met beslissing
                </Button>
              </div>
            ) : null}
            {entry.type !== "action" ? (
              <Button
                variant="tertiary"
                onClick={() =>
                  run(() =>
                    journalService.deriveAction(
                      state,
                      entry.id,
                      topicModel.topic.id,
                      entry.content,
                    ),
                  )
                }
              >
                Maak actie
              </Button>
            ) : null}
            {workspace.project && (
              <Button
                variant="tertiary"
                onClick={() =>
                  run(
                    () =>
                      journalService.promoteEntryToTopic(
                        state,
                        workspace.project!.id,
                        entry.id,
                        entry.content.split("\n")[0]!,
                      ),
                    true,
                  )
                }
              >
                Maak nieuw Topic hiervan
              </Button>
            )}
          </section>
        ) : (
          <form
            className="properties-section"
            onSubmit={(event: FormEvent) => {
              event.preventDefault()
              if (
                run(() =>
                  journalService.addDecisionRequest(
                    state,
                    workspace.project?.id,
                    "Topic",
                    topicModel.topic.id,
                    question,
                    requestedActorId ? [requestedActorId as UUID] : [],
                  ),
                )
              )
                setQuestion("")
            }}
          >
            <h3>Beslissing nodig</h3>
            <textarea
              rows={2}
              value={question}
              placeholder="Voeg beslissingsvraag toe"
              aria-label="Nieuwe beslissingsvraag"
              onChange={(event) => setQuestion(event.target.value)}
            />
            <select
              aria-label="Beslisser kiezen"
              value={requestedActorId}
              onChange={(event) => setRequestedActorId(event.target.value)}
            >
              <option value="">Nog niet toegewezen</option>
              {actors.map((actor) => (
                <option key={actor.id} value={actor.id}>
                  {actor.displayName}
                </option>
              ))}
            </select>
            <Button variant="tertiary">+ Voeg beslissingsvraag toe</Button>
          </form>
        )}

        <details className="properties-disclosure">
          <summary>{budgetEnabled ? "Planning en budget" : "Planning"}</summary>
          <dl>
            <dt>Planning</dt>
            <dd>
              {topicModel.planning
                ? formatLocalDate(topicModel.planning.plannedEndDate)
                : "Niet gepland"}
            </dd>
            {budgetEnabled && (
              <>
                <dt>Budgetrecords</dt>
                <dd>
                  {state.indices.budgetByTopic.get(topicModel.topic.id)
                    ?.length ?? 0}
                </dd>
              </>
            )}
          </dl>
        </details>
        <details className="properties-disclosure">
          <summary>Bijlagen en relaties</summary>
          <p>Geen bijlagen. Externe bestanden blijven lokale referenties.</p>
        </details>
        <details className="properties-disclosure">
          <summary>Historiek ({history.length + actionHistory.length})</summary>
          {[...history, ...actionHistory].length ? (
            <ul className="properties-history">
              {history.map((item) => (
                <li key={item.id}>
                  <span>{item.title}</span>
                  <time>
                    {new Date(item.audit.createdAt).toLocaleString("nl-BE")}
                  </time>
                </li>
              ))}
              {actionHistory.map((item) => (
                <li key={item.id}>
                  <span>
                    {customFieldNames.get(item.field) ??
                      (Object.hasOwn(actionFieldLabels, item.field)
                        ? actionFieldLabels[
                            item.field as keyof typeof actionFieldLabels
                          ]
                        : undefined) ??
                      item.field}
                    : {item.previousValue ?? "—"} → {item.newValue ?? "—"}
                  </span>
                  <time>
                    {new Date(item.changedAt).toLocaleString("nl-BE")}
                  </time>
                </li>
              ))}
            </ul>
          ) : (
            <p>Nog geen geregistreerde wijzigingen.</p>
          )}
        </details>
        <details className="properties-disclosure">
          <summary>Metadata</summary>
          <dl>
            <dt>Aangemaakt op</dt>
            <dd>
              {new Date(
                (entry?.source.audit ?? topicModel.topic.audit).createdAt,
              ).toLocaleString("nl-BE")}
            </dd>
            <dt>Laatst gewijzigd</dt>
            <dd>
              {new Date(
                (entry?.source.audit ?? topicModel.topic.audit).updatedAt,
              ).toLocaleString("nl-BE")}
            </dd>
          </dl>
        </details>
      </div>
    </SidePanel>
  )
}
