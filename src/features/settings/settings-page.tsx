import {
  actorOptions,
  actorTypeLabel,
} from "../../application/services/actor-types"
import { revealInspector } from "../../design-system/components/reveal-inspector"
import { useUnsavedFormGuard } from "../../design-system/patterns/use-unsaved-form-guard"
import { InspectorDismiss } from "../../design-system/components/inspector-dismiss"
import { OptionalField } from "../custom-fields/native-fields"
import { personalPeriods, personalPeriod } from "../../application/queries"
import { workPeriod, rememberPeriod } from "../../app/state/local-actor"
import { useLocalStatus } from "../../design-system/components/local-status"
import type { WorkspaceDetails } from "../../domain"
import { personalSession } from "../../app/state/local-actor"
import { ActorGrid, ChoiceGrid, teamNames } from "./settings-grid"
import { manageStructureRoute } from "../structure/structure-mode"
import { todayAsLocalDate } from "../../utils"
import { useRef, useEffect } from "react"
import { ActorDetails } from "./actor-details"
import { loadSessionBeforeReplacement } from "../../app/providers/session-persistence"
import { restoreDataSession } from "../../application/services"
import { applyZodErrors } from "../../design-system/patterns/apply-form-errors"
import { CustomFieldInputs } from "../custom-fields/custom-field-inputs"
import {
  fieldsFor,
  saveCustomValues,
} from "../../application/services/customization-service"
import type { CustomFieldValues } from "../../domain"
import { useMemo, useState, type ReactNode } from "react"
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom"
import {
  useForm,
  type FieldPath,
  type FieldValues,
  type UseFormSetError,
} from "react-hook-form"
import { jsonDataFileService } from "../../app/providers/data-file-services"
import { useAppStore } from "../../app/state/app-store"
import {
  SettingsManagementError,
  SettingsManagementService,
} from "../../application/services"
import {
  Button,
  EmptyState,
  PageHeader,
  ModuleHeading,
} from "../../design-system/components"
import { useEscapeKey } from "../../design-system/patterns"
import { type Actor, type ChoiceList, type UUID } from "../../domain"
import {
  actorSettingsInput,
  actorSettingsSchema,
  choiceSettingsInput,
  choiceSettingsSchema,
  configurableChoiceLists,
  type ActorSettingsValues,
  type ChoiceSettingsValues,
} from "./settings-form-schema"
import "./settings-page.css"
import { JournalSettings } from "./journal-settings"
import { FieldSettings } from "../custom-fields/field-settings"

const service = new SettingsManagementService()

const workspaces = [
  {
    label: "Algemeen",
    pages: [
      ["actors", "Actoren en teams"],
      ["general", "Werkruimte"],
      ["data", "Gegevensbestand"],
      ["actor-fields", "Actorvelden"],
    ],
  },
  { label: "Mijn werk", pages: [["personal", "Mijn voorkeuren"]] },
  {
    label: "Portfolio",
    pages: [
      ["fields", "Velden"],
      ["journal", "Journaal"],
    ],
  },
  { label: "Acties", pages: [["actions", "Actievelden"]] },
  {
    label: "Planning",
    pages: [
      ["planning", "Standaardplanning"],
      ["planning-fields", "Velden"],
    ],
  },
  {
    label: "Overleg",
    pages: [
      ["choices", "Overlegtypes"],
      ["meeting-fields", "Velden"],
    ],
  },
] as const
type SettingsTab = (typeof workspaces)[number]["pages"][number][0]
type Editor =
  | { kind: "actor"; id: UUID; transfer?: number }
  | { kind: "choice"; id?: UUID; listKey?: string }
function editorKey(editor: Editor) {
  return (
    editor.kind +
    ":" +
    (editor.id ??
      (editor.kind === "choice" ? editor.listKey : undefined) ??
      "new")
  )
}
const fieldPages = {
  fields: [
    "projects",
    "groups",
    "topics",
    "updates",
    "decisions",
    "questions",
    "documents",
  ],
  actions: ["actions"],
  "actor-fields": ["actors"],
  "planning-fields": [
    "phases",
    "planning",
    "milestones",
    "resources",
    "assignments",
  ],
  "meeting-fields": ["meetings", "participants", "agenda", "reports"],
} as const

