import { RichTextField } from "../journal/rich-text-field"
import { actorOptions } from "../../application/services/actor-types"
import { InspectorDismiss } from "../../design-system/components/inspector-dismiss"
import { OptionalField } from "../custom-fields/native-fields"
import { applyZodErrors } from "../../design-system/patterns/apply-form-errors"
import { CustomFieldInputs } from "../custom-fields/custom-field-inputs"
import {
  fieldsFor,
  saveCustomValues,
} from "../../application/services/customization-service"
import type { CustomFieldValues } from "../../domain"
import { useState, type KeyboardEvent } from "react"
import { flushSync } from "react-dom"
import { Controller, useForm, useWatch, type FieldPath } from "react-hook-form"
import {
  ActionManagementError,
  ActionManagementService,
  ProjectManagementError,
  ProjectManagementService,
  ProjectJournalService,
  type ActionContextType,
  type NormalizedDomainState,
} from "../../application/services"
import { useAppStore } from "../../app/state/app-store"
import { Button, SearchableSelect } from "../../design-system/components"
import { useEscapeKey, useUnsavedFormGuard } from "../../design-system/patterns"
import {
  actionStatuses,
  priorities,
  type Action,
  type Actor,
  type UUID,
} from "../../domain"
import { formatLocalDate } from "../../utils"
import {
  actorFormSchema,
  actorValuesToInput,
  type ActorFormValues,
} from "../projects/project-form-schema"
import {
  actionFormSchema,
  actionValuesToInput,
  actionValuesToUpdateInput,
  type ActionFormValues,
} from "./action-form-schema"
import "./actions.css"

const actionService = new ActionManagementService()
const projectService = new ProjectManagementService()
const journalService = new ProjectJournalService()

function actionValues(action?: Action, initialOwner?: UUID): ActionFormValues {
  return {
    title: action?.title ?? "",
    description: action?.description ?? "",
    ownerActorId: action?.ownerActorId ?? initialOwner ?? "",
    deadline: action?.deadline ?? "",
    followUpDate: action?.followUpDate ?? "",
    status: action?.status ?? "Open",
    priority: action?.priority ?? "Normaal",
    completedAt: action?.completedAt ?? "",
  }
}

interface InlineActorFormProps {
  onBack: () => void
  onSaved: (actor: Actor) => void
}

function InlineActorForm({ onBack, onSaved }: InlineActorFormProps) {
  const records = useAppStore((s) => s.session!.state.records)
  const replaceDomainState = useAppStore((state) => state.replaceDomainState)
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ActorFormValues>({
    defaultValues: {
      displayName: "",
      type: "Intern",
      email: "",
      organization: "",
      role: "",
      active: true,
    },
  })

  const submit = handleSubmit((values) => {
    const parsed = actorFormSchema.safeParse(values)
    if (!parsed.success) {
      applyZodErrors(parsed.error.issues, setError)
      return
    }
    const state = useAppStore.getState().session?.state
    if (!state) return
    try {
      const result = projectService.createActor(
        state,
        actorValuesToInput(parsed.data),
      )
      flushSync(() => replaceDomainState(result.state))
      onSaved(result.record)
    } catch (error) {
      if (error instanceof ProjectManagementError) {
        for (const issue of error.issues) {
          setError(issue.field as FieldPath<ActorFormValues>, {
            message: issue.message,
          })
        }
      }
    }
  })

  return (
    <div className="action-panel__actor">
      <header>
        <div>
          <span>Actiecontext blijft bewaard</span>
          <h2 id="action-panel-title">Nieuwe actor</h2>
        </div>
        <Button variant="tertiary" onClick={onBack}>
          Terug
        </Button>
      </header>
      <p>
        De nieuwe actor wordt lokaal bewaard en meteen als eigenaar
        geselecteerd.
      </p>
      <form onSubmit={(event) => void submit(event)} noValidate>
        <label>
          <span>Naam</span>
          <input
            autoFocus
            autoComplete="off"
            {...register("displayName")}
            aria-invalid={Boolean(errors.displayName)}
          />
          {errors.displayName ? (
            <small role="alert">{errors.displayName.message}</small>
          ) : null}
        </label>
        <label>
          <span>Type</span>
          <select {...register("type")}>
            {actorOptions(records).map((type) => (
              <option key={type.key} value={type.key}>
                {type.label}
              </option>
            ))}
          </select>
        </label>
        <OptionalField entity="actors" name="email">
          <label>
            <span>E-mail</span>
            <input type="email" autoComplete="off" {...register("email")} />
            {errors.email ? (
              <small role="alert">{errors.email.message}</small>
            ) : null}
          </label>
        </OptionalField>
        <OptionalField entity="actors" name="organization">
          <label>
            <span>Organisatie</span>
            <input {...register("organization")} />
          </label>
        </OptionalField>
        <OptionalField entity="actors" name="role">
          <label>
            <span>Rol</span>
            <input {...register("role")} />
          </label>
        </OptionalField>
        <label className="action-panel__checkbox">
          <input
            className="actor-toggle"
            role="switch"
            type="checkbox"
            {...register("active")}
          />
          <span>Actieve actor</span>
        </label>
        <div className="action-panel__footer">
          <Button type="submit" disabled={isSubmitting}>
            Actor opslaan
          </Button>
          <Button variant="tertiary" onClick={onBack}>
            Annuleren
          </Button>
        </div>
      </form>
    </div>
  )
}

