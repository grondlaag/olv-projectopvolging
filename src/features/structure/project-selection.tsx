import { useUnsavedFormGuard } from "../../design-system/patterns/use-unsaved-form-guard"
import { useState } from "react"
import { useAppStore } from "../../app/state/app-store"
import {
  editable,
  editPortfolio,
} from "../../application/services/portfolio-edit"
import { projectFields } from "../../application/services/project-fields"
import type { NormalizedDomainState as State } from "../../application/services"
import { projectStatuses, projectSizes, type UUID } from "../../domain"

export function ProjectSelection({
  ids,
  change,
}: {
  ids: UUID[]
  change: (run: () => State) => boolean
}) {
  const state = useAppStore((s) => s.session!.state)
  const [patch, set] = useState<Record<string, string>>({})
  const [saved, notice] = useState(false)
  const projects = ids.map((id) => state.indices.projectById.get(id)!)
  const fields = projectFields(state.records).filter(
    (f) => f.showInDetail && !f.custom?.archived && editable(f.column),
  )
  const choices = (values: readonly string[]) =>
    values.map((value) => ({ value, label: value }))
  const rows = [
    {
      key: "status",
      title: "Status",
      options: choices(projectStatuses),
      values: projects.map((p) => p.status),
      list: true,
      required: true,
    },
    ...fields.map((f) => ({
      key: f.column,
      title: f.name,
      required: f.required,
      options:
        f.column === "coordinator"
          ? state.records.actors
              .filter((a) => a.active && a.audit.active)
              .map((a) => ({
                value: a.id as string,
                label:
                  a.displayName +
                  (a.organization ? " · " + a.organization : ""),
              }))
          : choices(
              f.column === "size"
                ? projectSizes
                : f.custom?.type === "boolean"
                  ? ["true", "false"]
                  : f.options,
            ),
      list:
        f.column === "size" ||
        f.column === "coordinator" ||
        f.strict ||
        f.custom?.type === "choice" ||
        f.custom?.type === "boolean",
      values: projects.map((p) =>
        String((f.native ? p[f.native] : p.customFields?.[f.key]) ?? ""),
      ),
    })),
  ]
  const changes = Object.entries(patch)
  useUnsavedFormGuard(!!changes.length)
  return (
    <form
      className="shared-projects"
      data-dirty={!!changes.length}
      onSubmit={(e) => {
        e.preventDefault()
        if (!changes.length) return
        if (
          change(() =>
            editPortfolio(
              state,
              ids.flatMap((id) =>
                changes.map(([column, value]) => ({ id, column, value })),
              ),
              "fiche",
            ),
          )
        ) {
          set({})
          notice(true)
        }
      }}
    >
      <strong>Gedeelde projectvelden</strong>
      {rows.map(({ key, title, values, options, list, required }) => {
        const mixed = new Set(values).size > 1
        const original = mixed ? undefined : values[0]
        const value = patch[key] ?? original
        const update = (v: string) => {
          const next = { ...patch }
          if (v === original || v === "__mixed") delete next[key]
          else next[key] = v
          set(next)
          notice(false)
        }
        return (
          <label key={key} className={value === undefined ? "mixed" : ""}>
            {title}
            {list ? (
              <select
                aria-label={title}
                value={value ?? "__mixed"}
                onChange={(e) => update(e.target.value)}
              >
                {mixed && <option value="__mixed">Verschillend</option>}
                {(!required || !original) && <option value="">Leeg</option>}
                {original && !options.some((o) => o.value === original) && (
                  <option value={original}>{original}</option>
                )}
                {options.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label === "true"
                      ? "Ja"
                      : o.label === "false"
                        ? "Nee"
                        : o.label}
                  </option>
                ))}
              </select>
            ) : (
              <input
                aria-label={title}
                value={value ?? ""}
                placeholder={mixed ? "Verschillend" : "Leeg"}
                onChange={(e) => update(e.target.value)}
              />
            )}
          </label>
        )
      })}
      {saved && <span role="status">Wijzigingen toegepast</span>}
      <button type="submit" disabled={!changes.length}>
        Toepassen op {ids.length} projecten
      </button>
    </form>
  )
}
