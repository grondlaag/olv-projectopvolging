import { type RefObject, useState } from "react"
import { useUnsavedFormGuard } from "../../design-system/patterns/use-unsaved-form-guard"

export function GroupEntry({
  parent,
  input,
  save,
  cancel,
}: {
  parent: string
  input: RefObject<HTMLInputElement | null>
  save: (title: string, project: boolean) => void
  cancel: () => void
}) {
  const [project, setProject] = useState(true)
  const [title, setTitle] = useState("")
  const [error, setError] = useState("")
  useUnsavedFormGuard(!!title.trim())
  const label = project ? "Projectnaam" : "Groepsnaam"
  return (
    <form
      className="group-entry"
      aria-label={"Nieuw onder " + parent}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault()
          e.stopPropagation()
          cancel()
        }
      }}
      onSubmit={(e) => {
        e.preventDefault()
        if (!title.trim()) return
        try {
          save(title.trim(), project)
        } catch (err) {
          setError(err instanceof Error ? err.message : "Controleer de naam.")
          input.current?.focus()
        }
      }}
    >
      <select
        aria-label="Soort"
        value={project ? "project" : "group"}
        onChange={(e) => {
          setProject(e.target.value === "project")
          setError("")
          input.current?.focus()
        }}
      >
        <option value="project">Project</option>
        <option value="group">Subgroep</option>
      </select>
      <input
        autoFocus
        ref={input}
        aria-label={label}
        placeholder={label}
        value={title}
        autoComplete="off"
        onChange={(e) => {
          setTitle(e.target.value)
          setError("")
        }}
      />
      <button
        type="submit"
        disabled={!title.trim()}
        aria-label="Toevoegen"
        title="Toevoegen (Enter)"
      >
        ✓
      </button>
      <button
        type="button"
        onClick={cancel}
        aria-label="Annuleren"
        title="Annuleren (Esc)"
      >
        ×
      </button>
      {error && <span role="alert">{error}</span>}
    </form>
  )
}
