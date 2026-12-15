import { useLocalStatus } from "../../design-system/components/local-status"
import type { WorkspaceDetails } from "../../domain"
import { personalSession } from "../../app/state/local-actor"
import { ActorGrid, ChoiceGrid } from "./settings-grid"
import { StructureExplorer } from "../structure/explorer"
import { buildPortfolioRows } from "../../application/queries"
import { todayAsLocalDate } from "../../utils"
import { useEffect } from "react"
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
import { useSearchParams } from "react-router-dom"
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
import {
  actorTypes,
  type Actor,
  type ChoiceList,
  type UUID,
} from "../../domain"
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
import { FieldSettings } from "../custom-fields/field-settings"

const service = new SettingsManagementService()

type SettingsTab =
  "general" | "structure" | "actors" | "choices" | "fields" | "data"
type Editor =
  { kind: "actor"; id?: UUID } | { kind: "choice"; id?: UUID; listKey?: string }

const tabs: readonly { key: SettingsTab; label: string }[] = [
  { key: "structure", label: "Structuur" },
  { key: "actors", label: "Actoren" },
  { key: "general", label: "Algemeen" },
  { key: "choices", label: "Keuzelijsten" },
  { key: "fields", label: "Objecten en velden" },
  { key: "data", label: "Gegevensbestand" },
]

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
        <Button
          variant="tertiary"
          onClick={onClose}
          aria-label="Beheerpaneel sluiten"
        >
          Sluiten
        </Button>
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
    formState: { errors },
  } = useForm<ActorSettingsValues>({
    defaultValues: record
      ? {
          displayName: record.displayName,
          type: record.type,
          email: record.email ?? "",
          organization: record.organization ?? "",
          role: record.role ?? "",
          active: record.active,
        }
      : {
          displayName: "",
          type: "Intern",
          email: "",
          organization: "",
          role: "",
          active: true,
        },
  })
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
          {actorTypes.map((type) => (
            <option key={type}>{type}</option>
          ))}
        </select>
      </label>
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
      <label>
        <span>
          Organisatie <em>optioneel</em>
        </span>
        <input {...register("organization")} />
      </label>
      <label>
        <span>
          Rol <em>optioneel</em>
        </span>
        <input {...register("role")} />
      </label>
      <label className="settings-form__checkbox">
        <input type="checkbox" {...register("active")} />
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
    formState: { errors },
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

