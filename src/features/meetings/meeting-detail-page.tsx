import { usePhone } from "../../design-system/components/use-phone"
import { revealInspector } from "../../design-system/components/reveal-inspector"
import { useInspectorDraft } from "../../design-system/patterns/use-inspector-draft"
import { InspectorDismiss } from "../../design-system/components/inspector-dismiss"
import { ChoiceIcons, RemovePoint } from "./point-controls"
import { inboxPoint } from "../../application/services/meeting-points"
import { MeetingChecks } from "./agenda-tools"
import { isActionOpen } from "../../application/queries/action-query"
import { WorkspaceBar } from "../../design-system/components/workspace-bar"
import { ActionSelection, QuickSubject, Review } from "./workflow"
import { CustomFieldDetails } from "../custom-fields/custom-field-inputs"
import { MeetingReportHierarchy } from "./meeting-report-hierarchy"
import { useMemo, useState } from "react"
import { useForm, useWatch, type FieldPath } from "react-hook-form"
import {
  Link,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom"
import { buildMeetingDetailModel } from "../../application/queries"
import {
  MeetingManagementError,
  MeetingManagementService,
} from "../../application/services"
import { useAppStore } from "../../app/state/app-store"
import { currentAppRoute, withReturnTo } from "../../app/routing"
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  FavoriteButton,
  OverflowMenu,
} from "../../design-system/components"
import { useEscapeKey } from "../../design-system/patterns"
import { type AgendaItem, type AgendaObjectType, type UUID } from "../../domain"
import { formatLocalDate, todayAsLocalDate } from "../../utils"
import type { MeetingDocumentKind } from "../../infrastructure/files/meeting-document-service"
import { ActionPanel } from "../actions/action-panel"
import { NewTopicPanel } from "../topics/topic-workspace"
import {
  MeetingAgendaPreparation,
  MeetingProcessingWorkspace,
} from "./meeting-processing-workspace"
import {
  agendaItemFormSchema,
  agendaValuesToInput,
  type AgendaItemFormValues,
} from "./meeting-form-schema"
import "./meetings.css"
import "./meeting-journal.css"
import "./phone-meetings.css"

const meetingService = new MeetingManagementService()

type MeetingMode = "prepare" | "process" | "report"
type DetailPanel =
  | { type: "agenda"; item?: AgendaItem }
  | { type: "topic" }
  | { type: "revision" }
  | { type: "edit-action"; actionId: UUID }

function agendaDefaults(item?: AgendaItem): AgendaItemFormValues {
  return {
    title: item?.title ?? "",
    section: item?.section ?? "",
    purpose: item?.purpose ?? "",
    minutes: String(item?.minutes || ""),
    recurring: !!item?.recurring,
    reason: item?.reason ?? "",
    notes: item?.notes ?? "",
    discussionStatus: item?.discussionStatus ?? "Te bespreken",
    objectType:
      item?.objectType === "Project" ||
      item?.objectType === "Topic" ||
      item?.objectType === "Action"
        ? item.objectType
        : "Project",
    objectId: item?.objectId ?? "",
  }
}

function objectLabel(
  state: NonNullable<
    ReturnType<typeof useAppStore.getState>["session"]
  >["state"],
  objectType: AgendaObjectType,
  objectId: UUID,
): string {
  if (objectType === "Project") {
    const item = state.indices.projectById.get(objectId)
    return item ? `${item.code} · ${item.title}` : "Onbekend project"
  }
  if (objectType === "Cluster") {
    const item = state.indices.clusterById.get(objectId)
    return item ? `${item.code} · ${item.title}` : "Onbekende cluster"
  }
  if (objectType === "Topic") {
    const item = state.indices.topicById.get(objectId)
    return item ? `${item.code} · ${item.title}` : "Onbekend topic"
  }
  const item = state.indices.actionById.get(objectId)
  return item ? `${item.code} · ${item.title}` : "Onbekende actie"
}

interface AgendaPanelProps {
  meetingId: UUID
  item?: AgendaItem
  onClose: () => void
  onSaved: (message: string) => void
}

