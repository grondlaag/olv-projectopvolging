import { useInspectorDraft } from "../../design-system/patterns/use-inspector-draft"
import { InspectorDismiss } from "../../design-system/components/inspector-dismiss"
import { createPortal } from "react-dom"
import { FieldGroup } from "../custom-fields/field-group"
import { ConversionDialog } from "./conversion-dialog"
import {
  deleteEmptyProject,
  mergedInto,
} from "../../application/services/dossier-conversion"
import { isProjectClosed } from "../../application/queries/portfolio-query"
import { projectGroups } from "../../application/queries/project-groups"
import {
  projectInGroup,
  nextProjectCode,
  projectCodeAvailable,
} from "../../application/services/project-start"
import { addProjectGroup } from "../../application/services/group-tree"
import { ensureInboxChapter } from "../../application/services/project-inbox"
import { portfolioReturn } from "../portfolio/portfolio-return"
import {
  projectFields,
  projectFieldError,
  hasChoices,
} from "../../application/services/project-fields"
import type { NormalizedDomainState } from "../../application/services"
import { applyZodErrors } from "../../design-system/patterns/apply-form-errors"
import { InlineActorPanel } from "./inline-actor-panel"
import { CustomFieldInputs } from "../custom-fields/custom-field-inputs"
import {
  fieldsFor,
  saveCustomValues,
} from "../../application/services/customization-service"
import type { CustomFieldValues } from "../../domain"
import { useMemo, useState } from "react"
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
  type Project,
  type UUID,
} from "../../domain"
import {
  projectFormSchema,
  projectValuesToInput,
  type ProjectFormValues,
} from "./project-form-schema"
import "./project-form-page.css"

const projectManagementService = new ProjectManagementService()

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
    progressPercent: String(project.progressPercent ?? ""),
    size: project.size ?? "",
    documentsUrl: project.documentsUrl ?? "",
  }
}