function GeneralSettings() {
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
      <div className="settings-section__heading">
        <h2>Algemene instellingen</h2>
      </div>
      <div className="general-content">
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
        {error ? (
          <p role="alert">{error}</p>
        ) : (
          message && <p role="status">{message}</p>
        )}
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
      </div>
    </section>
  )
}
export function SettingsPage() {
  const [searchParameters, setSearchParameters] = useSearchParams()
  const session = useAppStore((state) => state.session)
  const local = useLocalStatus()
  const dirty = useAppStore((state) => state.dirty)
  const [actorSearch, setActorSearch] = useState("")
  const setImportPanelOpen = useAppStore((state) => state.setImportPanelOpen)
  const markSaved = useAppStore((state) => state.markSaved)
  const requestedTab = searchParameters.get("tab")
  const tab: SettingsTab = tabs.some((item) => item.key === requestedTab)
    ? (requestedTab as SettingsTab)
    : "structure"
  const [editor, setEditor] = useState<Editor>()
  const [saveFeedback, setSaveFeedback] = useState("")

  useEffect(() => {
    if (requestedTab)
      requestAnimationFrame(() =>
        document.getElementById("settings-" + requestedTab)?.scrollIntoView(),
      )
  }, [requestedTab])
  function selectTab(nextTab: SettingsTab) {
    const parameters = new URLSearchParams(searchParameters)
    parameters.set("tab", nextTab)
    requestAnimationFrame(() =>
      document.getElementById("settings-" + nextTab)?.scrollIntoView(),
    )
    setSearchParameters(parameters, { replace: true })
    setEditor(undefined)
  }

  const resolvedEditor = useMemo(() => {
    if (!session || !editor?.id) return undefined

    if (editor.kind === "actor")
      return session.state.indices.actorById.get(editor.id)
    return session.state.records.choiceLists.find(
      (item) => item.id === editor.id,
    )
  }, [editor, session])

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

  const actors = [...session.state.records.actors].sort((a, b) =>
    a.displayName.localeCompare(b.displayName, "nl"),
  )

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

  const visibleActors = actors.filter((a) =>
    [a.displayName, a.email, a.organization, a.role]
      .join(" ")
      .toLowerCase()
      .includes(actorSearch.trim().toLowerCase()),
  )
  return (
    <div className="settings-page workspace-page">
      <ModuleHeading title="Instellingen" />
      <select
        aria-label="Instellingencategorie"
        className="settings-picker"
        value={tab}
        onChange={(e) => selectTab(e.target.value as SettingsTab)}
      >
        {tabs.map((item) => (
          <option key={item.key} value={item.key}>
            {item.label}
          </option>
        ))}
      </select>
      <div
        className="settings-tabs"
        role="tablist"
        aria-label="Instellingencategorieën"
      >
        {tabs.map((item) => (
          <button
            type="button"
            role="tab"
            aria-selected={tab === item.key}
            key={item.key}
            onClick={() => selectTab(item.key)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div
        className={`settings-workspace${editor ? " settings-workspace--drawer" : ""}`}
      >
        <div className="settings-content">
          <div id="settings-structure">
            <StructureExplorer
              rows={buildPortfolioRows(session.state, todayAsLocalDate())}
            />
          </div>
          <div id="settings-actors">
            <section
              className="settings-section"
              aria-labelledby="actors-title"
            >
              <div className="settings-section__heading">
                <div>
                  <p>Personen en organisaties</p>
                  <h2 id="actors-title">Actoren</h2>
                </div>
                <Button onClick={() => setEditor({ kind: "actor" })}>
                  + Actor
                </Button>
              </div>
              <input
                autoComplete="off"
                className="actor-search"
                type="search"
                aria-label="Actoren zoeken"
                value={actorSearch}
                onChange={(e) => setActorSearch(e.target.value)}
                placeholder="Zoek naam, organisatie, rol of e-mail…"
              />
              {!visibleActors.length && !!actors.length && (
                <p role="status">Geen overeenkomende actoren.</p>
              )}
              <ActorGrid
                actors={visibleActors}
                open={(id) => setEditor({ kind: "actor", id })}
              />
            </section>
          </div>
          <div id="settings-general">
            <GeneralSettings key={session.state.records.config[0]?.dataSetId} />
          </div>
          <div id="settings-choices">
            <section
              className="settings-section"
              aria-labelledby="choices-title"
            >
              <div className="settings-section__heading">
                <div>
                  <h2 id="choices-title">Keuzelijsten</h2>
                </div>
                <Button onClick={() => setEditor({ kind: "choice" })}>
                  + Waarde
                </Button>
              </div>
              <p className="settings-hint">
                De keuzelijsten van projecten beheer je bij Objecten en velden →
                Projecten.
              </p>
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
                            setEditor({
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
                        open={(id) => setEditor({ kind: "choice", id })}
                      />
                    </section>
                  )
                })}
              </div>
            </section>
          </div>
          <div id="settings-fields">
            <FieldSettings key={session.state.records.config[0]?.dataSetId} />
          </div>
          <div id="settings-data">
            <section className="settings-section" aria-labelledby="data-title">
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
                Het bestand wordt lokaal opgebouwd en gedownload. Er wordt geen
                projectdata naar een server verzonden.
              </p>
            </section>
          </div>
        </div>
        {editor ? (
          <SettingsDrawer
            eyebrow={editor.id ? "Record bewerken" : "Nieuw record"}
            title={
              editor.kind === "actor"
                ? editor.id
                  ? "Actor bewerken"
                  : "Nieuwe actor"
                : editor.id
                  ? "Keuzewaarde bewerken"
                  : "Nieuwe keuzewaarde"
            }
            onClose={() => setEditor(undefined)}
          >
            {editor.kind === "actor" ? (
              <ActorForm
                record={resolvedEditor as Actor | undefined}
                onClose={() => setEditor(undefined)}
              />
            ) : null}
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
