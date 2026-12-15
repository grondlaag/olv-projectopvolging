import type { Project, UUID } from "../../domain"
import type {
  DomainCollections,
  NormalizedDomainState as State,
} from "./domain-state"
import { ensureInboxChapter } from "./meeting-workflow"
import { ProjectManagementService } from "./project-management-service"

export function projectCodeAvailable(
  records: DomainCollections,
  code: string,
  project?: Project,
) {
  const proposed = code.trim().toUpperCase()
  if (project?.code.trim().toUpperCase() === proposed) return true
  return (
    !!proposed &&
    proposed !== "P-000" &&
    !records.projects.some((p) => p.code.trim().toUpperCase() === proposed)
  )
}

export function nextProjectCode(records: DomainCollections) {
  const codes = new Set(
    records.projects.map((p) => p.code.trim().toUpperCase()),
  )
  let i = 1
  while (codes.has("P-" + String(i).padStart(3, "0"))) i++
  return "P-" + String(i).padStart(3, "0")
}

export function projectInGroup(
  state: State,
  parent: UUID | null,
  title: string,
) {
  if (!title.trim()) throw Error("Vul een projectnaam in.")
  const target = parent ? undefined : ensureInboxChapter(state)
  const cluster = parent ? state.indices.clusterById.get(parent) : undefined
  const group = parent
    ? (cluster ?? state.indices.chapterById.get(parent))
    : target?.chapter
  if (!group?.audit.active) throw Error("Kies een actieve groep.")
  return new ProjectManagementService().createProject(target?.state ?? state, {
    ...(cluster
      ? { chapterId: cluster.chapterId, clusterId: cluster.id }
      : { chapterId: group.id }),
    code: nextProjectCode(state.records),
    title: title.trim(),
    description: "",
    status: "Idee",
    phase: "",
  })
}