function InlineGroupPanel({
  parent,
  label,
  onClose,
  onSaved,
}: {
  parent: UUID | null
  label: string
  onClose: () => void
  onSaved: (id: UUID) => void
}) {
  const draft = useInspectorDraft(onClose)
  useEscapeKey(draft.close)
  const [error, setError] = useState("")
  return createPortal(
    <aside
      className="project-inline-panel record-inspector"
      role="dialog"
      aria-modal="false"
      aria-labelledby="new-group-title"
    >
      <header>
        <div>
          <span>{parent ? "Onder " + label : "Hoogste niveau"}</span>
          <h2 id="new-group-title">Nieuwe groep</h2>
        </div>
        <InspectorDismiss onClick={draft.close} />
      </header>
      <form
        {...draft.form}
        onSubmit={(event) => {
          event.preventDefault()
          const data = new FormData(event.currentTarget)
          const store = useAppStore.getState()
          if (!store.session) return
          try {
            const result = addProjectGroup(
              store.session.state,
              parent,
              String(data.get("name")),
              String(data.get("code")),
              String(data.get("description") ?? ""),
            )
            flushSync(() => store.replaceDomainState(result.state))
            draft.saved()
            onSaved(result.record.id)
          } catch (e) {
            setError(
              e instanceof Error ? e.message : "Groep toevoegen mislukt.",
            )
          }
        }}
      >
        <label>
          Groepsnaam
          <input autoFocus required autoComplete="off" name="name" />
        </label>
        <label>
          Groepscode
          <input name="code" placeholder="Automatisch" autoComplete="off" />
        </label>
        {parent && (
          <label>
            Omschrijving
            <textarea name="description" rows={3} />
          </label>
        )}
        {error && <small role="alert">{error}</small>}
        <div className="project-inline-panel__actions">
          <Button type="submit">Groep opslaan</Button>
          <Button variant="tertiary" onClick={draft.close}>
            Annuleren
          </Button>
        </div>
      </form>
    </aside>,
    document.querySelector(".app-shell") ?? document.body,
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
  const [convert, setConvert] = useState<"combine" | "topic">()
  const inDossier = origin.pathname.startsWith("/projects/")

  const [lastEdit, remember] = useState<{
    before: NormalizedDomainState
    after: NormalizedDomainState
  }>()
  const [deleteError, setDeleteError] = useState("")
  const [saved, setSaved] = useState(false)
  const isEditing = Boolean(projectId)
  const [short, setShort] = useState(!isEditing)
  const session = useAppStore((state) => state.session)
  const replaceDomainState = useAppStore((state) => state.replaceDomainState)
  const setImportPanelOpen = useAppStore((state) => state.setImportPanelOpen)
  const [inlinePanel, setInlinePanel] = useState<"group" | "actor">()
  const project = projectId
    ? session?.state.indices.projectById.get(projectId as UUID)
    : undefined

  const merged = useMemo(
    () =>
      session && project && isProjectClosed(project.status)
        ? mergedInto(session.state, project.id)?.destination
        : undefined,
    [session, project],
  )
  const groupId = searchParameters.get("groep") as UUID
  const groupCluster = session?.state.indices.clusterById.get(groupId)
  const groupChapter = session?.state.indices.chapterById.get(groupId)
  const proposedCode = useMemo(
    () => (!project && session ? nextProjectCode(session.state.records) : ""),
    [project, session],
  )
  const groupOptions = useMemo(
    () =>
      session
        ? projectGroups(
            session.state.records,
            project?.clusterId ?? project?.chapterId,
          )
        : [],
    [session, project],
  )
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
          code: proposedCode,
          chapterId: groupCluster?.audit.active
            ? groupCluster.chapterId
            : groupChapter?.audit.active
              ? groupChapter.id
              : "",
          clusterId: groupCluster?.audit.active ? groupCluster.id : "",
        },
  })
  const { blocker, allowNextNavigation } = useUnsavedFormGuard(
    isDirty || customDirty,
  )
  useEscapeKey(() => onClose?.(), isPanel && !convert && !inlinePanel)

  const chapterId = useWatch({ control, name: "chapterId" })
  const clusterId = useWatch({ control, name: "clusterId" })
  const selectedGroup =
    clusterId ||
    (session?.state.indices.chapterById.get(chapterId as UUID)?.code === "H-000"
      ? ""
      : chapterId)
  function pickGroup(value: string) {
    const id = value as UUID
    const cluster = useAppStore
      .getState()
      .session?.state.indices.clusterById.get(id)
    setValue("chapterId", cluster?.chapterId ?? id, { shouldDirty: true })
    setValue("clusterId", cluster?.id ?? "", { shouldDirty: true })
  }
  const actors = useMemo(
    () =>
      session?.state.records.actors
        .filter(
          (actor) =>
            (actor.active && actor.audit.active) ||
            actor.id === project?.coordinatorActorId,
        )
        .sort((left, right) =>
          left.displayName.localeCompare(right.displayName),
        ) ?? [],
    [session, project?.coordinatorActorId],
  )
  const visibleFields = useMemo(
    () =>
      session
        ? projectFields(session.state.records).filter(
            (f) => f.showInDetail && !f.custom?.archived,
          )
        : [],
    [session],
  )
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
    const source = useAppStore.getState().session?.state
    if (!source) return
    let latestState = source
    if (!values.chapterId) {
      try {
        const target = ensureInboxChapter(source)
        latestState = target.state
        values = { ...values, chapterId: target.chapter.id, clusterId: "" }
      } catch (e) {
        setError("root", {
          message: e instanceof Error ? e.message : "Groep instellen mislukt.",
        })
        return
      }
    }
    const parsed = projectFormSchema.safeParse(values)
    if (!parsed.success) {
      applyZodErrors(parsed.error.issues, setError)
      const hidden = parsed.error.issues.find(
        (i) =>
          !(
            ["code", "title", "status", "chapterId", "clusterId"].includes(
              String(i.path[0]),
            ) || visibleFields.some((f) => f.native === i.path[0])
          ),
      )
      if (hidden)
        setError("root", {
          message:
            hidden.message +
            " Controleer ook de verborgen velden onder Instellingen.",
        })
      return
    }
    let missing = false
    for (const field of visibleFields) {
      if (field.custom) continue
      const message = projectFieldError(
        field,
        parsed.data[field.native],
        project?.[field.native],
      )
      if (message) {
        setError(field.native, { message })
        missing = true
      }
    }
    if (missing) return
    try {
      const input = projectValuesToInput(parsed.data)
      if (
        !project &&
        !visibleFields.some((f) => f.native === "progressPercent")
      )
        delete input.progressPercent
      if (!projectCodeAvailable(source.records, input.code, project)) {
        setError("code", { message: "Kies een vrije projectcode." })
        return
      }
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
      if (isPanel) remember({ before: source, after: nextState })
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
          replace: true,
          state: {
            ...origin.state,
            saved: true,
            focusContribution: !isEditing,
          },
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
  const back = portfolioReturn(
    origin.state,
    session.state.records.config[0]!.dataSetId,
  )
  const cancelTarget = project
    ? safeReturnTo(searchParameters.get("returnTo"), `/projects/${project.id}`)
    : (back?.route ?? "/portfolio")
  const groupField = (
    <label className="project-form__full">
      <span>Groep</span>
      <select
        aria-label="Groep"
        name="group"
        value={selectedGroup}
        onChange={(event) => pickGroup(event.target.value)}
      >
        <option value="">Zonder groep</option>
        {groupOptions.map((g) => (
          <option key={g.id} value={g.id}>
            {g.label}
          </option>
        ))}
      </select>
      {(errors.chapterId || errors.clusterId) && (
        <small role="alert">
          {errors.chapterId?.message ?? errors.clusterId?.message}
        </small>
      )}
    </label>
  )

  const groupedFields = fieldsFor(session.state.records, "projects").filter(
    (f) => !f.archived && (f.showInDetail || f.required),
  )
  const grouped =
    session.state.records.config[0]?.customization?.fieldGroups?.some(
      (g) => g.entity === "projects",
    )
  const details = grouped
    ? visibleFields.filter((f) => !f.custom)
    : visibleFields
  function section(
    id: string,
    number: string,
    title: string,
    panelTitle: string,
    count: number,
    content: React.ReactNode,
  ) {
    return isPanel ? (
      <FieldGroup
        headingId={id}
        scope="project"
        title={panelTitle}
        count={count}
        invalid={id === "project-details" && !!errors.root}
      >
        {content}
      </FieldGroup>
    ) : (
      <section aria-labelledby={id}>
        <div className="project-form__section-heading">
          <span>{number}</span>
          <h2 id={id}>{title}</h2>
        </div>
        {content}
      </section>
    )
  }
  if (short && !project)
    return (
      <div className="project-start">
        <form
          className="project-form"
          onSubmit={handleSubmit((values) => {
            const store = useAppStore.getState()
            if (!store.session) return
            try {
              const created = projectInGroup(
                store.session.state,
                (selectedGroup || null) as UUID | null,
                values.title,
              )
              replaceDomainState(created.state)
              allowNextNavigation()
              navigate("/projects/" + created.record.id, {
                replace: true,
                state: { ...origin.state, focusContribution: true },
              })
            } catch (e) {
              setError("root", {
                message:
                  e instanceof Error ? e.message : "Project aanmaken mislukt.",
              })
            }
          })}
        >
          <header>
            <h1>Nieuw project</h1>
            <span>{proposedCode}</span>
          </header>
          <label>
            Projectnaam
            <input
              autoFocus
              autoComplete="off"
              placeholder="Bijvoorbeeld A51 – Deuren"
              {...register("title")}
            />
          </label>
          {groupOptions.length > 0 && groupField}
          {errors.root?.message && (
            <small role="alert">{errors.root.message}</small>
          )}
          <Button type="submit" disabled={isSubmitting}>
            Project aanmaken
          </Button>
          <div className="project-start__actions">
            <Button variant="tertiary" onClick={() => setShort(false)}>
              Meer gegevens
            </Button>
            <Link to={cancelTarget} state={origin.state}>
              Annuleren
            </Link>
          </div>
        </form>
        <UnsavedFormDialog blocker={blocker} />
      </div>
    )

  return (
    <div
      className={`project-form-page${isPanel ? " project-form-page--inspector" : ""}`}
    >
      {isPanel ? (
        <header className="project-inspector__header">
          <div>
            <span>Project · {project?.code}</span>
            <h2 className="sr-only" id="project-inspector-title">
              Projecteigenschappen
            </h2>
            <p>{project?.title}</p>
            {canRestore && (
              <Button type="button" variant="tertiary" onClick={restoreEdit}>
                Wijziging ongedaan maken
              </Button>
            )}
            {!inDossier && (
              <Link
                state={{ ...(origin.state ?? {}), inspectProject: projectId }}
                to={`/projects/${projectId}`}
              >
                Open volledig dossier
              </Link>
            )}
          </div>
          <InspectorDismiss onClick={onClose} aria-label="Paneel sluiten" />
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
            <Link
              className="project-form-page__cancel"
              to={cancelTarget}
              state={origin.state}
            >
              Annuleren
            </Link>
          </header>
        </>
      )}

      <div className="project-form-page__workspace">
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
              (next instanceof HTMLElement && next.closest("button,a,summary"))
            )
              return
            if (e.target.matches("input[name],textarea[name],select[name]"))
              void submit()
          }}
          onSubmit={(event) => void submit(event)}
          noValidate
        >
          {section(
            "project-identity",
            "01",
            "Identiteit",
            "Kernvelden",
            4,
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
              <label>
                <span>Status</span>
                <select {...register("status")}>
                  {projectStatuses.map((status) => (
                    <option key={status}>{status}</option>
                  ))}
                </select>
              </label>
              {groupField}
              {!isPanel && (
                <Button
                  variant="tertiary"
                  onClick={() => setInlinePanel("group")}
                >
                  {selectedGroup ? "+ Nieuwe subgroep" : "+ Nieuwe groep"}
                </Button>
              )}
            </div>,
          )}
          {details.length > 0 &&
            section(
              "project-details",
              "02",
              "Projectvelden",
              "Aanvullende velden",
              details.length,
              <div className="project-form__grid">
                {details.map((field) => {
                  if (field.custom)
                    return (
                      <CustomFieldInputs
                        key={field.key}
                        inline
                        fields={[field.custom]}
                        values={customValues}
                        onChange={(values) => {
                          setCustomValues(values)
                          setCustomDirty(true)
                        }}
                      />
                    )
                  const key = field.native
                  if (key === "coordinatorActorId")
                    return (
                      <div key={key} className="project-form__full">
                        <SearchableSelect
                          label={
                            field.required
                              ? "Projectcoördinator *"
                              : "Projectcoördinator (optioneel)"
                          }
                          aria-required={field.required}
                          emptyLabel="Geen coördinator"
                          options={actors.map((actor) => ({
                            value: actor.id,
                            label: `${actor.displayName}${actor.active && actor.audit.active ? "" : " (inactief)"}${actor.organization ? ` · ${actor.organization}` : ""}`,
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
                    )
                  const attrs = {
                    ...register(key),
                    "aria-invalid": !!errors[key],
                    "aria-required": field.required,
                  }
                  const caption =
                    (
                      {
                        description: "Omschrijving",
                        size: "Projectomvang",
                        progressPercent: "Voortgang (%)",
                        documentsUrl: "Documenten-URL",
                      } as Partial<Record<string, string>>
                    )[key] ?? field.name
                  const before = project?.[key]
                  const listId = "project-" + key + "-options"
                  return (
                    <label
                      key={key}
                      className={
                        key === "description" || key === "documentsUrl"
                          ? "project-form__full"
                          : undefined
                      }
                    >
                      <span>
                        {caption}
                        {field.required && <span aria-hidden="true"> *</span>}
                      </span>
                      {key === "description" ? (
                        <textarea rows={3} {...attrs} />
                      ) : key === "size" ? (
                        <select {...attrs}>
                          <option value="">Nog niet ingeschaald</option>
                          {projectSizes.map((size) => (
                            <option value={size} key={size}>
                              {size} · indicatief{" "}
                              {projectSizeFte[size].toLocaleString("nl-BE")} VTE
                            </option>
                          ))}
                        </select>
                      ) : hasChoices(key) ? (
                        field.strict ? (
                          <select {...attrs}>
                            <option value="">
                              Kies {field.name.toLocaleLowerCase("nl")}…
                            </option>
                            {typeof before === "string" &&
                              before &&
                              !field.options.includes(before) && (
                                <option value={before}>
                                  {before} (bestaande waarde)
                                </option>
                              )}
                            {field.options.map((label) => (
                              <option key={label} value={label}>
                                {label}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <>
                            <input
                              list={field.options.length ? listId : undefined}
                              {...attrs}
                            />
                            {field.options.length > 0 && (
                              <datalist id={listId}>
                                {field.options.map((label) => (
                                  <option value={label} key={label} />
                                ))}
                              </datalist>
                            )}
                          </>
                        )
                      ) : key === "progressPercent" ? (
                        <input
                          type="number"
                          min="0"
                          max="100"
                          step="1"
                          {...attrs}
                        />
                      ) : key === "documentsUrl" ? (
                        <input type="url" placeholder="https://…" {...attrs} />
                      ) : (
                        <input type="date" {...attrs} />
                      )}
                      {errors[key] && (
                        <small role="alert">{errors[key].message}</small>
                      )}
                    </label>
                  )
                })}
              </div>,
            )}
          {grouped && (
            <CustomFieldInputs
              fields={groupedFields}
              values={customValues}
              onChange={(v) => {
                setCustomValues(v)
                setCustomDirty(true)
              }}
            />
          )}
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

        {isPanel && !inDossier && project && !project.systemInbox && (
          <details className="project-maintenance">
            <summary>Project beheren</summary>
            {merged && (
              <p role="status">
                Samengevoegd met{" "}
                <strong>
                  {merged.code} · {merged.title}
                </strong>
                . Je kunt deze oude fiche verwijderen. De groepshistoriek en een
                kopie van de fiche blijven bij het behouden project.
              </p>
            )}
            <p>
              {session.state.indices.topicsByProject.get(project.id)?.length ??
                0}{" "}
              topics ·{" "}
              {session.state.indices.actionsByProject.get(project.id)?.length ??
                0}{" "}
              acties ·{" "}
              {
                session.state.records.planning.filter(
                  (x) => x.projectId === project.id,
                ).length
              }{" "}
              planningsregels
            </p>
            <fieldset disabled={isDirty || customDirty || isSubmitting}>
              {!isProjectClosed(project.status) && (
                <>
                  <Button
                    variant="secondary"
                    onClick={() => setConvert("topic")}
                  >
                    Project naar topic
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => setConvert("combine")}
                  >
                    Projecten samenvoegen
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => {
                      if (
                        !window.confirm(
                          project.code +
                            " afsluiten? De inhoud en open acties blijven bewaard. Je kunt de status later opnieuw wijzigen.",
                        )
                      )
                        return
                      setValue("status", "Afgesloten", { shouldDirty: true })
                      void submit()
                    }}
                  >
                    Project afsluiten
                  </Button>
                </>
              )}
              <Button
                variant="tertiary"
                onClick={() => {
                  try {
                    const next = deleteEmptyProject(session.state, project.id)
                    if (
                      window.confirm(
                        project.code +
                          " · " +
                          project.title +
                          (merged
                            ? " uit de projecten verwijderen? De fiche en groepshistoriek blijven bewaard bij " +
                              merged.code +
                              " · " +
                              merged.title +
                              "."
                            : " en alle ingevulde velden definitief verwijderen?"),
                      )
                    ) {
                      replaceDomainState(next)
                      onClose?.()
                    }
                  } catch (e) {
                    setDeleteError(
                      e instanceof Error ? e.message : "Verwijderen mislukt.",
                    )
                  }
                }}
              >
                {merged
                  ? "Samengevoegd project verwijderen"
                  : "Project verwijderen"}
              </Button>
            </fieldset>
            {deleteError && <p role="alert">{deleteError}</p>}
            {(isDirty || customDirty) && <p>Bewaar eerst je wijzigingen.</p>}
            {convert && (
              <ConversionDialog
                projectId={project.id}
                combine={convert === "combine"}
                onMerged={(updated) => {
                  reset(projectValues(updated))
                  remember(undefined)
                  setDeleteError("")
                }}
                close={() => setConvert(undefined)}
              />
            )}
          </details>
        )}
        {inlinePanel === "group" && (
          <InlineGroupPanel
            parent={(selectedGroup || null) as UUID | null}
            label={
              groupOptions.find((g) => g.id === selectedGroup)?.label ?? ""
            }
            onClose={() => setInlinePanel(undefined)}
            onSaved={(id) => {
              pickGroup(id)
              setInlinePanel(undefined)
            }}
          />
        )}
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
