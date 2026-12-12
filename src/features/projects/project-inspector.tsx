import type { UUID } from "../../domain"
import { lazy, Suspense } from "react"
import { LoadingState } from "../../design-system/components/feedback-state"
import "./project-inspector.css"

const ProjectEditor = lazy(() =>
  import("./project-form-page").then((m) => ({ default: m.ProjectEditor })),
)
export function ProjectInspector({
  projectId,
  onClose,
}: {
  projectId: UUID
  onClose: () => void
}) {
  return (
    <Suspense fallback={<LoadingState label="Project laden…" />}>
      <aside
        className="project-inspector record-inspector"
        role="dialog"
        aria-modal="false"
        aria-labelledby="project-inspector-title"
      >
        <ProjectEditor
          key={projectId}
          projectId={projectId}
          onClose={onClose}
        />
      </aside>
    </Suspense>
  )
}
