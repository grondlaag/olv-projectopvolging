import { actorOptions } from "../../application/services/actor-types"
import { useInspectorDraft } from "../../design-system/patterns/use-inspector-draft"
import { InspectorDismiss } from "../../design-system/components/inspector-dismiss"
import { createPortal } from "react-dom"
import { OptionalField } from "../custom-fields/native-fields"
import { useForm, type FieldPath } from "react-hook-form"
import { flushSync } from "react-dom"
import {
  ProjectManagementError,
  ProjectManagementService,
} from "../../application/services"
import { useAppStore } from "../../app/state/app-store"
import { Button } from "../../design-system/components"
import { useEscapeKey } from "../../design-system/patterns"
import { applyZodErrors } from "../../design-system/patterns/apply-form-errors"
import { type Actor } from "../../domain"
import {
  actorFormSchema,
  actorValuesToInput,
  type ActorFormValues,
} from "./project-form-schema"
import "./project-form-page.css"
const projectManagementService = new ProjectManagementService()
export interface InlineActorPanelProps {
  onClose: () => void
  onSaved: (actor: Actor) => void
  contextLabel?: string
  selectionDescription?: string
}

export function InlineActorPanel({
  onClose,
  onSaved,
  contextLabel = "In projectcontext",
  selectionDescription = "De nieuwe actor wordt meteen als projectcoördinator geselecteerd.",
}: InlineActorPanelProps) {
  const draft = useInspectorDraft(onClose)
  useEscapeKey(draft.close)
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
      const result = projectManagementService.createActor(
        state,
        actorValuesToInput(parsed.data),
      )
      flushSync(() => replaceDomainState(result.state))
      draft.saved()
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

  return createPortal(
    <aside
      className="project-inline-panel record-inspector"
      role="dialog"
      aria-modal="false"
      aria-labelledby="new-actor-title"
    >
      <header>
        <div>
          <span>{contextLabel}</span>
          <h2 id="new-actor-title">Nieuwe actor</h2>
        </div>
        <InspectorDismiss
          onClick={draft.close}
          aria-label="Actorpaneel sluiten"
        />
      </header>
      <p>{selectionDescription}</p>
      <form {...draft.form} onSubmit={(event) => void submit(event)} noValidate>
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
            {actorOptions(records).map((type) => (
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
        <label className="project-inline-panel__checkbox">
          <input
            className="actor-toggle"
            role="switch"
            type="checkbox"
            {...register("active")}
          />
          <span>Actor is actief</span>
        </label>
        <div className="project-inline-panel__actions">
          <Button type="submit" disabled={isSubmitting}>
            Actor opslaan
          </Button>
          <Button variant="tertiary" onClick={draft.close}>
            Annuleren
          </Button>
        </div>
      </form>
    </aside>,
    document.querySelector(".app-shell") ?? document.body,
  )
}