function mutationError<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
) {
  if (error instanceof SettingsManagementError) {
    setError(error.field as FieldPath<T>, { message: error.message })
  }
}

function SettingsDrawer({
  title,
  eyebrow,
  onClose,
  children,
}: {
  title: string
  eyebrow: string
  onClose: () => void
  children: ReactNode
}) {
  useEscapeKey(onClose)
  return (
    <aside
      className="settings-drawer record-inspector"
      role="dialog"
      aria-modal="false"
      aria-labelledby="settings-drawer-title"
    >
      <header>
        <div>
          <span>{eyebrow}</span>
          <h2 id="settings-drawer-title">{title}</h2>
        </div>
        <InspectorDismiss onClick={onClose} aria-label="Beheerpaneel sluiten" />
      </header>
      {children}
    </aside>
  )
}

function FormActions({
  label,
  onClose,
}: {
  label: string
  onClose: () => void
}) {
  return (
    <div className="settings-form__actions">
      <Button type="submit">{label}</Button>
      <Button variant="tertiary" onClick={onClose}>
        Annuleren
      </Button>
    </div>
  )
}

export function ActorForm({
  record,
  onClose,
}: {
  record?: Actor | undefined
  onClose: () => void
}) {
  const customState = useAppStore((s) => s.session!.state)
  const [customValues, setCustomValues] = useState<CustomFieldValues>(
    record?.customFields ?? {},
  )
  const [customError, setCustomError] = useState("")
  const replaceDomainState = useAppStore((state) => state.replaceDomainState)
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isDirty },
  } = useForm<ActorSettingsValues>({
    defaultValues: record
      ? {
          displayName: record.displayName,
          type: record.type,
          email: record.email ?? "",
          organization: record.organization ?? "",
          role: record.role ?? "",
          teamNames: record.teams?.join("; ") ?? "",
          active: record.active,
        }
      : {
          displayName: "",
          type: "Intern",
          email: "",
          organization: "",
          role: "",
          teamNames: "",
          active: true,
        },
  })
  const dirty =
    isDirty ||
    JSON.stringify(customValues) !== JSON.stringify(record?.customFields ?? {})
  const { allowNextNavigation } = useUnsavedFormGuard(dirty)
  const submit = handleSubmit((values) => {
    const parsed = actorSettingsSchema.safeParse(values)
    if (!parsed.success) return applyZodErrors(parsed.error.issues, setError)
    const state = useAppStore.getState().session?.state
    if (!state) return
    try {
      const result = record
        ? service.updateActor(state, record.id, actorSettingsInput(parsed.data))
        : service.createActor(state, actorSettingsInput(parsed.data))
      replaceDomainState(
        fieldsFor(result.state.records, "actors").length
          ? saveCustomValues(
              result.state,
              "actors",
              result.record.id,
              customValues,
            )
          : result.state,
      )
      allowNextNavigation()
      onClose()
    } catch (error) {
      mutationError(error, setError)
      if (!(error instanceof SettingsManagementError))
        setCustomError(
          error instanceof Error ? error.message : "Opslaan mislukt.",
        )
    }
  })
  return (
    <form
      autoComplete="off"
      className="settings-form"
      data-dirty={dirty}
      onSubmit={(event) => void submit(event)}
      noValidate
    >
      <label>
        <span>Naam</span>
        <input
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
          {actorOptions(customState.records).map((type) => (
            <option key={type.key} value={type.key}>
              {type.label}
            </option>
          ))}
        </select>
      </label>
      <OptionalField entity="actors" name="email">
        <label>
          <span>
            E-mail <em>optioneel</em>
          </span>
          <input
            type="email"
            autoComplete="off"
            {...register("email")}
            aria-invalid={Boolean(errors.email)}
          />
          {errors.email ? (
            <small role="alert">{errors.email.message}</small>
          ) : null}
        </label>
      </OptionalField>
      <OptionalField entity="actors" name="organization">
        <label>
          <span>
            Organisatie <em>optioneel</em>
          </span>
          <input {...register("organization")} />
        </label>
      </OptionalField>
      <OptionalField entity="actors" name="role">
        <label>
          <span>
            Rol <em>optioneel</em>
          </span>
          <input {...register("role")} />
        </label>
      </OptionalField>
      <label>
        <span>
          Teams <em>optioneel</em>
        </span>
        <input
          autoComplete="off"
          list="team-options"
          placeholder="Scheid teams met een puntkomma"
          {...register("teamNames")}
        />
      </label>
      <label className="settings-form__checkbox">
        <input
          className="actor-toggle"
          role="switch"
          type="checkbox"
          {...register("active")}
        />
        <span>Actor is actief</span>
        {errors.active ? (
          <small role="alert">{errors.active.message}</small>
        ) : null}
      </label>
      <CustomFieldInputs
        fields={fieldsFor(customState.records, "actors")}
        values={customValues}
        onChange={setCustomValues}
      />
      {customError ? <p role="alert">{customError}</p> : null}
      <FormActions
        label={record ? "Actor bijwerken" : "Actor toevoegen"}
        onClose={onClose}
      />
    </form>
  )
}

