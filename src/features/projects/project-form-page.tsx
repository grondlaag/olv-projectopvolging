import type { NormalizedDomainState } from "../../application/services"
import { applyZodErrors } from "../../design-system/patterns/apply-form-errors"
import { InlineActorPanel } from "./inline-actor-panel"
import { CustomFieldInputs } from "../custom-fields/custom-field-inputs"
import {
  fieldsFor,
  saveCustomValues,
} from "../../application/services/customization-service"
import type { CustomFieldValues } from "../../domain"
import { useEffect, useMemo, useState } from "react"
import { flushSync } from "react-dom"
import { useForm, useWatch, type FieldPath } from "react-hook-form"
import {
  Link,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom"
import {
  ProjectManagementError,
  ProjectManagementService,
  SettingsManagementError,
  SettingsManagementService,
} from "../../application/services"
import { useAppStore } from "../../app/state/app-store"
import { safeReturnTo } from "../../app/routing"
import {
  Button,
  EmptyState,
  ErrorState,
  SearchableSelect,
} from "../../design-system/components"
import {
  UnsavedFormDialog,
  useEscapeKey,
  useUnsavedFormGuard,
} from "../../design-system/patterns"
import {
  projectStatuses,
  projectSizes,
  projectSizeFte,
  type Chapter,
  type Cluster,
  type Project,
  type UUID,
} from "../../domain"
import {
  chapterFormSchema,
  clusterFormSchema,
  clusterValuesToInput,
  projectFormSchema,
  projectValuesToInput,
  type ChapterFormValues,
  type ClusterFormValues,
  type ProjectFormValues,
} from "./project-form-schema"
import "./project-form-page.css"

const projectManagementService = new ProjectManagementService()
const settingsManagementService = new SettingsManagementService()

function emptyProjectValues(): ProjectFormValues {
  return {
    code: "",
    title: "",
    description: "",
    chapterId: "",
    clusterId: "",
    status: "Idee",
    phase: "",
    site: "",
    location: "",
    department: "",
    coordinatorActorId: "",
    startDate: "",
    plannedEndDate: "",
    actualEndDate: "",
    progressPercent: "0",
    size: "",
    documentsUrl: "",
  }
}

function projectValues(project: Project): ProjectFormValues {
  return {
    code: project.code,
    title: project.title,
    description: project.description,
    chapterId: project.chapterId,
    clusterId: project.clusterId ?? "",
    status: project.status,
    phase: project.phase,
    site: project.site ?? "",
    location: project.location ?? "",
    department: project.department ?? "",
    coordinatorActorId: project.coordinatorActorId ?? "",
    startDate: project.startDate ?? "",
    plannedEndDate: project.plannedEndDate ?? "",
    actualEndDate: project.actualEndDate ?? "",
    progressPercent: String(project.progressPercent ?? 0),
    size: project.size ?? "",
    documentsUrl: project.documentsUrl ?? "",
  }
}

interface InlineChapterPanelProps {
  onClose: () => void
  onSaved: (chapter: Chapter) => void
}

function InlineChapterPanel({ onClose, onSaved }: InlineChapterPanelProps) {
  useEscapeKey(onClose)
  const replaceDomainState = useAppStore((state) => state.replaceDomainState)
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ChapterFormValues>({ defaultValues: { code: "", title: "" } })

  const submit = handleSubmit((values) => {
    const parsed = chapterFormSchema.safeParse(values)
    if (!parsed.success) {
      applyZodErrors(parsed.error.issues, setError)
      return
    }
    const state = useAppStore.getState().session?.state
    if (!state) return
    try {
      const result = settingsManagementService.createChapter(state, {
        ...parsed.data,
        active: true,
      })
      flushSync(() => replaceDomainState(result.state))
      onSaved(result.record)
    } catch (error) {
      if (error instanceof SettingsManagementError) {
        setError(error.field as FieldPath<ChapterFormValues>, {
          message: error.message,
        })
      }
    }
  })

  return (
    <aside
      className="project-inline-panel"
      role="dialog"
      aria-modal="false"
      aria-labelledby="new-chapter-title"
    >
      <header>
        <div>
          <span>In projectcontext</span>
          <h2 id="new-chapter-title">Nieuw hoofdstuk</h2>
        </div>
        <Button
          variant="tertiary"
          onClick={onClose}
          aria-label="Hoofdstukpaneel sluiten"
        >
          Sluiten
        </Button>
      </header>
      <p>
        Het hoofdstuk wordt in de gegevensset bewaard en meteen voor dit project
        geselecteerd.
      </p>
      <form onSubmit={(event) => void submit(event)} noValidate>
        <label>
          <span>Hoofdstukcode</span>
          <input {...register("code")} aria-invalid={Boolean(errors.code)} />
          {errors.code ? (
            <small role="alert">{errors.code.message}</small>
          ) : null}
        </label>
        <label>
          <span>Hoofdstuktitel</span>
          <input {...register("title")} aria-invalid={Boolean(errors.title)} />
          {errors.title ? (
            <small role="alert">{errors.title.message}</small>
          ) : null}
        </label>
        <div className="project-inline-panel__actions">
          <Button type="submit" disabled={isSubmitting}>
            Hoofdstuk opslaan
          </Button>
          <Button variant="tertiary" onClick={onClose}>
            Annuleren
          </Button>
        </div>
      </form>
    </aside>
  )
}

interface InlineClusterPanelProps {
  chapterId: UUID
  onClose: () => void
  onSaved: (cluster: Cluster) => void
}

function InlineClusterPanel({
  chapterId,
  onClose,
  onSaved,
}: InlineClusterPanelProps) {
  useEscapeKey(onClose)
  const replaceDomainState = useAppStore((state) => state.replaceDomainState)
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ClusterFormValues>({
    defaultValues: { code: "", title: "", description: "" },
  })

  const submit = handleSubmit((values) => {
    const parsed = clusterFormSchema.safeParse(values)
    if (!parsed.success) {
      applyZodErrors(parsed.error.issues, setError)
      return
    }
    const state = useAppStore.getState().session?.state
    if (!state) return
    try {
      const result = projectManagementService.createCluster(
        state,
        clusterValuesToInput(parsed.data, chapterId),
      )
      flushSync(() => replaceDomainState(result.state))
      onSaved(result.record)
    } catch (error) {
      if (error instanceof ProjectManagementError) {
        for (const issue of error.issues) {
          setError(issue.field as FieldPath<ClusterFormValues>, {
            message: issue.message,
          })
        }
      }
    }
  })

  return (
    <aside
      className="project-inline-panel"
      role="dialog"
      aria-modal="false"
      aria-labelledby="new-cluster-title"
    >
      <header>
        <div>
          <span>In projectcontext</span>
          <h2 id="new-cluster-title">Nieuwe cluster</h2>
        </div>
        <Button
          variant="tertiary"
          onClick={onClose}
          aria-label="Clusterpaneel sluiten"
        >
          Sluiten
        </Button>
      </header>
      <p>
        De cluster wordt bewaard in de huidige sessie en meteen in het project
        geselecteerd.
      </p>
      <form onSubmit={(event) => void submit(event)} noValidate>
        <label>
          <span>Clustercode</span>
          <input {...register("code")} aria-invalid={Boolean(errors.code)} />
          {errors.code ? (
            <small role="alert">{errors.code.message}</small>
          ) : null}
        </label>
        <label>
          <span>Clusternaam</span>
          <input {...register("title")} aria-invalid={Boolean(errors.title)} />
          {errors.title ? (
            <small role="alert">{errors.title.message}</small>
          ) : null}
        </label>
        <label>
          <span>
            Omschrijving <em>optioneel</em>
          </span>
          <textarea rows={4} {...register("description")} />
        </label>
        <div className="project-inline-panel__actions">
          <Button type="submit" disabled={isSubmitting}>
            Cluster opslaan
          </Button>
          <Button variant="tertiary" onClick={onClose}>
            Annuleren
          </Button>
        </div>
      </form>
    </aside>
  )
}

export function ProjectFormPage() {
  const { projectId } = useParams<{ projectId: string }>()
  return (
    <ProjectEditor
      key={projectId ?? "new"}
      projectId={projectId as UUID | undefined}
    />
  )
}

export function ProjectEditor({
  projectId,
  onClose,
}: {
  projectId?: UUID | undefined
  onClose?: () => void
}) {
  const navigate = useNavigate()
  const origin = useLocation()
  const [searchParameters] = useSearchParams()
  const isPanel = Boolean(onClose)
  const [lastEdit, remember] = useState<{
    before: NormalizedDomainState
    after: NormalizedDomainState
  }>()
  const [saved, setSaved] = useState(false)
  const isEditing = Boolean(projectId)
  const session = useAppStore((state) => state.session)
  const replaceDomainState = useAppStore((state) => state.replaceDomainState)
  const setImportPanelOpen = useAppStore((state) => state.setImportPanelOpen)
  const [inlinePanel, setInlinePanel] = useState<
    "chapter" | "cluster" | "actor"
  >()
  const project = projectId
    ? session?.state.indices.projectById.get(projectId as UUID)
    : undefined

  const groupId = searchParameters.get("groep") as UUID
  const groupCluster = session?.state.indices.clusterById.get(groupId)
  const groupChapter = session?.state.indices.chapterById.get(groupId)
  const [customValues, setCustomValues] = useState<CustomFieldValues>(
    project?.customFields ?? {},
  )
  const [customDirty, setCustomDirty] = useState(false)

  const {
    register,
    control,
    handleSubmit,
    setValue,
    setError,
    reset,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<ProjectFormValues>({
    defaultValues: project
      ? projectValues(project)
      : {
          ...emptyProjectValues(),
          chapterId: groupCluster?.chapterId ?? groupChapter?.id ?? "",
          clusterId: groupCluster?.id ?? "",
        },
  })
  const { blocker, allowNextNavigation } = useUnsavedFormGuard(
    isDirty || customDirty,
  )
  useEscapeKey(
    () => onClose?.(),
    isPanel && !inlinePanel && blocker.state !== "blocked",
  )

  const chapterId = useWatch({ control, name: "chapterId" })
  const clusterId = useWatch({ control, name: "clusterId" })
  const clusters = useMemo(
    () =>
      session?.state.records.clusters
        .filter(
          (cluster) => cluster.audit.active && cluster.chapterId === chapterId,
        )
        .sort((left, right) => left.order - right.order) ?? [],
    [chapterId, session],
  )
  const actors = useMemo(
    () =>
      session?.state.records.actors
        .filter((actor) => actor.active && actor.audit.active)
        .sort((left, right) =>
          left.displayName.localeCompare(right.displayName),
        ) ?? [],
    [session],
  )
  const choiceOptions = useMemo(() => {
    const grouped = new Map<string, string[]>()
    for (const choice of session?.state.records.choiceLists ?? []) {
      if (!choice.active || !choice.audit.active) continue
      const values = grouped.get(choice.listKey) ?? []
      values.push(choice.label)
      grouped.set(choice.listKey, values)
    }
    return grouped
  }, [session])

  useEffect(() => {
    if (!clusterId) return
    const cluster = session?.state.indices.clusterById.get(clusterId as UUID)
    if (!cluster || cluster.chapterId !== chapterId) {
      setValue("clusterId", "", { shouldDirty: true })
    }
  }, [chapterId, clusterId, session, setValue])

  if (!session) {
    return (
      <EmptyState
        title="Projectbeheer vereist een gegevensset"
        description="Open een bestaand JSON-bestand of start een nieuwe gegevensset."
        action={
          <Button onClick={() => setImportPanelOpen(true)}>
            JSON openen of nieuw starten
          </Button>
        }
      />
    )
  }

  if (isEditing && !project) {
    return (
      <ErrorState
        title="Project niet gevonden"
        description="Dit project-ID bestaat niet in de geopende gegevensset."
      />
    )
  }

  const submit = handleSubmit((values) => {
    const parsed = projectFormSchema.safeParse(values)
    if (!parsed.success) {
      applyZodErrors(parsed.error.issues, setError)
      return
    }
    try {
      const latestState = useAppStore.getState().session?.state
      if (!latestState) return
      const input = projectValuesToInput(parsed.data)
      const result = project
        ? projectManagementService.updateProject(latestState, project.id, input)
        : projectManagementService.createProject(latestState, input)
      const nextState = fieldsFor(result.state.records, "projects").length
        ? saveCustomValues(
            result.state,
            "projects",
            result.record.id,
            customValues,
          )
        : result.state
      if (isPanel) remember({ before: latestState, after: nextState })
      replaceDomainState(nextState)
      setCustomDirty(false)
      reset(projectValues(result.record))
      setSaved(true)
      if (isPanel) return
      allowNextNavigation()
      const fallback = `/projects/${result.record.id}`
      navigate(
        project
          ? safeReturnTo(searchParameters.get("returnTo"), fallback)
          : fallback,
        {
          replace: isEditing,
          state: { saved: true },
        },
      )
    } catch (error) {
      if (error instanceof ProjectManagementError) {
        for (const issue of error.issues) {
          setError(issue.field as FieldPath<ProjectFormValues>, {
            message: issue.message,
          })
        }
      } else {
        setError("root", {
          message:
            error instanceof Error
              ? error.message
              : "Project opslaan mislukt. Je invoer blijft behouden.",
        })
      }
    }
  })

  const canRestore =
    isPanel && !isDirty && !customDirty && lastEdit?.after === session.state
  function restoreEdit() {
    if (
      !canRestore ||
      !lastEdit ||
      !project ||
      useAppStore.getState().session?.state !== lastEdit.after
    )
      return
    const original = lastEdit.before.indices.projectById.get(project.id)
    if (!original) return
    replaceDomainState(lastEdit.before)
    reset(projectValues(original))
    setCustomValues(original.customFields ?? {})
    setSaved(false)
    remember(undefined)
  }
  const cancelTarget = project
    ? safeReturnTo(searchParameters.get("returnTo"), `/projects/${project.id}`)
    : "/portfolio"

  return (
    <div
      className={`project-form-page${isPanel ? " project-form-page--inspector" : ""}`}
    >
      {isPanel ? (
        <header className="project-inspector__header">
          <div>
            <span>Project · {project?.code}</span>
            <h2 id="project-inspector-title">Projecteigenschappen</h2>
            <p>{project?.title}</p>
            {canRestore && (
              <Button type="button" variant="tertiary" onClick={restoreEdit}>
                Wijziging ongedaan maken
              </Button>
            )}
            <Link
              state={origin.pathname === "/portfolio" ? origin.state : null}
              to={`/projects/${projectId}`}
            >
              Open volledig dossier
            </Link>
          </div>
          <Button
            variant="tertiary"
            onClick={onClose}
            aria-label="Paneel sluiten"
          >
            Sluiten
          </Button>
        </header>
      ) : (
        <>
          <nav
            className="project-form-page__breadcrumb"
            aria-label="Kruimelpad"
          >
            <Link to="/portfolio">Portfolio</Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page">
              {project ? "Project bewerken" : "Nieuw project"}
            </span>
          </nav>

          <header className="project-form-page__header">
            <div>
              <p>{project ? project.code : "Projectbeheer"}</p>
              <h1>{project ? "Project bewerken" : "Nieuw project"}</h1>
              <span>
                Vul de dossierbasis in. Wijzigingen worden pas bij opslaan in de
                lokale sessie verwerkt.
              </span>
            </div>
            <Link className="project-form-page__cancel" to={cancelTarget}>
              Annuleren
            </Link>
          </header>
        </>
      )}

      <div
        className={`project-form-page__workspace ${inlinePanel ? "project-form-page__workspace--panel" : ""}`}
      >
        <form
          className="project-form"
          data-dirty={isDirty || customDirty}
          onKeyDown={(e) => {
            if (
              canRestore &&
              (e.ctrlKey || e.metaKey) &&
              !e.shiftKey &&
              e.key.toLowerCase() === "z"
            ) {
              e.preventDefault()
              e.stopPropagation()
              restoreEdit()
            }
          }}
          onBlur={(e) => {
            const next = e.relatedTarget
            if (
              !isPanel ||
              !project ||
              !isDirty ||
              customDirty ||
              isSubmitting ||
              inlinePanel ||
              !(next instanceof HTMLElement) ||
              !e.currentTarget.contains(next)
            )
              return
            if (
              e.target.matches("input[name],textarea[name],select[name]") &&
              next.matches("input[name],textarea[name],select[name]")
            )
              void submit()
          }}
          onSubmit={(event) => void submit(event)}
          noValidate
        >
          <section aria-labelledby="project-identity">
            <div className="project-form__section-heading">
              <span>01</span>
              <div>
                <h2 id="project-identity">Identiteit</h2>
                <p>De herkenbare basis van het projectdossier.</p>
              </div>
            </div>
            <div className="project-form__grid project-form__grid--identity">
              <label>
                <span>Projectcode</span>
                <input
                  {...register("code")}
                  aria-invalid={Boolean(errors.code)}
                />
                {errors.code ? (
                  <small role="alert">{errors.code.message}</small>
                ) : null}
              </label>
              <label className="project-form__wide">
                <span>Titel</span>
                <input
                  {...register("title")}
                  aria-invalid={Boolean(errors.title)}
                />
                {errors.title ? (
                  <small role="alert">{errors.title.message}</small>
                ) : null}
              </label>
              <label className="project-form__full">
                <span>Omschrijving</span>
                <textarea rows={5} {...register("description")} />
              </label>
              <label>
                <span>Status</span>
                <select {...register("status")}>
                  {projectStatuses.map((status) => (
                    <option key={status}>{status}</option>
                  ))}
                </select>
              </label>
              <label>
                <span>Fase</span>
                <input list="project-phase-options" {...register("phase")} />
                <datalist id="project-phase-options">
                  {(choiceOptions.get("project-phase") ?? []).map((value) => (
                    <option value={value} key={value} />
                  ))}
                </datalist>
              </label>
            </div>
          </section>

          <section aria-labelledby="project-context">
            <div className="project-form__section-heading">
              <span>02</span>
              <div>
                <h2 id="project-context">Organisatie en context</h2>
              </div>
            </div>
            <div className="project-form__grid">
              {isPanel && project ? (
                <label className="project-form__full">
                  Groep
                  <select
                    value={clusterId || chapterId}
                    onChange={(e) => {
                      const id = e.target.value as UUID
                      const c = session.state.indices.clusterById.get(id)
                      setValue("chapterId", c?.chapterId ?? id, {
                        shouldDirty: true,
                      })
                      setValue("clusterId", c?.id ?? "", { shouldDirty: true })
                    }}
                  >
                    {[
                      ...session.state.records.chapters,
                      ...session.state.records.clusters,
                    ]
                      .filter(
                        (g) =>
                          g.audit.active || g.id === (clusterId || chapterId),
                      )
                      .map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.code === "H-000"
                            ? "Hoogste niveau"
                            : g.code + " · " + g.title}
                        </option>
                      ))}
                  </select>
                </label>
              ) : (
                <>
                  <SearchableSelect
                    label="Hoofdstuk"
                    emptyLabel="Kies een hoofdstuk"
                    options={session.state.records.chapters
                      .filter(
                        (chapter) =>
                          chapter.audit.active ||
                          chapter.id === project?.chapterId,
                      )
                      .sort((left, right) => left.order - right.order)
                      .map((chapter) => ({
                        value: chapter.id,
                        label: `${chapter.code} · ${chapter.title}`,
                      }))}
                    action={
                      <Button
                        variant="tertiary"
                        onClick={() => setInlinePanel("chapter")}
                      >
                        + Nieuw hoofdstuk
                      </Button>
                    }
                    aria-invalid={Boolean(errors.chapterId)}
                    error={
                      errors.chapterId ? (
                        <small role="alert">{errors.chapterId.message}</small>
                      ) : null
                    }
                    {...register("chapterId")}
                  />
                  <SearchableSelect
                    label="Cluster (optioneel)"
                    emptyLabel="Zonder cluster"
                    options={clusters.map((cluster) => ({
                      value: cluster.id,
                      label: `${cluster.code} · ${cluster.title}`,
                    }))}
                    disabled={!chapterId}
                    action={
                      <Button
                        variant="tertiary"
                        disabled={!chapterId}
                        onClick={() => setInlinePanel("cluster")}
                      >
                        + Nieuwe cluster
                      </Button>
                    }
                    aria-invalid={Boolean(errors.clusterId)}
                    error={
                      errors.clusterId ? (
                        <small role="alert">{errors.clusterId.message}</small>
                      ) : null
                    }
                    {...register("clusterId")}
                  />
                </>
              )}
              <div className="project-form__full">
                <SearchableSelect
                  label="Projectcoördinator (optioneel)"
                  emptyLabel="Geen coördinator"
                  options={actors.map((actor) => ({
                    value: actor.id,
                    label: `${actor.displayName}${actor.organization ? ` · ${actor.organization}` : ""}`,
                  }))}
                  action={
                    <Button
                      variant="tertiary"
                      onClick={() => setInlinePanel("actor")}
                    >
                      + Nieuwe actor
                    </Button>
                  }
                  aria-invalid={Boolean(errors.coordinatorActorId)}
                  error={
                    errors.coordinatorActorId ? (
                      <small role="alert">
                        {errors.coordinatorActorId.message}
                      </small>
                    ) : null
                  }
                  {...register("coordinatorActorId")}
                />
              </div>
              <label>
                <span>
                  Site <em>optioneel</em>
                </span>
                <input list="project-site-options" {...register("site")} />
                <datalist id="project-site-options">
                  {(choiceOptions.get("site") ?? []).map((value) => (
                    <option value={value} key={value} />
                  ))}
                </datalist>
              </label>
              <label>
                <span>
                  Locatie <em>optioneel</em>
                </span>
                <input
                  list="project-location-options"
                  {...register("location")}
                />
                <datalist id="project-location-options">
                  {(choiceOptions.get("location") ?? []).map((value) => (
                    <option value={value} key={value} />
                  ))}
                </datalist>
              </label>
              <label className="project-form__full">
                <span>
                  Afdeling <em>optioneel</em>
                </span>
                <input
                  list="project-department-options"
                  {...register("department")}
                />
                <datalist id="project-department-options">
                  {(choiceOptions.get("department") ?? []).map((value) => (
                    <option value={value} key={value} />
                  ))}
                </datalist>
              </label>
            </div>
          </section>

          <section aria-labelledby="project-planning">
            <div className="project-form__section-heading">
              <span>03</span>
              <div>
                <h2 id="project-planning">Kernplanning</h2>
                <p>
                  Samenvattende projectdata; detailplanning volgt in een latere
                  fase.
                </p>
              </div>
            </div>
            <div className="project-form__grid project-form__grid--three">
              <label>
                <span>
                  Startdatum <em>optioneel</em>
                </span>
                <input
                  type="date"
                  {...register("startDate")}
                  aria-invalid={Boolean(errors.startDate)}
                />
                {errors.startDate ? (
                  <small role="alert">{errors.startDate.message}</small>
                ) : null}
              </label>
              <label>
                <span>
                  Geplande einddatum <em>optioneel</em>
                </span>
                <input
                  type="date"
                  {...register("plannedEndDate")}
                  aria-invalid={Boolean(errors.plannedEndDate)}
                />
                {errors.plannedEndDate ? (
                  <small role="alert">{errors.plannedEndDate.message}</small>
                ) : null}
              </label>
              <label>
                <span>
                  Actuele einddatum <em>optioneel</em>
                </span>
                <input
                  type="date"
                  {...register("actualEndDate")}
                  aria-invalid={Boolean(errors.actualEndDate)}
                />
                {errors.actualEndDate ? (
                  <small role="alert">{errors.actualEndDate.message}</small>
                ) : null}
              </label>
              <label>
                <span>
                  Voortgang (%) <em>optioneel</em>
                </span>
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="1"
                  {...register("progressPercent")}
                  aria-invalid={Boolean(errors.progressPercent)}
                />
                {errors.progressPercent ? (
                  <small role="alert">{errors.progressPercent.message}</small>
                ) : null}
              </label>
              <label>
                <span>
                  Projectomvang <em>optioneel</em>
                </span>
                <select {...register("size")}>
                  <option value="">Nog niet ingeschaald</option>
                  {projectSizes.map((size) => (
                    <option value={size} key={size}>
                      {size} · indicatief{" "}
                      {projectSizeFte[size].toLocaleString("nl-BE")} VTE
                    </option>
                  ))}
                </select>
                <small>
                  Gebruikt voor de indicatieve resourcevraag in Planning.
                </small>
              </label>
            </div>
          </section>

          <section aria-labelledby="project-reference">
            <div className="project-form__section-heading">
              <span>04</span>
              <div>
                <h2 id="project-reference">Documenten</h2>
                <p>
                  Een optionele verwijzing; documenten zelf blijven buiten de
                  app.
                </p>
              </div>
            </div>
            <div className="project-form__grid">
              <label className="project-form__full">
                <span>
                  Documenten-URL <em>optioneel</em>
                </span>
                <input
                  type="url"
                  placeholder="https://…"
                  {...register("documentsUrl")}
                  aria-invalid={Boolean(errors.documentsUrl)}
                />
                {errors.documentsUrl ? (
                  <small role="alert">{errors.documentsUrl.message}</small>
                ) : null}
              </label>
            </div>
          </section>

          <CustomFieldInputs
            fields={fieldsFor(session.state.records, "projects")}
            values={customValues}
            onChange={(values) => {
              setCustomValues(values)
              setCustomDirty(true)
            }}
          />
          {errors.root ? <p role="alert">{errors.root.message}</p> : null}
          <footer className="project-form__footer">
            <div role="status">
              <strong>
                {isDirty || customDirty
                  ? "Niet-bewaarde invoer"
                  : saved
                    ? "Wijzigingen toegepast"
                    : "Projectgegevens"}
              </strong>
              <span>
                Opslaan werkt de sessie bij. Download een bestand om je werk mee
                te nemen.
              </span>
            </div>
            {isPanel ? (
              <Button variant="tertiary" onClick={onClose}>
                Annuleren
              </Button>
            ) : null}
            <Button
              type="submit"
              disabled={isSubmitting || (isPanel && !isDirty && !customDirty)}
            >
              {project ? "Wijzigingen opslaan" : "Project opslaan"}
            </Button>
          </footer>
        </form>

        {inlinePanel === "chapter" ? (
          <InlineChapterPanel
            onClose={() => setInlinePanel(undefined)}
            onSaved={(chapter) => {
              setValue("chapterId", chapter.id, {
                shouldDirty: true,
                shouldValidate: true,
              })
              setValue("clusterId", "", { shouldDirty: true })
              setInlinePanel(undefined)
            }}
          />
        ) : null}
        {inlinePanel === "cluster" && chapterId ? (
          <InlineClusterPanel
            chapterId={chapterId as UUID}
            onClose={() => setInlinePanel(undefined)}
            onSaved={(cluster) => {
              setValue("clusterId", cluster.id, {
                shouldDirty: true,
                shouldValidate: true,
              })
              setInlinePanel(undefined)
            }}
          />
        ) : null}
        {inlinePanel === "actor" ? (
          <InlineActorPanel
            onClose={() => setInlinePanel(undefined)}
            onSaved={(actor) => {
              setValue("coordinatorActorId", actor.id, {
                shouldDirty: true,
                shouldValidate: true,
              })
              setInlinePanel(undefined)
            }}
          />
        ) : null}
      </div>
      <UnsavedFormDialog blocker={blocker} />
    </div>
  )
}
