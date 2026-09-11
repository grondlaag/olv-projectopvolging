import type { UUID } from "../../domain"
import { ProjectEditor } from "./project-form-page"
import "./project-inspector.css"

export function ProjectInspector({
  projectId,
  onClose,
}: {
  projectId: UUID
  onClose: () => void
}) {
  return (
    <aside
      className="project-inspector record-inspector"
      role="dialog"
      aria-modal="false"
      aria-labelledby="project-inspector-title"
    >
      <ProjectEditor key={projectId} projectId={projectId} onClose={onClose} />
    </aside>
  )
}
