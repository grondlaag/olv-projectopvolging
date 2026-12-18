import { actorTypeLabel } from "../../application/services/actor-types"
import { planMeeting } from "../../application/services/meeting-calendar"
import { OptionalField } from "../custom-fields/native-fields"
import {
  carriedAgenda,
  nextDay,
  followingDate,
  followingTitle,
  followingNumber,
} from "../../application/queries/meeting-series"
import { assignableMeetingActor } from "../../application/services/meeting-management-service"
import { CustomFieldInputs } from "../custom-fields/custom-field-inputs"
import {
  fieldsFor,
  saveCustomValues,
} from "../../application/services/customization-service"
import type { CustomFieldValues } from "../../domain"
import { useState } from "react"
import { useForm, useWatch, type FieldPath } from "react-hook-form"
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom"
import {
  MeetingManagementError,
  MeetingManagementService,
  type MeetingInput,
} from "../../application/services"
import { useAppStore } from "../../app/state/app-store"
import { safeReturnTo } from "../../app/routing"
import {
  Button,
  EmptyState,
  ErrorState,
  ModuleHeading,
  SearchableSelect,
} from "../../design-system/components"
import {
  UnsavedFormDialog,
  useUnsavedFormGuard,
} from "../../design-system/patterns"
import {
  meetingScopeTypes,
  type Actor,
  type Meeting,
  type MeetingScopeType,
  type UUID,
} from "../../domain"
import { todayAsLocalDate, formatLocalDate, searchFor } from "../../utils"
import { InlineActorPanel } from "../projects/inline-actor-panel"
import {
  meetingFormSchema,
  meetingValuesToInput,
  type MeetingFormValues,
} from "./meeting-form-schema"
import "./meetings.css"

const meetingService = new MeetingManagementService()

function emptyValues(type = "Projectoverleg"): MeetingFormValues {
  return {
    type,
    scopeType: "Project",
    scopeId: "",
    number: "",
    title: "",
    date: todayAsLocalDate(),
    chairActorId: "",
    reporterActorId: "",
    nextMeetingDate: "",
    participantActorIds: [],
  }
}

function meetingValues(
  meeting: Meeting,
  participantActorIds: readonly UUID[],
): MeetingFormValues {
  return {
    cadence: meeting.cadence ?? "",
    type: meeting.type,
    scopeType: meeting.scopeType,
    scopeId: meeting.scopeId ?? "",
    number: meeting.number ?? "",
    title: meeting.title,
    date: meeting.date,
    chairActorId: meeting.chairActorId ?? "",
    reporterActorId: meeting.reporterActorId ?? "",
    nextMeetingDate: meeting.nextMeetingDate ?? "",
    participantActorIds: [...participantActorIds],
  }
}

function applyServiceErrors(
  error: MeetingManagementError,
  setError: ReturnType<typeof useForm<MeetingFormValues>>["setError"],
) {
  for (const issue of error.issues) {
    setError(issue.field as FieldPath<MeetingFormValues>, {
      message: issue.message,
    })
  }
}