function ChoiceForm({
  record,
  initialListKey,
  onClose,
}: {
  record?: ChoiceList | undefined
  initialListKey?: string | undefined
  onClose: () => void
}) {
  const replaceDomainState = useAppStore((state) => state.replaceDomainState)
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isDirty },
  } = useForm<ChoiceSettingsValues>({
    defaultValues: record
      ? {
          listKey: record.listKey as ChoiceSettingsValues["listKey"],
          valueKey: record.valueKey,
          label: record.label,
          active: record.active,
        }
      : {
          listKey: (initialListKey ??
            "meeting-type") as ChoiceSettingsValues["listKey"],
          valueKey: "",
          label: "",
          active: true,
        },
  })
  useUnsavedFormGuard(isDirty)
  const submit = handleSubmit((values) => {
    const parsed = choiceSettingsSchema.safeParse(values)
    if (!parsed.success) return applyZodErrors(parsed.error.issues, setError)
    const state = useAppStore.getState().session?.state
    if (!state) return
    try {
      const result = record
        ? service.updateChoice(
            state,
            record.id,
            choiceSettingsInput(parsed.data),
          )
        : service.createChoice(state, choiceSettingsInput(parsed.data))
      replaceDomainState(result.state)
      onClose()
    } catch (error) {
      mutationError(error, setError)
    }
  })
  return (
    <form
      autoComplete="off"
      className="settings-form"
      data-dirty={isDirty}
      onSubmit={(event) => void submit(event)}
      noValidate
    >
      <label>
        <span>Keuzelijst</span>
        <select {...register("listKey")} disabled={record?.system}>
          {configurableChoiceLists.map((item) => (
            <option value={item.key} key={item.key}>
              {item.label}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span>Technische sleutel</span>
        <input
          {...register("valueKey")}
          disabled={record?.system}
          aria-invalid={Boolean(errors.valueKey)}
        />
        {errors.valueKey ? (
          <small role="alert">{errors.valueKey.message}</small>
        ) : null}
      </label>
      <label>
        <span>Label</span>
        <input
          {...register("label")}
          disabled={record?.system}
          aria-invalid={Boolean(errors.label)}
        />
        {errors.label ? (
          <small role="alert">{errors.label.message}</small>
        ) : null}
      </label>
      <label className="settings-form__checkbox">
        <input
          type="checkbox"
          {...register("active")}
          disabled={record?.system}
        />
        <span>Waarde is actief</span>
      </label>
      {record?.system ? (
        <p className="settings-form__note">
          Vaste systeemwaarden zijn alleen-lezen.
        </p>
      ) : null}
      <FormActions
        label={record ? "Waarde bijwerken" : "Waarde toevoegen"}
        onClose={onClose}
      />
    </form>
  )
}

function GeneralSettings({ part }: { part: SettingsTab }) {
  const session = useAppStore((state) => state.session)!
  const replaceDomainState = useAppStore((state) => state.replaceDomainState)
  const config = session.state.records.config[0]
  const localOnly = useAppStore((s) => s.actorLocalOnly)
  const [message, feedback] = useState("")
  const [error, setError] = useState("")
  if (!config) return null
  const workspace: WorkspaceDetails = config.workspace ?? {
    name: "",
    organization: "",
    description: "",
    filePrefix: "",
  }
  function update(
    patch: Partial<
      Pick<
        NonNullable<typeof config>,
        "planningZoom" | "capacityStep" | "workspace"
      >
    >,
  ) {
    const state = useAppStore.getState().session!.state
    const latest = state.records.config[0]!
    try {
      replaceDomainState(
        service.updateGeneral(state, {
          defaultCurrency: latest.defaultCurrency,
          ...patch,
          ...(latest.currentActorId
            ? { currentActorId: latest.currentActorId }
            : {}),
        }).state,
      )
      feedback(
        "Bijgewerkt in deze sessie. Download het bestand om de wijzigingen te delen.",
      )
      setError("")
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Wijziging mislukt.")
    }
  }
  function field(key: keyof WorkspaceDetails) {
    return {
      defaultValue: workspace[key],
      autoComplete: "off",
      onBlur: (
        event: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>,
      ) => {
        const node = event.currentTarget
        const value = node.value.trim()
        if (
          key === "filePrefix" &&
          value &&
          !/^[\p{L}\p{M}\p{N} _-]+$/u.test(value)
        ) {
          node.value = workspace[key]
          setError(
            "Basisnaam niet gewijzigd. Gebruik alleen letters, cijfers, spaties, - en _.",
          )
          return
        }
        node.value = value
        if (value !== workspace[key])
          update({ workspace: { ...workspace, [key]: value } })
      },
      onKeyDown: (
        event: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>,
      ) => {
        if (event.key === "Escape") {
          event.preventDefault()
          event.currentTarget.value = workspace[key]
          event.currentTarget.blur()
        }
        if (
          event.key === "Enter" &&
          key !== "description" &&
          !event.nativeEvent.isComposing
        ) {
          event.preventDefault()
          event.currentTarget.blur()
        }
      },
    }
  }
  return (
    <section className="settings-section general-settings">
      <div className="general-content">
        {part === "personal" && (
          <>
            {" "}
            <h3>
              Persoonlijk <small>Deze browser</small>
            </h3>
            <div className="general-fields">
              <label>
                Huidige actor
                <select
                  value={config.currentActorId ?? ""}
                  onChange={(e) =>
                    useAppStore
                      .getState()
                      .chooseActor(
                        (e.target.value || undefined) as UUID | undefined,
                      )
                  }
                >
                  <option value="">Geen huidige actor</option>
                  {session.state.records.actors
                    .filter((a) => a.active && a.audit.active)
                    .map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.displayName}
                      </option>
                    ))}
                </select>
              </label>
              {config.currentActorId && (
                <label>
                  Mijn werk openen met
                  <select
                    key={config.currentActorId}
                    defaultValue={personalPeriod(
                      workPeriod(config.dataSetId, config.currentActorId),
                    )}
                    onChange={(e) => {
                      if (
                        !rememberPeriod(
                          config.dataSetId,
                          config.currentActorId!,
                          e.target.value,
                        )
                      ) {
                        e.target.value = personalPeriod(
                          workPeriod(config.dataSetId, config.currentActorId),
                        )
                        setError("De browser kon deze voorkeur niet bewaren.")
                      } else {
                        setError("")
                        feedback("Voorkeur bewaard in deze browser.")
                      }
                    }}
                  >
                    <option value="">Alle open acties</option>
                    {Object.entries(personalPeriods).map(([v, label]) => (
                      <option key={v} value={v}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <p>
                {!session.state.records.actors.some(
                  (a) => a.active && a.audit.active,
                ) ? (
                  <button
                    type="button"
                    className="general-new-actor"
                    popoverTarget="actor-switcher"
                  >
                    Je naam toevoegen
                  </button>
                ) : localOnly ? (
                  "Lokale opslag is geblokkeerd. Je keuze geldt alleen voor deze sessie."
                ) : (
                  "Deze keuze bepaalt Mijn werk en de standaardnaam bij nieuwe bijdragen."
                )}
              </p>
            </div>
          </>
        )}
        {part === "general" && (
          <>
            <h3>
              Werkruimte <small>In het JSON-bestand</small>
            </h3>
            <div className="general-fields">
              <label>
                Naam werkruimte
                <input
                  key={workspace.name}
                  {...field("name")}
                  maxLength={100}
                  placeholder="Projectopvolging"
                />
              </label>
              <label>
                Organisatie
                <input
                  key={workspace.organization}
                  {...field("organization")}
                  maxLength={120}
                  placeholder="Naam van de organisatie"
                />
              </label>
              <label className="general-full">
                Omschrijving
                <textarea
                  key={workspace.description}
                  {...field("description")}
                  maxLength={500}
                  rows={2}
                />
              </label>
              <label>
                Basisnaam voor downloads
                <input
                  key={workspace.filePrefix}
                  {...field("filePrefix")}
                  maxLength={80}
                  placeholder="OLV_Projectopvolging"
                />
              </label>
              <p>
                Voorbeeld
                <br />
                {workspace.filePrefix || "OLV_Projectopvolging"}_
                {todayAsLocalDate()}_09-30.json
              </p>
            </div>
          </>
        )}
        {part === "planning" && (
          <>
            {" "}
            <h3>
              Standaardplanning <small>In het JSON-bestand</small>
            </h3>
            <div className="general-fields">
              <label>
                Planning openen per
                <select
                  value={config.planningZoom ?? "quarter"}
                  onChange={(e) =>
                    update({
                      planningZoom: e.target.value as NonNullable<
                        typeof config.planningZoom
                      >,
                    })
                  }
                >
                  <option value="week">Week</option>
                  <option value="month">Maand</option>
                  <option value="quarter">Kwartaal</option>
                  <option value="year">Jaar</option>
                </select>
              </label>
              <label>
                Teamcapaciteit per
                <select
                  value={config.capacityStep ?? "week"}
                  onChange={(e) =>
                    update({ capacityStep: e.target.value as "week" | "month" })
                  }
                >
                  <option value="week">Week</option>
                  <option value="month">Maand</option>
                </select>
              </label>
            </div>
          </>
        )}
        {error ? (
          <p role="alert">{error}</p>
        ) : (
          message && <p role="status">{message}</p>
        )}
      </div>
    </section>
  )
}
export function SettingsPage() {
  const [searchParameters, setSearchParameters] = useSearchParams()
  const session = useAppStore((state) => state.session)
  const local = useLocalStatus()
  const dirty = useAppStore((state) => state.dirty)
  const pending = useRef(new Set<string>())
  const [filter, setFilter] = useState({
    query: "",
    status: "active",
    team: "",
  })
  const setImportPanelOpen = useAppStore((state) => state.setImportPanelOpen)
  const markSaved = useAppStore((state) => state.markSaved)
  const navigate = useNavigate()
  const requested = searchParameters.get("tab")
  const workspace =
    workspaces.find((w) => w.pages.some(([key]) => key === requested)) ??
    workspaces[2]
  const tab =
    workspace.pages.find(([key]) => key === requested)?.[0] ??
    workspace.pages[0][0]
  const [editor, setEditor] = useState<Editor>()
  const [saveFeedback, setSaveFeedback] = useState("")
  const localEditor = useRef<HTMLDivElement>(null)
  const transferRequest = useRef(0)
  // Only release the editor after the router accepted the tab change.
  if (editor && tab !== (editor.kind === "actor" ? "actors" : "choices"))
    setEditor(undefined)
  useEffect(() => {
    pending.current.clear()
  }, [tab])
  function openEditor(next?: Editor) {
    const panel =
      localEditor.current?.querySelector<HTMLElement>(".settings-drawer")
    if (
      editor &&
      next &&
      editorKey(editor) === editorKey(next) &&
      !(next.kind === "actor" && next.transfer)
    ) {
      revealInspector(panel ?? null)
      return
    }
    if (
      panel?.querySelector('[data-dirty="true"]') &&
      !window.confirm("Niet-bewaarde invoer in het paneel verwerpen?")
    )
      return
    if (next?.kind === "actor" && next.transfer) revealInspector(panel ?? null)
    setEditor(next)
  }
  function selectTab(nextTab: SettingsTab) {
    if (nextTab === tab) return
    if (
      pending.current.size &&
      !window.confirm("Niet-bewaarde invoer verwerpen?")
    )
      return
    const parameters = new URLSearchParams(searchParameters)
    parameters.set("tab", nextTab)
    setSearchParameters(parameters, { replace: true })
    localEditor.current?.closest("main")?.scrollTo?.(0, 0)
    document.scrollingElement?.scrollTo?.(0, 0)
  }
  function leaveFields() {
    return (
      !pending.current.size || window.confirm("Niet-bewaarde invoer verwerpen?")
    )
  }
  const resolvedEditor = useMemo(() => {
    if (!session || !editor?.id) return undefined

    if (editor.kind === "actor")
      return session.state.indices.actorById.get(editor.id)
    return session.state.records.choiceLists.find(
      (item) => item.id === editor.id,
    )
  }, [editor, session])

  if (session && requested === "structure")
    return <Navigate replace to={manageStructureRoute} />
  if (!session) {
    return (
      <div className="settings-page">
        <PageHeader
          eyebrow="Beheer"
          title="Instellingen"
          description="Start een nieuwe gegevensset of open een bestaand JSON-bestand om de applicatie te configureren."
        />
        <EmptyState
          title="Nog geen gegevensset"
          description="Instellingen horen bij het lokale JSON-gegevensbestand en worden samen met alle projectdata opgeslagen."
          action={
            <Button onClick={() => setImportPanelOpen(true)}>
              JSON openen of nieuw starten
            </Button>
          }
        />
      </div>
    )
  }

  const actors = session.state.records.actors
  const teams = teamNames(actors)
  function saveJson() {
    try {
      const exported = jsonDataFileService.exportAndDownload(
        useAppStore.getState().session!.state,
        useAppStore.getState().session!.preservation,
      )
      markSaved(exported.fileName)
      setSaveFeedback("JSON-gegevensbestand opgeslagen.")
    } catch (error) {
      setSaveFeedback(
        error instanceof Error ? error.message : "Opslaan is mislukt.",
      )
    }
  }

  const visibleActors = actors.filter(
    (a) =>
      (filter.status === "all" || a.active === (filter.status === "active")) &&
      (!filter.team ||
        (filter.team === "-"
          ? !a.teams?.length
          : a.teams?.some(
              (name) =>
                name.trim().toLocaleLowerCase("nl") ===
                filter.team.slice(1).toLocaleLowerCase("nl"),
            ))) &&
      [
        a.displayName,
        a.email,
        a.organization,
        a.role,
        actorTypeLabel(session.state.records, a.type),
        ...(a.teams ?? []),
      ]
        .join(" ")
        .toLowerCase()
        .includes(filter.query.trim().toLowerCase()),
  )
  return (
    <div className="settings-page workspace-page" ref={localEditor}>
      <ModuleHeading title="Instellingen" />
      <div className="settings-nav">
        <select
          aria-label="Instellingencategorie"
          className="settings-picker"
          value={tab}
          onChange={(e) => {
            if (e.target.value === "structure") {
              if (leaveFields()) navigate(manageStructureRoute)
            } else selectTab(e.target.value as SettingsTab)
          }}
        >
          {workspaces.map((w) => (
            <optgroup key={w.label} label={w.label}>
              {w.pages.map(([key, label]) => (
                <option key={key} value={key}>
                  {w.label} · {label}
                </option>
              ))}
              {w.label === "Portfolio" && (
                <option value="structure">
                  Portfolio · Structuur beheren ↗
                </option>
              )}
            </optgroup>
          ))}
        </select>
        <div
          className="settings-tabs"
          role="tablist"
          aria-label="Instellingencategorieën"
        >
          {workspaces.map((w) => (
            <button
              type="button"
              role="tab"
              aria-selected={workspace === w}
              key={w.label}
              onClick={() => selectTab(w.pages[0][0])}
            >
              {w.label}
            </button>
          ))}
        </div>
        {workspace.pages.length > 1 && (
          <div
            className="settings-subnav"
            role="tablist"
            aria-label={workspace.label}
          >
            {workspace.pages.map(([key, label]) => (
              <button
                key={key}
                role="tab"
                aria-selected={key === tab}
                onClick={() => selectTab(key)}
              >
                {label}
              </button>
            ))}
            {workspace.label === "Portfolio" && (
              <Link
                className="settings-structure-link"
                to={manageStructureRoute}
                onClick={(e) => {
                  if (!leaveFields()) e.preventDefault()
                }}
              >
                Structuur beheren <span aria-hidden="true">↗</span>
              </Link>
            )}
          </div>
        )}
      </div>
      <div
        className={`settings-workspace${editor ? " settings-workspace--drawer" : ""}`}
      >
        <div className="settings-content">
          {tab === "actors" && (
            <div id="settings-actors">
              <section
                className="settings-section"
                aria-labelledby="actors-title"
              >
                <div className="settings-section__heading">
                  <div>
                    <h2 id="actors-title">Actoren en teams</h2>
                  </div>
                </div>
                <div className="actor-filters">
                  <input
                    autoComplete="off"
                    className="actor-search"
                    type="search"
                    aria-label="Actoren zoeken"
                    value={filter.query}
                    onChange={(e) =>
                      setFilter({ ...filter, query: e.target.value })
                    }
                    placeholder="Zoek naam, team, organisatie, rol of e-mail…"
                  />
                  <select
                    aria-label="Filter op team"
                    value={filter.team}
                    onChange={(e) =>
                      setFilter({ ...filter, team: e.target.value })
                    }
                  >
                    <option value="">Alle teams</option>
                    <option value="-">Zonder team</option>
                    {teams.map((t) => (
                      <option key={t} value={"+" + t}>
                        {t}
                      </option>
                    ))}
                    {filter.team.startsWith("+") &&
                      !teams.includes(filter.team.slice(1)) && (
                        <option value={filter.team}>
                          {filter.team.slice(1)}
                        </option>
                      )}
                  </select>
                  <select
                    aria-label="Filter op activiteit"
                    value={filter.status}
                    onChange={(e) =>
                      setFilter({ ...filter, status: e.target.value })
                    }
                  >
                    <option value="active">Actief</option>
                    <option value="inactive">Inactief</option>
                    <option value="all">Alle actoren</option>
                  </select>
                  <small>
                    {visibleActors.length} van {actors.length} actoren
                  </small>
                </div>
                {!visibleActors.length &&
                  !!actors.length &&
                  !(
                    filter.team.startsWith("+") &&
                    !teams.includes(filter.team.slice(1))
                  ) && <p role="status">Geen overeenkomende actoren.</p>}
                <ActorGrid
                  actors={visibleActors}
                  teams={teams}
                  teamFilter={filter.team}
                  status={filter.status}
                  selected={editor?.id}
                  open={(id, transfer = false) =>
                    openEditor({
                      kind: "actor",
                      id,
                      transfer: transfer ? ++transferRequest.current : 0,
                    })
                  }
                  onTeam={(team) =>
                    setFilter({
                      ...filter,
                      query: "",
                      team: "+" + team,
                      status: "active",
                    })
                  }
                  onAdded={() => setFilter({ ...filter, query: "" })}
                />
              </section>
            </div>
          )}
          {["general", "planning", "personal"].includes(tab) && (
            <GeneralSettings part={tab} key={tab} />
          )}
          {tab === "choices" && (
            <div id="settings-choices">
              <section
                className="settings-section"
                aria-labelledby="choices-title"
              >
                <div className="settings-section__heading">
                  <h2 id="choices-title">Overlegtypes</h2>
                </div>
                <div className="settings-choice-groups">
                  {configurableChoiceLists.map((definition) => {
                    const values = session.state.records.choiceLists
                      .filter((item) => item.listKey === definition.key)
                      .sort((a, b) => a.order - b.order)
                    return (
                      <section key={definition.key}>
                        <header>
                          <h3>
                            {definition.key === "meeting-type"
                              ? "Overleg"
                              : "Budget"}{" "}
                            · {definition.label}
                          </h3>
                          <Button
                            variant="tertiary"
                            onClick={() =>
                              openEditor({
                                kind: "choice",
                                listKey: definition.key,
                              })
                            }
                          >
                            + Waarde
                          </Button>
                        </header>
                        <ChoiceGrid
                          title={definition.label}
                          listKey={definition.key}
                          values={values}
                          open={(id) => openEditor({ kind: "choice", id })}
                        />
                      </section>
                    )
                  })}
                </div>
              </section>
            </div>
          )}
          {tab === "journal" && <JournalSettings />}
          {tab in fieldPages && (
            <div id="settings-fields">
              <FieldSettings
                key={tab}
                keys={fieldPages[tab as keyof typeof fieldPages]}
                pending={pending}
              />
            </div>
          )}
          {tab === "data" && (
            <div id="settings-data">
              <section
                className="settings-section"
                aria-labelledby="data-title"
              >
                <div className="settings-section__heading">
                  <div>
                    <p>Lokale opslag</p>
                    <h2 id="data-title">Gegevensbestand</h2>
                  </div>
                </div>
                <dl className="settings-data">
                  <div>
                    <dt>Bestand</dt>
                    <dd>{session.fileName}</dd>
                  </div>
                  <div>
                    <dt>Formaat</dt>
                    <dd>JSON · schema {session.schemaVersion}</dd>
                  </div>
                  <div>
                    <dt>In deze browser</dt>
                    <dd>
                      {local.label}
                      {local.drafts && <div>{local.drafts}</div>}
                    </dd>
                  </div>
                  <div>
                    <dt>JSON-bestand</dt>
                    <dd>{local.download}</dd>
                    <dd>
                      {dirty
                        ? "Wijzigingen nog niet gedownload"
                        : "Geen open wijzigingen"}
                    </dd>
                  </div>
                  <div>
                    <dt>Records</dt>
                    <dd>
                      {Object.values(session.state.records).reduce(
                        (total, collection) => total + collection.length,
                        0,
                      )}
                    </dd>
                  </div>
                </dl>
                <div className="settings-data__actions">
                  <Button onClick={saveJson}>JSON opslaan</Button>
                  <Button
                    variant="secondary"
                    onClick={() => setImportPanelOpen(true)}
                  >
                    Ander JSON-bestand openen
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={async () => {
                      try {
                        const snapshot = await loadSessionBeforeReplacement()
                        if (!snapshot) {
                          setSaveFeedback(
                            "Er is geen herstelpunt van vóór de laatste bestandswissel.",
                          )
                          return
                        }
                        useAppStore
                          .getState()
                          .setPendingSession(
                            personalSession(restoreDataSession(snapshot)),
                          )
                        setImportPanelOpen(true)
                      } catch {
                        setSaveFeedback(
                          "Het herstelpunt kon niet worden gelezen.",
                        )
                      }
                    }}
                  >
                    Herstelpunt vóór import
                  </Button>
                </div>
                {saveFeedback ? (
                  <p role="status" className="settings-data__feedback">
                    {saveFeedback}
                  </p>
                ) : null}
                <p className="settings-data__privacy">
                  Het bestand wordt lokaal opgebouwd en gedownload. Er wordt
                  geen projectdata naar een server verzonden.
                </p>
              </section>
            </div>
          )}
        </div>
        {editor ? (
          <SettingsDrawer
            key={editorKey(editor)}
            eyebrow={
              editor.id
                ? editor.kind === "actor"
                  ? "Actor"
                  : "Keuzewaarde"
                : "Nieuw record"
            }
            title={
              editor.kind === "actor"
                ? ((resolvedEditor as Actor)?.displayName ?? "Actor")
                : editor.id
                  ? "Keuzewaarde bewerken"
                  : "Nieuwe keuzewaarde"
            }
            onClose={() => openEditor()}
          >
            {editor.kind === "actor" && editor.id && resolvedEditor && (
              <ActorDetails
                key={editor.id + "-" + (editor.transfer ?? 0)}
                transfer={!!editor.transfer}
                actor={resolvedEditor as Actor}
                onClose={() => setEditor(undefined)}
              />
            )}
            {editor.kind === "choice" ? (
              <ChoiceForm
                record={resolvedEditor as ChoiceList | undefined}
                initialListKey={editor.listKey}
                onClose={() => setEditor(undefined)}
              />
            ) : null}
          </SettingsDrawer>
        ) : null}
      </div>
    </div>
  )
}