export interface ActionPanelProps {
  initialOwner?: UUID
  journalTitle?: boolean
  objectType?: ActionContextType
  objectId?: UUID
  actionId?: UUID
  sourceMeetingId?: UUID
  contextLabel: string
  onClose: () => void
  onSaved?: (action: Action) => void
}

export function ActionPanel(props: ActionPanelProps) {
  return <ActionEditor key={props.actionId ?? props.objectId} {...props} />
}

function ActionEditor({
  initialOwner,
  journalTitle,
  objectType,
  objectId,
  actionId,
  sourceMeetingId,
  contextLabel,
  onClose,
  onSaved,
}: ActionPanelProps) {
  const session = useAppStore((state) => state.session)
  const replaceDomainState = useAppStore((state) => state.replaceDomainState)
  const [undo, setUndo] = useState<{
    before: NormalizedDomainState
    after: NormalizedDomainState
  }>()
  const [actorMode, setActorMode] = useState(false)
  const [meetingId, setMeetingId] = useState("")
  const [journalFeedback, setJournalFeedback] = useState("")
  const action = actionId
    ? session?.state.indices.actionById.get(actionId)
    : undefined
  const [customValues, setCustomValues] = useState<CustomFieldValues>(
    action?.customFields ?? {},
  )
  const [customError, setCustomError] = useState("")
  const activeActors =
    session?.state.records.actors.filter(
      (actor) =>
        (actor.active && actor.audit.active) ||
        actor.id === action?.ownerActorId,
    ) ?? []
  const topic =
    action?.objectType === "Topic"
      ? session?.state.indices.topicById.get(action.objectId)
      : undefined
  const scheduledIds = new Set(
    (action
      ? (session?.state.indices.agendaItemsByObject.get(
          "Action:" + action.id,
        ) ?? [])
      : []
    )
      .filter((i) => i.audit.active)
      .map((i) => i.meetingId),
  )
  const availableMeetings = topic
    ? session!.state.records.meetings
        .filter(
          (meeting) =>
            meeting.audit.active &&
            meeting.status === "Concept" &&
            !scheduledIds.has(meeting.id) &&
            (meeting.scopeType === "Portfolio" ||
              (meeting.scopeType === "Project" &&
                meeting.scopeId === topic.projectId) ||
              (meeting.scopeType === "Cluster" &&
                meeting.scopeId ===
                  session!.state.indices.projectById.get(topic.projectId!)
                    ?.clusterId) ||
              (meeting.scopeType === "Hoofdstuk" &&
                meeting.scopeId ===
                  session!.state.indices.projectById.get(topic.projectId!)
                    ?.chapterId)),
        )
        .sort((left, right) => left.date.localeCompare(right.date))
    : []
  const legacyLinks = action
    ? session!.state.records.evidence.flatMap((evidence) => {
        if (
          !evidence.audit.active ||
          evidence.type !== "MeetingLink" ||
          evidence.objectType !== "Action" ||
          evidence.objectId !== action.id ||
          !evidence.description
        )
          return []
        try {
          const linkedId = (
            JSON.parse(evidence.description) as { meetingId?: UUID }
          ).meetingId
          const meeting = linkedId
            ? session!.state.indices.meetingById.get(linkedId)
            : undefined
          return meeting ? [meeting] : []
        } catch {
          return []
        }
      })
    : []
  const linkedMeetings =
    session?.state.records.meetings.filter(
      (m) =>
        m.audit.active &&
        (scheduledIds.has(m.id) || legacyLinks.some((l) => l.id === m.id)),
    ) ?? []
  const {
    register,
    handleSubmit,
    setError,
    setValue,
    reset,
    control,
    formState: { errors, isSubmitting, isDirty, dirtyFields },
  } = useForm<ActionFormValues>({
    values: actionValues(action, initialOwner),
    resetOptions: { keepDirtyValues: true },
  })
  const status = useWatch({ control, name: "status" })
  useEscapeKey(actorMode ? () => setActorMode(false) : onClose)

  const customDirty =
    JSON.stringify(customValues) !== JSON.stringify(action?.customFields ?? {})
  const { allowNextNavigation } = useUnsavedFormGuard(isDirty || customDirty)
  if (!session || (actionId && !action)) return null
  const canUndo =
    !!action && undo?.after === session.state && !isDirty && !customDirty
  function restore() {
    if (
      !action ||
      !undo ||
      !canUndo ||
      useAppStore.getState().session?.state !== undo.after
    )
      return
    const original = undo.before.indices.actionById.get(action.id)
    if (!original) return
    replaceDomainState(undo.before)
    reset(actionValues(original), { keepDirtyValues: false })
    setCustomValues(original.customFields ?? {})
    setUndo(undefined)
    setCustomError("")
  }

  const submit = handleSubmit((values) => {
    const parsed = actionFormSchema.safeParse(values)
    if (!parsed.success) {
      applyZodErrors(parsed.error.issues, setError)
      return
    }
    const state = useAppStore.getState().session?.state
    if (!state) return
    try {
      const result = action
        ? actionService.updateAction(
            state,
            action.id,
            actionValuesToUpdateInput(parsed.data),
          )
        : objectType && objectId
          ? actionService.createAction(
              state,
              actionValuesToInput(parsed.data, {
                objectType,
                objectId,
                ...(sourceMeetingId ? { sourceMeetingId } : {}),
              }),
            )
          : undefined
      if (!result) return
      const nextState = fieldsFor(result.state.records, "actions").length
        ? saveCustomValues(
            result.state,
            "actions",
            result.record.id,
            customValues,
          )
        : result.state
      flushSync(() => replaceDomainState(nextState))
      setCustomError("")
      if (action) setUndo({ before: state, after: nextState })
      reset(actionValues(result.record), { keepDirtyValues: false })
      onSaved?.(result.record)
      if (!action) {
        allowNextNavigation()
        onClose()
      }
    } catch (error) {
      setCustomError(
        error instanceof Error ? error.message : "Opslaan mislukt.",
      )
      if (error instanceof ActionManagementError) {
        for (const issue of error.issues) {
          setError(issue.field as FieldPath<ActionFormValues>, {
            message: issue.message,
          })
        }
      }
    }
  })

  function shortcutSubmit(event: KeyboardEvent<HTMLFormElement>) {
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
      event.preventDefault()
      event.currentTarget.requestSubmit()
    }
  }

  function linkToMeeting() {
    if (!action || !topic?.projectId || !meetingId) return
    try {
      const state = useAppStore.getState().session?.state
      if (!state) return
      const result = journalService.linkToMeeting(
        state,
        topic.projectId,
        topic.id,
        "Action",
        action.id,
        meetingId as UUID,
      )
      replaceDomainState(result.state)
      setJournalFeedback(result.message)
      setMeetingId("")
    } catch (error) {
      setJournalFeedback(
        error instanceof Error ? error.message : "Overleg koppelen mislukt",
      )
    }
  }

  return (
    <aside
      className="action-panel record-inspector"
      role="dialog"
      aria-modal="false"
      aria-labelledby="action-panel-title"
    >
      {actorMode ? (
        <InlineActorForm
          onBack={() => setActorMode(false)}
          onSaved={(actor) => {
            setValue("ownerActorId", actor.id, {
              shouldDirty: true,
              shouldValidate: true,
            })
            setActorMode(false)
          }}
        />
      ) : (
        <>
          <header className="action-panel__header">
            <div>
              <span>{action ? action.code : "Nieuwe actie"}</span>
              <h2 id="action-panel-title">
                {action ? "Actie bewerken" : "Actie toevoegen"}
              </h2>
              <p>{contextLabel}</p>
              {canUndo && (
                <div role="status">
                  Opgeslagen ·{" "}
                  <Button variant="tertiary" onClick={restore}>
                    Ongedaan maken
                  </Button>
                </div>
              )}
            </div>
            <InspectorDismiss
              onClick={onClose}
              aria-label="Actiepaneel sluiten"
            />
          </header>
          <form
            className="action-panel__form"
            data-dirty={isDirty || customDirty}
            onBlur={(e) => {
              if (
                !action ||
                !isDirty ||
                isSubmitting ||
                customDirty ||
                dirtyFields.status ||
                dirtyFields.completedAt ||
                actorMode
              )
                return
              if (
                e.relatedTarget instanceof HTMLElement &&
                e.relatedTarget.closest("button,a,summary") &&
                !e.relatedTarget.closest(".action-panel__primary")
              )
                return
              if (
                e.target.closest(".journal-input") &&
                e.relatedTarget instanceof Node &&
                e.target.closest(".journal-input")?.contains(e.relatedTarget)
              )
                return
              if (
                e.target.matches("input[name],textarea[name],select[name]") ||
                e.target.closest(".journal-input")
              )
                void submit()
            }}
            onSubmit={(event) => void submit(event)}
            onKeyDown={shortcutSubmit}
            noValidate
          >
            <div className="action-panel__primary">
              {journalTitle && action ? (
                <div className="properties-form__content">
                  <span>Titel</span>
                  <Controller
                    control={control}
                    name="title"
                    render={({ field }) => (
                      <RichTextField
                        label="Titel"
                        rows={2}
                        value={field.value}
                        onChange={field.onChange}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && (e.ctrlKey || e.metaKey))
                            e.preventDefault()
                          if (e.key === "Escape") {
                            e.preventDefault()
                            e.stopPropagation()
                            field.onChange(action.title)
                          }
                        }}
                      />
                    )}
                  />
                  {errors.title && (
                    <small role="alert">{errors.title.message}</small>
                  )}
                </div>
              ) : (
                <label>
                  <span>Titel</span>
                  <input
                    autoFocus
                    {...register("title")}
                    aria-invalid={Boolean(errors.title)}
                  />
                  {errors.title ? (
                    <small role="alert">{errors.title.message}</small>
                  ) : null}
                </label>
              )}
              <SearchableSelect
                label="Eigenaar"
                emptyLabel="Kies een eigenaar"
                options={activeActors.map((actor) => ({
                  value: actor.id,
                  label:
                    actor.displayName +
                    (actor.active && actor.audit.active ? "" : " (inactief)"),
                }))}
                action={
                  <Button variant="tertiary" onClick={() => setActorMode(true)}>
                    + Nieuwe actor
                  </Button>
                }
                aria-invalid={Boolean(errors.ownerActorId)}
                error={
                  errors.ownerActorId ? (
                    <small role="alert">{errors.ownerActorId.message}</small>
                  ) : null
                }
                {...register("ownerActorId")}
              />
              <OptionalField entity="actions" name="deadline">
                <label>
                  <span>
                    Deadline <em>optioneel</em>
                  </span>
                  <input type="date" {...register("deadline")} />
                </label>
              </OptionalField>
              <OptionalField entity="actions" name="followUpDate">
                <label>
                  <span>
                    Opvolgdatum <em>optioneel</em>
                  </span>
                  <input type="date" {...register("followUpDate")} />
                  {errors.followUpDate && (
                    <small role="alert">{errors.followUpDate.message}</small>
                  )}
                </label>
              </OptionalField>
            </div>

            <details className="action-panel__details" open={Boolean(action)}>
              <summary>Meer details</summary>
              <div>
                <OptionalField entity="actions" name="description">
                  <label>
                    <span>Omschrijving</span>
                    <textarea rows={5} {...register("description")} />
                  </label>
                </OptionalField>
                <label>
                  <span>Status</span>
                  <select {...register("status")}>
                    {actionStatuses.map((value) => (
                      <option key={value}>{value}</option>
                    ))}
                  </select>
                </label>
                <OptionalField entity="actions" name="priority">
                  <label>
                    <span>Prioriteit</span>
                    <select {...register("priority")}>
                      {priorities.map((value) => (
                        <option key={value}>{value}</option>
                      ))}
                    </select>
                  </label>
                </OptionalField>
                {status === "Afgerond" ? (
                  <label>
                    <span>
                      Afronddatum <em>leeg = vandaag</em>
                    </span>
                    <input type="date" {...register("completedAt")} />
                  </label>
                ) : null}
              </div>
            </details>

            {action && topic ? (
              <section className="action-panel__journal-context">
                <h3>Projectjournaal</h3>
                <p>
                  Topic {topic.code} · {topic.title}
                </p>
                {linkedMeetings.length ? (
                  <ul>
                    {linkedMeetings.map((meeting) => (
                      <li key={meeting.id}>
                        <span>{meeting.title}</span>
                        <small>{formatLocalDate(meeting.date)}</small>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p>Nog niet aan een vergadering gekoppeld.</p>
                )}
                <div>
                  <label>
                    <span>Topic en actie koppelen</span>
                    <select
                      aria-label="Vergadering kiezen"
                      value={meetingId}
                      onChange={(event) => setMeetingId(event.target.value)}
                    >
                      <option value="">Kies vergadering...</option>
                      {availableMeetings.map((meeting) => (
                        <option key={meeting.id} value={meeting.id}>
                          {meeting.title} — {formatLocalDate(meeting.date)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <Button
                    variant="tertiary"
                    disabled={!meetingId}
                    onClick={linkToMeeting}
                  >
                    + Voeg toe
                  </Button>
                </div>
                {journalFeedback ? (
                  <small role="status">{journalFeedback}</small>
                ) : null}
              </section>
            ) : null}

            <CustomFieldInputs
              fields={fieldsFor(session.state.records, "actions")}
              values={customValues}
              onChange={setCustomValues}
            />
            {customError ? <p role="alert">{customError}</p> : null}
            <div className="action-panel__footer">
              <small>Ctrl/Cmd + Enter om op te slaan · Esc om te sluiten</small>
              <Button type="submit" disabled={isSubmitting}>
                {action ? "Wijzigingen opslaan" : "Actie opslaan"}
              </Button>
              <Button variant="tertiary" onClick={onClose}>
                Annuleren
              </Button>
            </div>
          </form>
        </>
      )}
    </aside>
  )
}
