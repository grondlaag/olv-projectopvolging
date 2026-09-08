import { useMemo } from "react"
import { useForm, useWatch, type FieldPath } from "react-hook-form"
import { Link } from "react-router-dom"
import {
  ProjectManagementError,
  ProjectManagementService,
} from "../../application/services"
import { useAppStore } from "../../app/state/app-store"
import { Button } from "../../design-system/components"
import {
  useEscapeKey,
  useUnsavedFormGuard,
  UnsavedFormDialog,
} from "../../design-system/patterns"
import {
  projectSizes,
  projectStatuses,
  type Project,
  type UUID,
} from "../../domain"
import {
  projectFormSchema,
  projectValuesToInput,
  type ProjectFormValues,
} from "./project-form-schema"
import "./project-inspector.css"

const projectService = new ProjectManagementService()

function valuesFor(project: Project): ProjectFormValues {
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

export function ProjectInspector({
  projectId,
  onClose,
}: {
  projectId: UUID
  onClose: () => void
}) {
  const session = useAppStore((state) => state.session)!
  const replaceDomainState = useAppStore((state) => state.replaceDomainState)
  const project = session.state.indices.projectById.get(projectId)
  const {
    register,
    control,
    handleSubmit,
    setError,
    setValue,
    reset,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<ProjectFormValues>({
    ...(project ? { defaultValues: valuesFor(project) } : {}),
  })
  const chapterId = useWatch({ control, name: "chapterId" })
  const { blocker, allowNextNavigation } = useUnsavedFormGuard(isDirty)
  const clusters = useMemo(
    () =>
      session.state.records.clusters
        .filter(
          (cluster) => cluster.audit.active && cluster.chapterId === chapterId,
        )
        .sort((left, right) => left.order - right.order),
    [chapterId, session],
  )
  const actors = useMemo(
    () =>
      session.state.records.actors
        .filter((actor) => actor.active && actor.audit.active)
        .sort((left, right) =>
          left.displayName.localeCompare(right.displayName, "nl"),
        ),
    [session],
  )

  function close() {
    if (
      isDirty &&
      !window.confirm("Niet-opgeslagen projectwijzigingen verwerpen?")
    )
      return
    allowNextNavigation()
    onClose()
  }

  useEscapeKey(close)

  if (!project) return null

  const submit = handleSubmit((values) => {
    const parsed = projectFormSchema.safeParse(values)
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = issue.path[0]
        if (typeof field === "string")
          setError(field as FieldPath<ProjectFormValues>, {
            message: issue.message,
          })
      }
      return
    }
    const state = useAppStore.getState().session?.state
    if (!state) return
    try {
      const result = projectService.updateProject(
        state,
        project.id,
        projectValuesToInput(parsed.data),
      )
      replaceDomainState(result.state)
      reset(valuesFor(result.record))
    } catch (error) {
      if (!(error instanceof ProjectManagementError)) {
        setError("root", {
          message:
            error instanceof Error
              ? error.message
              : "Project opslaan mislukt. Je invoer blijft behouden.",
        })
        return
      }
      for (const issue of error.issues)
        setError(issue.field as FieldPath<ProjectFormValues>, {
          message: issue.message,
        })
    }
  })

  return (
    <>
      <aside
        className="project-inspector record-inspector"
        role="dialog"
        aria-modal="false"
        aria-labelledby="project-inspector-title"
      >
        <header className="project-inspector__header">
          <div>
            <span>Project · {project.code}</span>
            <h2 id="project-inspector-title">Projecteigenschappen</h2>
            <p>De huidige werkruimte en filters blijven behouden.</p>
          </div>
          <Button
            variant="tertiary"
            onClick={close}
            aria-label="Paneel sluiten"
          >
            Sluiten
          </Button>
        </header>
        <form
          className="project-inspector__form"
          onSubmit={(event) => void submit(event)}
          noValidate
        >
          <section>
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
              <input {...register("phase")} />
            </label>
            <label className="project-inspector__wide">
              <span>Omschrijving</span>
              <textarea rows={4} {...register("description")} />
            </label>
          </section>

          <details open>
            <summary>Organisatie en planning</summary>
            <div className="project-inspector__details">
              <label>
                <span>Hoofdstuk</span>
                <select
                  {...register("chapterId", {
                    onChange: () =>
                      setValue("clusterId", "", { shouldDirty: true }),
                  })}
                >
                  {session.state.records.chapters
                    .filter(
                      (chapter) =>
                        chapter.audit.active ||
                        chapter.id === project.chapterId,
                    )
                    .sort((left, right) => left.order - right.order)
                    .map((chapter) => (
                      <option value={chapter.id} key={chapter.id}>
                        {chapter.code} · {chapter.title}
                      </option>
                    ))}
                </select>
                {errors.chapterId ? (
                  <small role="alert">{errors.chapterId.message}</small>
                ) : null}
              </label>
              <label>
                <span>Cluster</span>
                <select {...register("clusterId")}>
                  <option value="">Zonder cluster</option>
                  {clusters.map((cluster) => (
                    <option value={cluster.id} key={cluster.id}>
                      {cluster.code} · {cluster.title}
                    </option>
                  ))}
                </select>
                {errors.clusterId ? (
                  <small role="alert">{errors.clusterId.message}</small>
                ) : null}
              </label>
              <label>
                <span>Coördinator</span>
                <select {...register("coordinatorActorId")}>
                  <option value="">Geen coördinator</option>
                  {actors.map((actor) => (
                    <option value={actor.id} key={actor.id}>
                      {actor.displayName}
                    </option>
                  ))}
                </select>
                {errors.coordinatorActorId ? (
                  <small role="alert">
                    {errors.coordinatorActorId.message}
                  </small>
                ) : null}
              </label>
              <label>
                <span>Omvang</span>
                <select {...register("size")}>
                  <option value="">Niet bepaald</option>
                  {projectSizes.map((size) => (
                    <option key={size}>{size}</option>
                  ))}
                </select>
              </label>
              <label>
                <span>Startdatum</span>
                <input type="date" {...register("startDate")} />
              </label>
              <label>
                <span>Geplande einddatum</span>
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
                <span>Werkelijke einddatum</span>
                <input type="date" {...register("actualEndDate")} />
                {errors.actualEndDate ? (
                  <small role="alert">{errors.actualEndDate.message}</small>
                ) : null}
              </label>
              <label>
                <span>Voortgang (%)</span>
                <input
                  type="number"
                  min="0"
                  max="100"
                  {...register("progressPercent")}
                />
                {errors.progressPercent ? (
                  <small role="alert">{errors.progressPercent.message}</small>
                ) : null}
              </label>
              <label>
                <span>Site</span>
                <input {...register("site")} />
              </label>
              <label>
                <span>Locatie</span>
                <input {...register("location")} />
              </label>
              <label>
                <span>Afdeling</span>
                <input {...register("department")} />
              </label>
              <label className="project-inspector__wide">
                <span>Documenten-URL</span>
                <input type="url" {...register("documentsUrl")} />
                {errors.documentsUrl ? (
                  <small role="alert">{errors.documentsUrl.message}</small>
                ) : null}
              </label>
            </div>
          </details>

          <footer>
            {errors.root ? <p role="alert">{errors.root.message}</p> : null}
            <Button type="submit" disabled={isSubmitting || !isDirty}>
              Wijzigingen opslaan
            </Button>
            <Button variant="tertiary" onClick={close}>
              Annuleren
            </Button>
            <Link to={`/projects/${project.id}`}>Open volledig dossier</Link>
            <small>
              {isDirty
                ? "Niet-opgeslagen wijzigingen"
                : "Project is bijgewerkt"}
            </small>
          </footer>
        </form>
      </aside>
      <UnsavedFormDialog blocker={blocker} />
    </>
  )
}
