import {
  normalizeDomainState,
  type NormalizedDomainState as State,
} from "./domain-state"
import { cloneDomainCollections } from "./semantic-comparison"
import { ProjectManagementService } from "./project-management-service"
import { SettingsManagementService } from "./settings-management-service"

export function ensureInboxChapter(state: State) {
  let chapter = state.records.chapters.find(
    (c) => c.code === "H-000" && c.audit.active,
  )
  if (!chapter) {
    const result = new SettingsManagementService().createChapter(state, {
      code: "H-000",
      title: "Algemeen",
      active: true,
    })
    state = result.state
    chapter = result.record
  }
  return { state, chapter }
}
export function inbox(state: State) {
  const existing = state.records.projects.find((p) => p.systemInbox)
  if (existing) return { state, project: existing }
  if (state.records.projects.some((p) => p.code.toUpperCase() === "P-000"))
    throw Error(
      "P-000 is al in gebruik. Kies een vrij projectnummer voor het bestaande project.",
    )
  const target = ensureInboxChapter(state)
  const chapter = target.chapter
  state = target.state
  const created = new ProjectManagementService().createProject(state, {
    chapterId: chapter.id,
    code: "P-000",
    title: "Algemeen",
    description: "Onderwerpen zonder vast project",
    status: "Voorbereiding",
    phase: "Algemeen",
  })
  const records = cloneDomainCollections(created.state.records)
  const project = records.projects.find((p) => p.id === created.record.id)!
  project.systemInbox = true
  return { state: normalizeDomainState(records), project }
}