function AgendaPanel({ meetingId, item, onClose, onSaved }: AgendaPanelProps) {
  const draft = useInspectorDraft(onClose)
  useEscapeKey(draft.close)
  const session = useAppStore((state) => state.session)!
  const replaceDomainState = useAppStore((state) => state.replaceDomainState)
  const {
    register,
    handleSubmit,
    setError,
    setValue,
    getValues,
    control,
    formState: { errors, isSubmitting },
  } = useForm<AgendaItemFormValues>({ defaultValues: agendaDefaults(item) })
  const purpose = useWatch({ control, name: "purpose" })
  const free = item && inboxPoint(session.state, item)
  const objectType = useWatch({ control, name: "objectType" })
  const candidates = useMemo(() => {
    const records =
      objectType === "Project"
        ? session.state.records.projects
        : objectType === "Action"
          ? session.state.records.actions.filter(
              (a) => a.id === item?.objectId || isActionOpen(a),
            )
          : session.state.records.topics
    return records
      .filter(
        (record) =>
          record.audit.active &&
          meetingService.isAgendaObjectRelevant(
            session.state,
            meetingId,
            objectType,
            record.id,
          ),
      )
      .map((record) => ({
        id: record.id,
        label: objectLabel(session.state, objectType, record.id),
      }))
      .sort((left, right) => left.label.localeCompare(right.label, "nl"))
  }, [meetingId, objectType, session, item?.objectId])
  const objectIdField = register("objectId")

  const submit = handleSubmit((values) => {
    const parsed = agendaItemFormSchema.safeParse(values)
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = issue.path[0]
        if (typeof field === "string") {
          setError(field as FieldPath<AgendaItemFormValues>, {
            message: issue.message,
          })
        }
      }
      return
    }
    const latest = useAppStore.getState().session?.state
    if (!latest) return
    try {
      const result = meetingService.saveAgendaItem(
        latest,
        meetingId,
        agendaValuesToInput(parsed.data),
        item?.id,
      )
      replaceDomainState(result.state)
      draft.saved()
      onSaved(
        `${item ? "Agendapunt bijgewerkt" : "Agendapunt toegevoegd"} in de lokale sessie · back-up nodig`,
      )
    } catch (error) {
      if (error instanceof MeetingManagementError) {
        for (const issue of error.issues) {
          setError(issue.field as FieldPath<AgendaItemFormValues>, {
            message: issue.message,
          })
        }
      }
    }
  })

  return (
    <aside
      className="meeting-panel record-inspector"
      role="dialog"
      aria-modal="false"
      aria-labelledby="meeting-panel-title"
    >
      <header>
        <div>
          <span>Agenda voorbereiden</span>
          <h2 id="meeting-panel-title">
            {item ? "Agendapunt bewerken" : "Agendapunt toevoegen"}
          </h2>
        </div>
        <InspectorDismiss onClick={draft.close} />
      </header>
      <form {...draft.form} onSubmit={(event) => void submit(event)} noValidate>
        <label>
          <span>Titel</span>
          <input autoFocus {...register("title")} />
          {errors.title ? (
            <small role="alert">{errors.title.message}</small>
          ) : null}
        </label>
        <label>
          <span>
            Aanleiding <em>optioneel</em>
          </span>
          <textarea rows={3} {...register("reason")} />
        </label>
        <div className="point-purpose">
          <span>Doel</span>
          <ChoiceIcons
            label="Doel"
            value={purpose ?? ""}
            onChange={(v) => {
              draft.form.onChangeCapture()
              setValue("purpose", v, { shouldDirty: true })
            }}
          />
        </div>
        {free ? (
          <small>
            P-000 · Gebruik Koppelen bij het punt om het naar een project te
            verplaatsen.
          </small>
        ) : (
          <fieldset className="meeting-panel__source">
            <legend>Bronkoppeling</legend>
            <label>
              <span>Brontype</span>
              <select
                {...register("objectType")}
                onChange={(event) => {
                  register("objectType").onChange(event)
                  setValue("objectId", "")
                }}
              >
                {(["Project", "Topic", "Action"] as const).map((type) => (
                  <option key={type} value={type}>
                    {type === "Action" ? "Actie" : type}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>Bronrecord</span>
              <select
                {...objectIdField}
                onChange={(event) => {
                  objectIdField.onChange(event)
                  if (!item && !getValues("title").trim()) {
                    const candidate = candidates.find(
                      (entry) => entry.id === event.target.value,
                    )
                    if (candidate)
                      setValue("title", candidate.label, {
                        shouldDirty: true,
                        shouldValidate: true,
                      })
                  }
                }}
              >
                <option value="">Kies een record</option>
                {candidates.map((candidate) => (
                  <option key={candidate.id} value={candidate.id}>
                    {candidate.label}
                  </option>
                ))}
              </select>
              {errors.objectId ? (
                <small role="alert">{errors.objectId.message}</small>
              ) : null}
            </label>
          </fieldset>
        )}
        <div className="workflow">
          <label>
            Rubriek
            <input {...register("section")} />
          </label>
          <label>
            Minuten
            <input type="number" min="0" max="1440" {...register("minutes")} />
          </label>
          <label>
            <input type="checkbox" {...register("recurring")} /> Vast agendapunt
          </label>
        </div>
        <label>
          <span>
            Notities <em>optioneel</em>
          </span>
          <textarea rows={6} {...register("notes")} />
        </label>
        <footer>
          <Button type="submit" disabled={isSubmitting}>
            Agendapunt opslaan
          </Button>
          <Button variant="tertiary" onClick={draft.close}>
            Annuleren
          </Button>
        </footer>
        {item && <RemovePoint item={item} close={onClose} />}
      </form>
    </aside>
  )
}

interface RevisionPanelProps {
  meetingId: UUID
  onClose: () => void
  onSaved: (message: string) => void
}

function RevisionPanel({ meetingId, onClose, onSaved }: RevisionPanelProps) {
  const draft = useInspectorDraft(onClose)
  useEscapeKey(draft.close)
  const replaceDomainState = useAppStore((state) => state.replaceDomainState)
  const {
    register,
    handleSubmit,
    setError,
    formState: { isSubmitting },
  } = useForm<{ reason: string }>({ defaultValues: { reason: "" } })
  const submit = handleSubmit(({ reason }) => {
    const latest = useAppStore.getState().session?.state
    if (!latest) return
    try {
      const result = meetingService.createRevision(latest, meetingId, reason)
      replaceDomainState(result.state)
      draft.saved()
      onSaved(
        `Verslagrevisie ${result.record.version} definitief opgeslagen · back-up nodig`,
      )
    } catch (error) {
      if (error instanceof MeetingManagementError)
        setError("reason", { message: error.message })
    }
  })
  return (
    <aside
      className="meeting-panel record-inspector"
      role="dialog"
      aria-modal="false"
      aria-labelledby="meeting-panel-title"
    >
      <header>
        <div>
          <span>Historische correctie</span>
          <h2 id="meeting-panel-title">Nieuwe verslagrevisie</h2>
        </div>
        <InspectorDismiss onClick={draft.close} />
      </header>
      <form {...draft.form} onSubmit={(event) => void submit(event)}>
        <p className="meeting-panel__warning">
          De vorige versie blijft intact. Gebruik dit alleen om het oude verslag
          te corrigeren, niet voor nieuwe overlegfeiten.
        </p>
        <label>
          <span>Reden en correctie</span>
          <textarea rows={8} {...register("reason")} />
        </label>
        <footer>
          <Button type="submit" disabled={isSubmitting}>
            Revisie definitief opslaan
          </Button>
          <Button variant="tertiary" onClick={draft.close}>
            Annuleren
          </Button>
        </footer>
      </form>
    </aside>
  )
}

export function MeetingDetailPage() {
  const phone = usePhone()
  const { meetingId } = useParams<{ meetingId: string }>()
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParameters, setSearchParameters] = useSearchParams()
  const session = useAppStore((state) => state.session)
  const replaceDomainState = useAppStore((state) => state.replaceDomainState)
  const setImportPanelOpen = useAppStore((state) => state.setImportPanelOpen)
  const requestedMode = searchParameters.get("modus")
  const mode: MeetingMode =
    requestedMode === "process" || requestedMode === "report"
      ? requestedMode
      : "prepare"
  // A blocked mode switch must keep the original form intact. Release it
  // only when the new meeting or mode is actually rendered.
  const scope = meetingId + ":" + mode
  const [editor, setEditor] = useState<{ scope: string; panel: DetailPanel }>()
  if (editor && editor.scope !== scope) setEditor(undefined)
  const panel = editor?.scope === scope ? editor.panel : undefined
  function setPanel(next?: DetailPanel) {
    if (next && panel) {
      const current = document.querySelector<HTMLElement>(
        ".meeting-detail > .record-inspector",
      )
      if (
        next.type === panel.type &&
        (next.type !== "agenda" ||
          (panel.type === "agenda" && next.item?.id === panel.item?.id)) &&
        (next.type !== "edit-action" ||
          (panel.type === "edit-action" && next.actionId === panel.actionId))
      ) {
        revealInspector(current)
        return
      }
      if (
        current?.querySelector('[data-dirty="true"]') &&
        !window.confirm("Niet-bewaarde invoer in het paneel verwerpen?")
      )
        return
    }
    setEditor(next ? { scope, panel: next } : undefined)
  }
  const [statusMessage, setStatusMessage] = useState("")
  const [startAt, setStartAt] = useState<"focus" | "attendance" | undefined>()
  const [confirmFinalize, setConfirmFinalize] = useState(false)
  const selectedVersion = Number(searchParameters.get("versie")) || undefined
  const model = useMemo(
    () =>
      session && meetingId
        ? buildMeetingDetailModel(
            session.state,
            meetingId as UUID,
            todayAsLocalDate(),
            selectedVersion,
          )
        : undefined,
    [meetingId, selectedVersion, session],
  )

  if (!session)
    return (
      <EmptyState
        title="Open eerst een projectgegevensbestand"
        description="Overlegdossiers worden uit de actieve lokale sessie gelezen."
        action={
          <Button onClick={() => setImportPanelOpen(true)}>
            JSON openen of nieuw starten
          </Button>
        }
      />
    )
  if (model && !model.meeting.audit.active)
    return (
      <ErrorState
        title="Gearchiveerd overleg"
        description="Bekijk of herstel dit overleg via Overleg → Archief."
      />
    )
  if (!model)
    return (
      <ErrorState
        title="Overleg niet gevonden"
        description="Dit overleg-ID bestaat niet in de geopende gegevensset."
      />
    )

  const { meeting } = model
  const sourceMeeting = meeting.sourceMeetingId
    ? session.state.indices.meetingById.get(meeting.sourceMeetingId)
    : undefined
  const frozen = meeting.status === "Definitief"
  const following = session.state.records.meetings.find(
    (m) => m.audit.active && m.sourceMeetingId === meeting.id,
  )
  const stale =
    mode === "report" &&
    !frozen &&
    model.selectedReport?.status === "Concept" &&
    !meetingService.isDraftCurrent(session.state, meeting.id)

  function commit(message: string, nextPanel?: DetailPanel) {
    setStatusMessage(message)
    setPanel(nextPanel)
  }

  function selectMode(nextMode: MeetingMode, start?: "focus" | "attendance") {
    setStartAt(start)
    setConfirmFinalize(false)
    setStatusMessage("")
    if (
      nextMode === "report" &&
      model &&
      !frozen &&
      !model.selectedReport &&
      model.agenda.length &&
      !document.querySelector(
        '[data-draft="true"],.journal-entry .journal-input,.record-inspector [data-dirty="true"]',
      )
    ) {
      saveDraft()
      return
    }
    const parameters = new URLSearchParams(searchParameters)
    if (nextMode === "prepare") parameters.delete("modus")
    else parameters.set("modus", nextMode)
    setSearchParameters(parameters, { replace: true })
  }

  function selectReportVersion(version: number) {
    const parameters = new URLSearchParams(searchParameters)
    parameters.set("modus", "report")
    parameters.set("versie", String(version))
    setSearchParameters(parameters, { replace: true })
  }

  function move(item: AgendaItem, direction: "up" | "down") {
    try {
      const latest = useAppStore.getState().session!.state
      const visible = model?.agendaGroups.flatMap((group) => group.items) ?? []
      const index = visible.findIndex((candidate) => candidate.id === item.id)
      const target = visible[index + (direction === "up" ? -1 : 1)]
      if (index < 0 || !target) return
      const result = meetingService.reorderAgendaItem(
        latest,
        item.id,
        target.id,
      )
      replaceDomainState(result.state)
      setStatusMessage(
        "Agendavolgorde opgeslagen in de lokale sessie · back-up nodig",
      )
    } catch (error) {
      setStatusMessage(
        error instanceof Error
          ? error.message
          : "Volgorde wijzigen is mislukt.",
      )
    }
  }

  function saveDraft() {
    const unfinished = document.querySelector<HTMLElement>(
      '.record-inspector:has([data-dirty="true"])',
    )
    if (unfinished) {
      revealInspector(unfinished)
      setStatusMessage("Bewaar of annuleer eerst de invoer in Eigenschappen.")
      return
    }
    setConfirmFinalize(false)
    try {
      const latest = useAppStore.getState().session!.state
      const result = meetingService.saveDraftReport(latest, meeting.id)
      replaceDomainState(result.state)
      selectReportVersion(result.record.version)
      setStatusMessage(
        `Conceptverslag versie ${result.record.version} opgebouwd · back-up nodig`,
      )
    } catch (error) {
      setStatusMessage(
        error instanceof Error
          ? error.message
          : "Conceptverslag maken is mislukt.",
      )
    }
  }

  function finalize() {
    try {
      const latest = useAppStore.getState().session!.state
      const result = meetingService.finalizeReport(latest, meeting.id)
      replaceDomainState(result.state)
      selectReportVersion(result.record.version)
      setStatusMessage(
        `Verslag versie ${result.record.version} is definitief en historisch bevroren · back-up nodig`,
      )
      setConfirmFinalize(false)
    } catch (error) {
      setStatusMessage(
        error instanceof Error
          ? error.message
          : "Verslag definitief maken is mislukt.",
      )
    }
  }

  async function exportDocument(
    kind: MeetingDocumentKind,
    operation: "pdf" | "copy",
  ) {
    try {
      const { buildMeetingDocument, copyMeetingRichText, downloadMeetingPdf } =
        await import("../../infrastructure/files/meeting-document-service")
      const document = buildMeetingDocument(model!, kind)
      if (operation === "pdf") {
        await downloadMeetingPdf(document)
        setStatusMessage(
          `${kind === "agenda" ? "Agenda" : "Verslag"}-PDF gedownload`,
        )
      } else {
        await copyMeetingRichText(document)
        setStatusMessage(
          `${kind === "agenda" ? "Agenda" : "Verslag"} met opmaak gekopieerd voor Outlook`,
        )
      }
    } catch (error) {
      setStatusMessage(
        error instanceof Error
          ? error.message
          : "Het document kon niet worden gemaakt.",
      )
    }
  }

  const canCreateTopic =
    meeting.scopeType === "Project" || meeting.scopeType === "Cluster"

  const reportInfo = model.selectedReport && (
    <>
      <header>
        <div>
          <span>
            {meeting.type}
            {meeting.number ? ` · ${meeting.number}` : ""}
          </span>
          <h2>{meeting.title}</h2>
          <p>
            {formatLocalDate(meeting.date)} · {model.scopeLabel}
          </p>
        </div>
        <Badge
          tone={model.selectedReport.status === "Concept" ? "info" : "success"}
        >
          {model.selectedReport.status}
        </Badge>
      </header>
      <dl>
        <div>
          <dt>Voorzitter</dt>
          <dd>{model.chair?.displayName ?? "—"}</dd>
        </div>
        <div>
          <dt>Verslaggever</dt>
          <dd>{model.reporter?.displayName ?? "—"}</dd>
        </div>
        <div>
          <dt>Versie</dt>
          <dd>{model.selectedReport.version}</dd>
        </div>
        <div>
          <dt>Volgend overleg</dt>
          <dd>{formatLocalDate(meeting.nextMeetingDate)}</dd>
        </div>
      </dl>
    </>
  )
  const quickPicker = (
    <>
      {" "}
      {!frozen && (
        <QuickSubject
          key={meeting.id}
          model={model}
          prepare
          onAdvanced={() => setPanel({ type: "agenda" })}
        />
      )}
    </>
  )
  return (
    <article className={`meeting-detail meeting-detail--${mode}`}>
      <WorkspaceBar>
        <div className="meeting-line">
          <Link to="/meetings" aria-label="Terug naar overleg">
            ←
          </Link>
          <div>
            <h1>{meeting.title}</h1>
            <small>
              {!phone && meeting.number && meeting.number + " · "}
              {formatLocalDate(meeting.date)}
              {!phone && " · " + model.scopeLabel}
              {!phone &&
                meeting.cadence &&
                " · " +
                  {
                    week: "Wekelijks",
                    fortnight: "Tweewekelijks",
                    month: "Maandelijks",
                  }[meeting.cadence]}
            </small>
          </div>

          {!phone &&
            mode === "prepare" &&
            !frozen &&
            model.agendaGroups.length > 0 && (
              <Button
                variant="secondary"
                className="agenda-focus"
                onClick={() => selectMode("process", "focus")}
              >
                Focus
              </Button>
            )}
          {mode === "report" && frozen && (
            <Button
              variant="secondary"
              onClick={() =>
                navigate(
                  following
                    ? "/meetings/" + following.id
                    : "/meetings/new?vervolgVan=" + meeting.id,
                )
              }
            >
              Vervolg
            </Button>
          )}
          <OverflowMenu label="Overlegacties">
            {phone && (
              <>
                {mode === "prepare" && (
                  <Button
                    variant="tertiary"
                    onClick={() => void exportDocument("agenda", "pdf")}
                  >
                    Agenda PDF
                  </Button>
                )}
                {(mode === "prepare" ||
                  (mode === "report" && model.selectedReport && !stale)) && (
                  <Button
                    variant="tertiary"
                    onClick={() =>
                      void exportDocument(
                        mode === "prepare" ? "agenda" : "report",
                        "copy",
                      )
                    }
                  >
                    Kopieer voor Outlook
                  </Button>
                )}
                {mode === "report" && !frozen && (
                  <Button
                    disabled={!!stale || !model.selectedReport}
                    onClick={() => {
                      setConfirmFinalize(true)
                      window.scrollTo(0, 0)
                    }}
                  >
                    Definitief maken
                  </Button>
                )}
              </>
            )}
            {!frozen && (
              <Button
                variant="tertiary"
                onClick={() =>
                  navigate(
                    withReturnTo(
                      "/meetings/" + meeting.id + "/edit",
                      currentAppRoute(location),
                    ),
                  )
                }
              >
                Overleg bewerken
              </Button>
            )}
            <Button
              variant="tertiary"
              onClick={() =>
                navigate(
                  following
                    ? "/meetings/" + following.id
                    : "/meetings/new?vervolgVan=" + meeting.id,
                )
              }
            >
              {following ? "Vervolgoverleg openen" : "Vervolgoverleg maken"}
            </Button>
            <FavoriteButton
              route={`/meetings/${meeting.id}`}
              label={meeting.title}
              kind="Overleg"
            />
          </OverflowMenu>
        </div>
      </WorkspaceBar>
      {statusMessage && (
        <div className="meeting-notice" role="status">
          {statusMessage}
        </div>
      )}
      <div className="meeting-controls">
        {" "}
        <nav
          className="meeting-mode-nav workspace-tabs"
          aria-label="Overlegmodus"
        >
          <button
            aria-current={mode === "prepare" ? "page" : undefined}
            className={mode === "prepare" ? "is-active" : ""}
            onClick={() => selectMode("prepare")}
          >
            Agenda{" "}
            <span>
              {model.agendaGroups.reduce(
                (total, g) => total + g.items.length,
                0,
              )}
            </span>
          </button>
          <button
            aria-current={mode === "process" ? "page" : undefined}
            className={mode === "process" ? "is-active" : ""}
            onClick={() => selectMode("process")}
          >
            Overleg <span>{model.decisions.length + model.actions.length}</span>
          </button>
          <button
            aria-current={mode === "report" ? "page" : undefined}
            className={mode === "report" ? "is-active" : ""}
            onClick={() => selectMode("report")}
          >
            Verslag <span>{model.reports.length}</span>
          </button>
        </nav>
        {!phone &&
        (mode === "prepare" ||
          (mode === "report" && model.selectedReport && !stale)) ? (
          <div
            className="meeting-document-actions"
            aria-label="Documentuitvoer"
          >
            <Button
              aria-label="Kopieer voor Outlook"
              title="Kopieer voor Outlook"
              variant="tertiary"
              onClick={() =>
                void exportDocument(
                  mode === "prepare" ? "agenda" : "report",
                  "copy",
                )
              }
            >
              <svg
                aria-hidden="true"
                width="17"
                height="17"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
              >
                <rect x="8" y="8" width="13" height="13" rx="2" />
                <path d="M16 5V3H3v13h2" />
              </svg>
              <span>Kopieer voor Outlook</span>
            </Button>
            <Button
              aria-label={mode === "prepare" ? "Agenda PDF" : "Verslag PDF"}
              variant="secondary"
              onClick={() =>
                void exportDocument(
                  mode === "prepare" ? "agenda" : "report",
                  "pdf",
                )
              }
            >
              PDF
            </Button>
          </div>
        ) : null}
      </div>{" "}
      {!frozen && (
        <MeetingChecks
          key={"checks:" + meeting.id}
          model={model}
          participantsLink={
            withReturnTo(
              "/meetings/" + meeting.id + "/edit",
              currentAppRoute(location),
            ) + "&deelnemers=1"
          }
          review={mode === "report"}
          showAttendance={() => selectMode("process", "attendance")}
          onSaved={setStatusMessage}
        />
      )}
      {frozen && <Badge tone="success">Historisch vastgelegd</Badge>}
      {stale && (
        <p role="alert" className="meeting-notice">
          Concept verouderd. Actualiseer en controleer het verslag vóór het
          delen.
        </p>
      )}
      {frozen && mode !== "report" ? (
        <div className="meeting-frozen-warning">
          <strong>Definitieve historische toestand</strong>
          <span>
            Inhoudelijke wijzigingen zijn geblokkeerd. Een correctie maakt
            altijd een nieuwe verslagversie.
          </span>
        </div>
      ) : null}
      {mode === "prepare" ? (
        <div className="meeting-workspace">
          <main>
            {!phone && quickPicker}{" "}
            <details className="meeting-meta">
              <summary>
                {phone ? "" : "Details · "}
                {model.participants.length}{" "}
                {phone && model.participants.length === 1
                  ? "deelnemer"
                  : "deelnemers"}
                {meeting.nextAgenda?.length
                  ? " · " + meeting.nextAgenda.length + " in wachtrij"
                  : ""}
              </summary>
              <p>
                Voorzitter · {model.chair?.displayName ?? "—"} · Verslaggever ·{" "}
                {model.reporter?.displayName ?? "—"} · Volgend overleg ·{" "}
                {formatLocalDate(following?.date ?? meeting.nextMeetingDate)}
              </p>
              {sourceMeeting && (
                <p>
                  Vervolg op{" "}
                  <Link to={"/meetings/" + sourceMeeting.id}>
                    {sourceMeeting.title}
                  </Link>
                </p>
              )}
              <CustomFieldDetails entity="meetings" recordId={meeting.id} />
              {meeting.nextAgenda?.map((item) => (
                <p key={item.id}>
                  {item.title} · {item.reason}{" "}
                  <Button
                    variant="tertiary"
                    onClick={() =>
                      replaceDomainState(
                        meetingService.unqueue(
                          useAppStore.getState().session!.state,
                          meeting.id,
                          item.id,
                        ),
                      )
                    }
                  >
                    Uit wachtrij halen
                  </Button>
                </p>
              ))}
              <section className="meeting-section">
                <header>
                  <div>
                    <span>Uitgenodigd</span>
                    <h2>Deelnemers</h2>
                  </div>
                  <strong>{model.participants.length}</strong>
                </header>
                {model.participants.length ? (
                  <ul className="meeting-participants">
                    {model.participants.map(({ participant, actor }) => (
                      <li key={participant.id}>
                        <span>
                          <strong>
                            {actor?.displayName ?? "Onbekende actor"}
                          </strong>
                          <small>
                            {participant.role ??
                              actor?.organization ??
                              actor?.type}
                          </small>
                        </span>
                        <Badge
                          tone={participant.attended ? "success" : "neutral"}
                        >
                          {participant.attended
                            ? "Aanwezig"
                            : "Nog niet geregistreerd"}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <EmptyState
                    title="Nog geen deelnemers"
                    description="Voeg deelnemers toe via Overleg bewerken."
                  />
                )}
              </section>
            </details>
            <MeetingAgendaPreparation
              model={model}
              frozen={frozen}
              canCreateTopic={canCreateTopic}
              onNewTopic={() => setPanel({ type: "topic" })}
              onEdit={(item) => setPanel({ type: "agenda", item })}
              onMove={move}
            />
            {phone && quickPicker}
            <ActionSelection
              onSaved={setStatusMessage}
              model={model}
              frozen={frozen}
              onEdit={(item) => setPanel({ type: "agenda", item })}
            />
          </main>
        </div>
      ) : mode === "process" ? (
        <MeetingProcessingWorkspace
          key={"process:" + meeting.id}
          startAt={startAt}
          model={model}
          frozen={frozen}
          onMessage={setStatusMessage}
          onBuildReport={saveDraft}
          onEditAgenda={(item) => setPanel({ type: "agenda", item })}
        />
      ) : (
        <div
          className="meeting-report-area"
          onClickCapture={(event) => {
            const editor = event.currentTarget.querySelector<HTMLFormElement>(
              "form[data-source-editor]",
            )
            if (editor && !editor.contains(event.target as Node)) {
              event.preventDefault()
              event.stopPropagation()
              editor.querySelector("textarea")?.focus()
              setStatusMessage("Sla eerst de bron op of annuleer de bewerking.")
            }
          }}
        >
          <header className="meeting-report-toolbar">
            <div>
              <h2>
                {model.selectedReport
                  ? `Verslag versie ${model.selectedReport.version}`
                  : "Nog geen verslag"}
              </h2>
            </div>
            <div>
              {!frozen ? (
                <>
                  {(!model.selectedReport || stale) && (
                    <Button variant="secondary" onClick={saveDraft}>
                      {model.selectedReport?.status === "Concept"
                        ? "Concept actualiseren"
                        : "Conceptverslag maken"}
                    </Button>
                  )}
                  {!phone && (
                    <Button
                      disabled={!!stale || !model.selectedReport}
                      onClick={() => setConfirmFinalize(true)}
                    >
                      Definitief maken
                    </Button>
                  )}
                </>
              ) : (
                <Button
                  variant="secondary"
                  onClick={() => setPanel({ type: "revision" })}
                >
                  Nieuwe revisie
                </Button>
              )}
            </div>
          </header>
          {!frozen &&
            !stale &&
            model.selectedReport?.status === "Concept" &&
            (phone ? (
              <details className="mc-review">
                <summary>Verslag instellen en controleren</summary>
                <Review key={meeting.id} model={model} />
              </details>
            ) : (
              <Review key={meeting.id} model={model} />
            ))}{" "}
          {confirmFinalize && !frozen && !stale ? (
            <div className="meeting-inline-confirm" role="alert">
              <div>
                <strong>Verslag definitief maken?</strong>
                <span>
                  Agenda, deelnemers en verslaginhoud worden als historische
                  snapshot bevroren. Een latere correctie maakt een revisie.
                </span>
              </div>
              <Button
                variant="tertiary"
                onClick={() => setConfirmFinalize(false)}
              >
                Annuleren
              </Button>
              <Button onClick={finalize}>Ja, definitief maken</Button>
            </div>
          ) : null}
          {model.reports.length > 1 ? (
            <nav
              className="meeting-report-versions"
              aria-label="Verslagversies"
            >
              {model.reports.map((report) => (
                <button
                  key={report.id}
                  className={
                    model.selectedReport?.id === report.id ? "is-active" : ""
                  }
                  onClick={() => selectReportVersion(report.version)}
                >
                  Versie {report.version}
                  <small>
                    {report.status} ·{" "}
                    {formatLocalDate(report.finalDate ?? report.draftDate)}
                  </small>
                </button>
              ))}
            </nav>
          ) : null}
          {phone && model.selectedReport && !stale && (
            <button
              className="mc-primary mc-bottom"
              aria-label="Verslag PDF"
              onClick={() => void exportDocument("report", "pdf")}
            >
              PDF genereren
            </button>
          )}
          {model.selectedReport ? (
            <article className="meeting-report-document">
              {phone ? (
                <details className="mc-report-info">
                  <summary>Gegevens · {model.selectedReport.status}</summary>
                  {reportInfo}
                </details>
              ) : (
                reportInfo
              )}
              {model.selectedReportItems.length ? (
                <MeetingReportHierarchy
                  model={model}
                  editable={
                    !frozen &&
                    !stale &&
                    model.selectedReport?.status === "Concept"
                  }
                />
              ) : (
                <EmptyState
                  title="Leeg conceptverslag"
                  description="Werk deelnemers, agenda, updates, beslissingen en acties bij en actualiseer daarna het concept."
                />
              )}
            </article>
          ) : (
            <EmptyState
              title="Nog geen verslag"
              description="Verwerk de agenda en bouw daarna een conceptverslag op. Definitief maken bevriest de snapshots."
              action={
                !frozen ? (
                  <Button onClick={saveDraft}>Conceptverslag opbouwen</Button>
                ) : undefined
              }
            />
          )}
        </div>
      )}
      {panel?.type === "agenda" ? (
        <AgendaPanel
          key={"agenda:" + (panel.item?.id ?? meeting.id)}
          meetingId={meeting.id}
          {...(panel.item ? { item: panel.item } : {})}
          onClose={() => setPanel(undefined)}
          onSaved={(message) => commit(message)}
        />
      ) : null}
      {panel?.type === "edit-action" ? (
        <ActionPanel
          actionId={panel.actionId}
          contextLabel={meeting.title}
          onClose={() => setPanel(undefined)}
          onSaved={() => setStatusMessage("Actie bijgewerkt · back-up nodig")}
        />
      ) : null}
      {panel?.type === "topic" && canCreateTopic && meeting.scopeId ? (
        <NewTopicPanel
          parentType={meeting.scopeType as "Project" | "Cluster"}
          parentId={meeting.scopeId}
          onClose={() => setPanel(undefined)}
          onSaved={(topic) => {
            const latest = useAppStore.getState().session!.state
            const agenda = meetingService.saveAgendaItem(latest, meeting.id, {
              title: `${topic.code} · ${topic.title}`,
              reason: "Nieuw topic vanuit overlegvoorbereiding",
              discussionStatus: "Te bespreken",
              objectType: "Topic",
              objectId: topic.id,
            })
            replaceDomainState(agenda.state)
            commit("Nieuw topic en agendakoppeling opgeslagen · back-up nodig")
          }}
        />
      ) : null}
      {panel?.type === "revision" ? (
        <RevisionPanel
          meetingId={meeting.id}
          onClose={() => setPanel(undefined)}
          onSaved={(message) => commit(message)}
        />
      ) : null}
    </article>
  )
}
