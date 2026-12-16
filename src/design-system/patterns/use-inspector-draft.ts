import { useState } from "react"
import { useUnsavedFormGuard } from "./use-unsaved-form-guard"

// Explicit-save editors can be closed locally or replaced by a route change.
// A successful submit may itself navigate before React renders the clean form.
export function useInspectorDraft(onClose: () => void) {
  const [dirty, setDirty] = useState(false)
  const { allowNextNavigation } = useUnsavedFormGuard(dirty)
  function saved() {
    allowNextNavigation()
    setDirty(false)
  }
  function close() {
    if (
      dirty &&
      !window.confirm("Niet-bewaarde invoer in het paneel verwerpen?")
    )
      return
    saved()
    onClose()
  }
  return {
    close,
    saved,
    form: { "data-dirty": dirty, onChangeCapture: () => setDirty(true) },
  }
}
