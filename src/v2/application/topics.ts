import {
  addTopic,
  lookup,
  type Workspace,
  type Topic,
  type Content,
} from "../domain/journal"

export const statuses = {
  open: ["○", "Open"],
  busy: ["◐", "Bezig"],
  waiting: ["◷", "Wacht op derde"],
  decision: ["◇", "Wacht op beslissing"],
  done: ["✓", "Afgerond"],
}
export const priorities = {
  low: ["↓", "Laag"],
  normal: ["=", "Normaal"],
  high: ["↑", "Hoog"],
  critical: ["!", "Kritiek"],
}
export type Action = Extract<Content, { kind: "action" }>
export function changeStatus(
  action: Action,
  key: keyof typeof statuses,
  at: string,
): Action {
  const next = { ...action, status: key }
  if (key === "done") next.completedAt = action.completedAt ?? at
  else delete next.completedAt
  return next
}
export function indexTopics(w: Workspace) {
  const groups = new Map<string, Topic[]>()
  for (const topic of w.topics.values()) {
    const list = groups.get(topic.projectId) ?? []
    list.push(topic)
    groups.set(topic.projectId, list)
  }
  for (const items of groups.values())
    items.sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned))
  return groups
}
export function newTopic(
  w: Workspace,
  projectId: string,
  id: string,
  name: string,
) {
  const codes = new Set(
    Array.from(w.topics.values())
      .filter((t) => t.projectId === projectId)
      .map((t) => t.code),
  )
  let n = 1
  while (codes.has(String(n).padStart(3, "0"))) n++
  return addTopic(w, {
    id,
    projectId,
    title: name,
    code: String(n).padStart(3, "0"),
  })
}
export function togglePin(w: Workspace, id: string) {
  const topic = lookup(w.topics, id)
  return {
    ...w,
    topics: new Map(w.topics).set(id, { ...topic, pinned: !topic.pinned }),
  }
}
