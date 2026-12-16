import { useState } from "react"
import { useAppStore } from "../../app/state/app-store"
import { changeAction, type ActionEdit } from "../../application/services"
import {
  actionStatuses,
  priorities,
  type Action,
  type UUID,
} from "../../domain"
import { InlineDate } from "../projects/inline-date"

export const actionFieldLabels = {
  ownerActorId: "Eigenaar",
  deadline: "Deadline",
  followUpDate: "Opvolgdatum",
  complete: "Afronden",
  status: "Status",
  priority: "Prioriteit",
}
type Field = keyof typeof actionFieldLabels
export function ActionField({
  action,
  field,
  onSaved,
}: {
  action: Action
  field: Field
  onSaved?: (text: string) => void
}) {
  const [error, setError] = useState("")
  const label = actionFieldLabels[field] + " van " + action.title
  const owner = useAppStore((s) =>
    field === "ownerActorId"
      ? s.session?.state.indices.actorById.get(action.ownerActorId)
      : undefined,
  )
  const actors = useAppStore((s) =>
    field === "ownerActorId" ? s.session?.state.records.actors : undefined,
  )
  function save(changes: ActionEdit) {
    try {
      const store = useAppStore.getState()
      if (!store.session) return
      const next = changeAction(store.session.state, action.id, changes)
      setError("")
      if (next === store.session.state) return
      store.replaceDomainState(next)
      onSaved?.(
        changes.status === "Afgerond"
          ? "Actie afgerond · back-up nodig"
          : actionFieldLabels[field] + " bijgewerkt · back-up nodig",
      )
    } catch (e) {
      setError(e instanceof Error ? e.message : "Controleer de actie.")
    }
  }
  const options = field === "status" ? actionStatuses : priorities
  return (
    <>
      {field === "complete" ? (
        <input
          type="checkbox"
          className="action-complete"
          aria-label={label}
          title="Actie afronden"
          checked={action.status === "Afgerond"}
          onChange={() => save({ status: "Afgerond" })}
        />
      ) : field === "deadline" || field === "followUpDate" ? (
        <InlineDate
          value={action[field] ?? ""}
          label={label}
          commit={(value) => save({ [field]: value })}
        />
      ) : field === "ownerActorId" ? (
        <select
          aria-label={label}
          value={action.ownerActorId}
          onChange={(e) => save({ ownerActorId: e.target.value as UUID })}
        >
          {(!actors || !owner?.active || !owner.audit.active) && (
            <option value={action.ownerActorId}>
              {owner?.displayName ?? "Onbekende actor"}
            </option>
          )}
          {actors
            ?.filter((a) => a.active && a.audit.active)
            .map((a) => (
              <option key={a.id} value={a.id}>
                {a.displayName}
              </option>
            ))}
        </select>
      ) : (
        <select
          aria-label={label}
          value={action[field]}
          onChange={(e) =>
            save(
              field === "status"
                ? { status: e.target.value as Action["status"] }
                : { priority: e.target.value as Action["priority"] },
            )
          }
        >
          {options.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      )}
      {error && <small role="alert">{error}</small>}
    </>
  )
}