export function MeetingFormPage() {
  const { meetingId } = useParams<{ meetingId?: string }>()
  const navigate = useNavigate()
  const [searchParameters] = useSearchParams()
  const session = useAppStore((state) => state.session)
  const replaceDomainState = useAppStore((state) => state.replaceDomainState)
  const setImportPanelOpen = useAppStore((state) => state.setImportPanelOpen)
  const [count, setCount] = useState("1")
  const [actorPanel, setActorPanel] = useState(false)
  const [participantSearch, setParticipantSearch] = useState("")
  const followUpSourceId = !meetingId
    ? (searchParameters.get("vervolgVan") as UUID | null)
    : null
  const meeting = meetingId
    ? session?.state.indices.meetingById.get(meetingId as UUID)
    : undefined
  const [customValues, setCustomValues] = useState<CustomFieldValues>(
    meeting?.customFields ?? {},
  )
  const [customDirty, setCustomDirty] = useState(false)
  const [customError, setCustomError] = useState("")
  const followUpSource = followUpSourceId
    ? session?.state.indices.meetingById.get(followUpSourceId)
    : undefined
  const previous =
    followUpSource ??
    (meeting?.sourceMeetingId
      ? session?.state.indices.meetingById.get(meeting.sourceMeetingId)
      : undefined)
  const suggestedDate = followUpSource ? followingDate(followUpSource) : ""
  const carriedCount =
    followUpSource && session
      ? carriedAgenda(session.state, followUpSource).length
      : 0
  const requestedScopeType = searchParameters.get("scopeType")
  const initialScopeType = meetingScopeTypes.includes(
    requestedScopeType as MeetingScopeType,
  )
    ? (requestedScopeType as MeetingScopeType)
    : undefined
  const initialScopeId = searchParameters.get("scopeId") as UUID | null
  const initialScopeExists =
    initialScopeType === "Project"
      ? Boolean(
          initialScopeId &&
          session?.state.indices.projectById.has(initialScopeId),
        )
      : initialScopeType === "Cluster"
        ? Boolean(
            initialScopeId &&
            session?.state.indices.clusterById.has(initialScopeId),
          )
        : initialScopeType === "Hoofdstuk"
          ? Boolean(
              initialScopeId &&
              session?.state.indices.chapterById.has(initialScopeId),
            )
          : initialScopeType === "Portfolio"
  const template = meeting ?? followUpSource
  const allParticipants = template
    ? (session?.state.indices.meetingParticipantsByMeeting.get(template.id) ??
      [])
    : []
  const activeId = (id?: UUID) =>
    session ? assignableMeetingActor(session.state, id) : undefined
  const participants = allParticipants.filter((p) => activeId(p.actorId))
  const archived = meeting
    ? allParticipants.filter((p) => !activeId(p.actorId))
    : []
  const meetingTypes = (session?.state.records.choiceLists ?? [])
    .filter(
      (choice) =>
        choice.listKey === "meeting-type" &&
        choice.active &&
        choice.audit.active,
    )
    .sort((left, right) => left.order - right.order)
  const defaultType =
    meetingTypes.find(
      (choice) =>
        choice.valueKey === "projectoverleg" ||
        choice.label === "Projectoverleg",
    )?.label ?? meetingTypes[0]?.label
  const templateRoles = {
    chairActorId: activeId(template?.chairActorId) ?? "",
    reporterActorId: activeId(template?.reporterActorId) ?? "",
  }
  const {
    register,
    getValues,
    handleSubmit,
    setError,
    setValue,
    control,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<MeetingFormValues>({
    defaultValues: meeting
      ? {
          ...meetingValues(
            meeting,
            participants.map((item) => item.actorId),
          ),
          ...templateRoles,
        }
      : followUpSource
        ? {
            ...meetingValues(
              followUpSource,
              participants.map((item) => item.actorId),
            ),
            ...templateRoles,
            number: followingNumber(
              followUpSource.number,
              followUpSource.date,
              suggestedDate,
            ),
            title: followingTitle(followUpSource, suggestedDate),
            date: suggestedDate,
            nextMeetingDate: "",
          }
        : initialScopeType && initialScopeExists
          ? {
              ...emptyValues(defaultType),
              scopeType: initialScopeType,
              scopeId:
                initialScopeType === "Portfolio" ? "" : (initialScopeId ?? ""),
            }
          : emptyValues(defaultType),
  })
  const { blocker, allowNextNavigation } = useUnsavedFormGuard(
    isDirty || customDirty,
  )
  const number = useWatch({ control, name: "number" })
  const cadence = useWatch({ control, name: "cadence" })
  const date = useWatch({ control, name: "date" })
  const nextNumber =
    number && date && cadence
      ? followingNumber(
          number,
          date,
          followingDate({ date, cadence } as Meeting),
        )
      : ""
  const scopeType = useWatch({ control, name: "scopeType" })
  const participantIds = useWatch({
    control,
    name: "participantActorIds",
  })

  if (!session) {
    return (
      <EmptyState
        title="Open eerst een projectgegevensbestand"
        description="Overleg wordt binnen de actieve lokale gegevenssessie beheerd."
        action={
          <Button onClick={() => setImportPanelOpen(true)}>
            JSON openen of nieuw starten
          </Button>
        }
      />
    )
  }
  if (meetingId && !meeting) {
    return (
      <ErrorState
        title="Overleg niet gevonden"
        description="Dit overleg-ID bestaat niet in de geopende gegevensset."
      />
    )
  }
  if (followUpSourceId && !followUpSource) {
    return (
      <ErrorState
        title="Bronoverleg niet gevonden"
        description="Maak het vervolgoverleg opnieuw vanuit een bestaand overlegdossier."
      />
    )
  }
  if (
    (meeting && !meeting.audit.active) ||
    (followUpSource && !followUpSource.audit.active)
  )
    return (
      <ErrorState
        title="Gearchiveerd overleg"
        description="Bekijk of herstel dit overleg via Overleg → Archief."
      />
    )
  if (meeting?.status === "Definitief") {
    return (
      <ErrorState
        title="Definitief overleg is alleen-lezen"
        description="Maak vanuit het overlegdossier een nieuwe verslagrevisie voor een correctie."
      />
    )
  }

  const activeActors = session.state.records.actors
    .filter((actor) => actor.active && actor.audit.active)
    .sort((left, right) =>
      left.displayName.localeCompare(right.displayName, "nl"),
    )
  const matchActor = searchFor(participantSearch)
  const visibleActors = activeActors.filter((a) =>
    matchActor(
      a.displayName,
      a.organization,
      actorTypeLabel(session.state.records, a.type),
    ),
  )
  const scopeOptions =
    scopeType === "Hoofdstuk"
      ? session.state.records.chapters.map((item) => ({
          id: item.id,
          label: `${item.code} · ${item.title}`,
        }))
      : scopeType === "Cluster"
        ? session.state.records.clusters.map((item) => ({
            id: item.id,
            label: `${item.code} · ${item.title}`,
          }))
        : scopeType === "Project"
          ? session.state.records.projects.map((item) => ({
              id: item.id,
              label: `${item.code} · ${item.title}`,
            }))
          : []

  const submit = handleSubmit((values) => {
    const parsed = meetingFormSchema.safeParse(values)
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = issue.path[0]
        if (typeof field === "string") {
          setError(field as FieldPath<MeetingFormValues>, {
            message: issue.message,
          })
        }
      }
      return
    }
    const latest = useAppStore.getState().session?.state
    if (!latest) return
    const input = meetingValuesToInput(parsed.data)
    const participantByActor = new Map(
      participants.map((item) => [item.actorId, item]),
    )
    const preservedInput: MeetingInput = {
      ...input,
      ...((meeting?.sourceMeetingId ?? followUpSource?.id)
        ? { sourceMeetingId: meeting?.sourceMeetingId ?? followUpSource!.id }
        : {}),
      participants: input.participants.map((participant) => ({
        ...participant,
        role: participantByActor.get(participant.actorId)?.role ?? "",
        attended: meeting
          ? (participantByActor.get(participant.actorId)?.attended ?? false)
          : false,
      })),
    }
    try {
      const result = meeting
        ? meetingService.updateMeeting(latest, meeting.id, preservedInput)
        : meetingService.createMeeting(latest, preservedInput)
      const current = fieldsFor(result.state.records, "meetings").length
        ? saveCustomValues(
            result.state,
            "meetings",
            result.record.id,
            customValues,
          )
        : result.state
      if (
        !meeting &&
        result.record.cadence &&
        (!Number.isInteger(Number(count)) ||
          Number(count) < 1 ||
          Number(count) > 53)
      )
        throw Error("Kies 1 tot 53 overlegmomenten.")
      replaceDomainState(
        !meeting && result.record.cadence && Number(count) > 1
          ? planMeeting(
              current,
              result.record.id,
              followingDate(result.record),
              Number(count) - 1,
            )
          : current,
      )
      allowNextNavigation()
      navigate(
        meeting
          ? safeReturnTo(
              searchParameters.get("returnTo"),
              `/meetings/${result.record.id}`,
            )
          : `/meetings/${result.record.id}`,
        { state: { saved: true } },
      )
    } catch (error) {
      setCustomError(
        error instanceof Error ? error.message : "Opslaan mislukt.",
      )
      if (error instanceof MeetingManagementError) {
        applyServiceErrors(error, setError)
      }
    }
  })

  function selectNewActor(actor: Actor) {
    setValue(
      "participantActorIds",
      [...new Set([...(participantIds ?? []), actor.id])],
      { shouldDirty: true },
    )
    setActorPanel(false)
  }

  return (
    <article className="meeting-form-page">
      <ModuleHeading
        title={
          meeting
            ? "Overleg bewerken"
            : followUpSource
              ? "Vervolgoverleg maken"
              : "Nieuw overleg"
        }
      >
        <Link to="/meetings" aria-label="Terug naar overleg">
          ← Overleg
        </Link>
      </ModuleHeading>
      {followUpSource ? (
        <aside className="meeting-follow-up-context">
          <span>Vervolg op</span>
          <Link to={`/meetings/${followUpSource.id}`}>
            {followUpSource.title}
          </Link>
          <small>
            {formatLocalDate(followUpSource.date)} ·{" "}
            {carriedCount === 1
              ? "1 punt gaat mee"
              : carriedCount + " punten gaan mee"}
          </small>
        </aside>
      ) : null}

      <form
        className="meeting-form"
        onSubmit={(event) => void submit(event)}
        noValidate
      >
        <section>
          <header>
            <span>01</span>
            <div>
              <h2>Identiteit en moment</h2>
              <p>
                Type groepeert gelijkaardige overleggen, zoals werfoverleg of
                bouwoverleg.
              </p>
            </div>
          </header>
          <div className="meeting-form__grid">
            <label>
              <span>Type</span>
              <input
                list="meeting-type-options"
                {...register("type")}
                aria-invalid={Boolean(errors.type)}
              />
              <datalist id="meeting-type-options">
                {meetingTypes.map((choice) => (
                  <option value={choice.label} key={choice.id} />
                ))}
              </datalist>
              {errors.type ? (
                <small role="alert">{errors.type.message}</small>
              ) : null}
            </label>
            <OptionalField entity="meetings" name="number">
              <label>
                <span>
                  Nummer <em>optioneel</em>
                </span>
                <input
                  placeholder="bv. BO-001"
                  {...register("number")}
                  aria-invalid={!!errors.number}
                />
                {cadence && !meeting && (
                  <small>
                    {nextNumber
                      ? "Volgend nummer " + nextNumber
                      : "Met BO-001 telt de reeks automatisch door."}
                  </small>
                )}
                {errors.number && (
                  <small role="alert">{errors.number.message}</small>
                )}
              </label>
            </OptionalField>
            <label className="meeting-form__wide">
              <span>Titel</span>
              <input
                {...register("title")}
                aria-invalid={Boolean(errors.title)}
              />
              {errors.title ? (
                <small role="alert">{errors.title.message}</small>
              ) : null}
            </label>
            <label>
              <span>Herhaling</span>
              <select {...register("cadence")}>
                <option value="">Eenmalig</option>
                <option value="week">Wekelijks</option>
                <option value="fortnight">Om de twee weken</option>
                <option value="month">Maandelijks</option>
              </select>
            </label>
            {cadence && !meeting && (
              <label>
                <span>Aantal momenten</span>
                <input
                  type="number"
                  value={count}
                  min="1"
                  max="53"
                  onChange={(e) => setCount(e.target.value)}
                />
                <small>Inclusief dit overleg.</small>
              </label>
            )}
            <label>
              <span>Datum</span>
              <input
                type="date"
                required
                aria-label="Datum"
                min={previous ? nextDay(previous.date) : undefined}
                aria-invalid={!!errors.date}
                {...register("date", {
                  onChange: (event) => {
                    if (
                      previous &&
                      getValues("title") === followingTitle(previous, date)
                    )
                      setValue(
                        "title",
                        followingTitle(previous, event.target.value),
                        { shouldDirty: true },
                      )
                    if (
                      previous &&
                      getValues("number") ===
                        followingNumber(previous.number, previous.date, date)
                    )
                      setValue(
                        "number",
                        followingNumber(
                          previous.number,
                          previous.date,
                          event.target.value,
                        ),
                        { shouldDirty: true },
                      )
                  },
                })}
              />
              {previous && !errors.date && (
                <small>
                  Kies een datum na {formatLocalDate(previous.date)}.
                </small>
              )}
              {errors.date ? (
                <small role="alert">{errors.date.message}</small>
              ) : null}
            </label>
            <label>
              <span>
                Volgend overleg <em>optioneel</em>
              </span>
              <input
                type="date"
                min={date ? nextDay(date) : undefined}
                aria-invalid={!!errors.nextMeetingDate}
                {...register("nextMeetingDate")}
              />
              {errors.nextMeetingDate && (
                <small role="alert">{errors.nextMeetingDate.message}</small>
              )}
            </label>
          </div>
        </section>

        <section>
          <header>
            <span>02</span>
            <div>
              <h2>Scope</h2>
              <p>
                De scope bepaalt welke records relevant zijn voor de agenda.
              </p>
            </div>
          </header>
          <div className="meeting-form__grid">
            <label>
              <span>Scopetype</span>
              <select
                {...register("scopeType")}
                onChange={(event) => {
                  register("scopeType").onChange(event)
                  setValue("scopeId", "", { shouldDirty: true })
                }}
              >
                {meetingScopeTypes.map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </label>
            {scopeType === "Portfolio" ? (
              <div className="meeting-form__fixed">
                <span>Scope</span>
                <strong>Volledig portfolio</strong>
              </div>
            ) : (
              <SearchableSelect
                label="Scope"
                emptyLabel="Kies een scope"
                options={scopeOptions.map((option) => ({
                  value: option.id,
                  label: option.label,
                }))}
                aria-invalid={Boolean(errors.scopeId)}
                error={
                  errors.scopeId ? (
                    <small role="alert">{errors.scopeId.message}</small>
                  ) : null
                }
                {...register("scopeId")}
              />
            )}
          </div>
        </section>

        <section>
          <header>
            <span>03</span>
            <div>
              <h2>Rollen en deelnemers</h2>
              <p>Zoek op naam of organisatie en vink de deelnemers aan.</p>
            </div>
          </header>
          <div className="meeting-form__grid">
            <OptionalField entity="meetings" name="chairActorId">
              <SearchableSelect
                label="Voorzitter (optioneel)"
                emptyLabel="Niet gekozen"
                options={activeActors.map((actor) => ({
                  value: actor.id,
                  label: actor.displayName,
                }))}
                {...register("chairActorId")}
              />
            </OptionalField>
            <OptionalField entity="meetings" name="reporterActorId">
              <SearchableSelect
                label="Verslaggever (optioneel)"
                emptyLabel="Niet gekozen"
                options={activeActors.map((actor) => ({
                  value: actor.id,
                  label: actor.displayName,
                }))}
                {...register("reporterActorId")}
              />
            </OptionalField>
          </div>
          <div className="meeting-participant-picker">
            <div>
              <strong>Deelnemers</strong>
              <Button variant="tertiary" onClick={() => setActorPanel(true)}>
                + Nieuwe actor
              </Button>
            </div>
            <label className="meeting-participant-picker__search">
              <span>Deelnemers zoeken · {participantIds.length} gekozen</span>
              <input
                type="search"
                autoFocus={searchParameters.get("deelnemers") === "1"}
                value={participantSearch}
                placeholder="Naam, organisatie of type"
                onChange={(event) => setParticipantSearch(event.target.value)}
              />
            </label>
            <div className="attendees-picked">
              {activeActors
                .filter((a) => participantIds.includes(a.id))
                .map((a) => (
                  <button
                    type="button"
                    key={a.id}
                    aria-label={"Verwijder deelnemer " + a.displayName}
                    onClick={() =>
                      setValue(
                        "participantActorIds",
                        participantIds.filter((id) => id !== a.id),
                        { shouldDirty: true },
                      )
                    }
                  >
                    {a.displayName} ×
                  </button>
                ))}
            </div>
            {!!archived.length && (
              <p>
                Historische deelnemers blijven bewaard ·{" "}
                {archived
                  .map(
                    (p) =>
                      session.state.indices.actorById.get(p.actorId)
                        ?.displayName,
                  )
                  .join(", ")}
              </p>
            )}
            {activeActors.length ? (
              <div className="meeting-participant-picker__options">
                {visibleActors.map((actor) => (
                  <label key={actor.id}>
                    <input
                      type="checkbox"
                      value={actor.id}
                      {...register("participantActorIds")}
                    />
                    <span>
                      <strong>{actor.displayName}</strong>
                      <small>
                        {actor.organization ??
                          actorTypeLabel(session.state.records, actor.type)}
                      </small>
                    </span>
                  </label>
                ))}
              </div>
            ) : (
              <p>Nog geen actieve actoren beschikbaar.</p>
            )}
            {errors.participantActorIds ? (
              <small role="alert">{errors.participantActorIds.message}</small>
            ) : null}
          </div>
        </section>

        <CustomFieldInputs
          fields={fieldsFor(session.state.records, "meetings")}
          values={customValues}
          onChange={(values) => {
            setCustomValues(values)
            setCustomDirty(true)
          }}
        />
        {customError ? <p role="alert">{customError}</p> : null}
        <footer className="meeting-form__footer">
          <Button type="submit" disabled={isSubmitting}>
            {meeting ? "Wijzigingen opslaan" : "Overleg opslaan"}
          </Button>
          <Button
            variant="tertiary"
            onClick={() =>
              navigate(
                meeting
                  ? safeReturnTo(
                      searchParameters.get("returnTo"),
                      `/meetings/${meeting.id}`,
                    )
                  : "/meetings",
              )
            }
          >
            Annuleren
          </Button>
          <small>Mutatie gebeurt pas bij expliciet opslaan.</small>
        </footer>
      </form>

      {actorPanel ? (
        <InlineActorPanel
          contextLabel="In overlegcontext"
          onClose={() => setActorPanel(false)}
          onSaved={selectNewActor}
        />
      ) : null}
      <UnsavedFormDialog blocker={blocker} />
    </article>
  )
}
