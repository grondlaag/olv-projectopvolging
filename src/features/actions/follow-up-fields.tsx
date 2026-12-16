import { useState } from "react"
import type { Action } from "../../domain"
import { ActionField } from "./action-field"
import "./follow-up-fields.css"

export function FollowUpFields({
  action,
  onSaved,
}: {
  action: Action
  onSaved: (text: string) => void
}) {
  const [open, expand] = useState(false)
  return (
    <span className="follow-fields" data-expanded={open}>
      <button
        className="follow-toggle"
        type="button"
        aria-expanded={open}
        aria-label={"Details van " + action.title}
        onClick={() => expand(!open)}
      >
        {open ? "Minder" : "Details"}
      </button>
      <span>
        <small>Eigenaar</small>
        <ActionField field="ownerActorId" action={action} onSaved={onSaved} />
      </span>
      <span>
        <small>Opvolgdatum</small>
        <ActionField field="followUpDate" action={action} onSaved={onSaved} />
      </span>
      <span>
        <small>Status</small>
        <ActionField field="status" action={action} onSaved={onSaved} />
      </span>
    </span>
  )
}
