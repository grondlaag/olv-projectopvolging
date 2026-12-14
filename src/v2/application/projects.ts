import {
  addChapter,
  addProject,
  lookup,
  type Workspace,
  type Id,
} from "../domain/journal"

export function suggestCode(w: Workspace) {
  const codes = new Set(Array.from(w.projects.values(), (p) => p.code))
  let n = 1
  while (codes.has(String(n).padStart(3, "0"))) n++
  return String(n).padStart(3, "0")
}

export interface ProjectInput {
  title: string
  code?: string
  chapter?: string
  location?: string
}
export function saveProject(
  w: Workspace,
  input: ProjectInput,
  newId: () => Id,
  editId?: Id,
) {
  const existing = editId === undefined ? undefined : lookup(w.projects, editId)
  if (editId === w.inboxId)
    throw Error("Project 000 blijft beschikbaar voor algemene notities.")
  const title = input.title.trim()
  if (!title) throw Error("Vul een projectnaam in.")
  const code =
    input.code?.trim().toUpperCase() || existing?.code || suggestCode(w)
  if (
    Array.from(w.projects.values()).some(
      (p) => p.id !== editId && p.code === code,
    )
  )
    throw Error(
      "Projectcode " + code + " is al in gebruik. Kies een andere code.",
    )
  const chapter = input.chapter?.trim()
  let chapterId = existing?.chapterId ?? lookup(w.projects, w.inboxId).chapterId
  if (chapter) {
    const found = Array.from(w.chapters).find(
      ([, label]) =>
        label.localeCompare(chapter, "nl", { sensitivity: "accent" }) === 0,
    )
    chapterId = found?.[0] ?? newId()
    if (!found) w = addChapter(w, chapterId, chapter)
  }
  const location = (input.location ?? existing?.location ?? "").trim()
  const project = {
    id: existing?.id ?? newId(),
    code,
    title,
    chapterId,
    generalTopicId: existing?.generalTopicId ?? newId(),
    ...(location ? { location } : {}),
  }
  const workspace = existing
    ? { ...w, projects: new Map(w.projects).set(project.id, project) }
    : addProject(w, project)
  return { workspace, project }
}
