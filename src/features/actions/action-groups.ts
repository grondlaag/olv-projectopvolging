import {
  groupActionListItemsByOwner,
  type ActionListItem,
} from "../../application/queries"
import { priorities } from "../../domain"
import { formatLocalDate } from "../../utils"
export const views = {
  list: "Lijst",
  eigenaar: "Per eigenaar",
  project: "Per project",
  deadline: "Per datum",
} as const
export type ViewMode = keyof typeof views | "priority"

export function groupRows(items: readonly ActionListItem[], view: ViewMode) {
  if (view === "eigenaar")
    return groupActionListItemsByOwner(items).map((g) => ({
      id: g.ownerActorId as string,
      title: g.owner?.displayName ?? "Onbekende actor",
      actions: g.actions,
    }))
  if (view === "priority") {
    const byPriority = new Map<string, ActionListItem[]>()
    for (const item of items) {
      const key = item.action.priority
      if (!byPriority.has(key)) byPriority.set(key, [])
      byPriority.get(key)!.push(item)
    }
    return [...priorities].reverse().flatMap((id) => {
      const actions = byPriority.get(id)
      return actions ? [{ id, title: id, actions }] : []
    })
  }
  const groups = new Map<
    string,
    { id: string; title: string; actions: ActionListItem[] }
  >()
  for (const item of items) {
    const id =
      view === "project"
        ? (item.project?.id ?? "~")
        : (item.action.deadline ?? "~")
    let group = groups.get(id)
    if (!group) {
      const title =
        view === "project"
          ? item.project
            ? item.projectLabel
            : "Zonder project"
          : item.action.deadline
            ? formatLocalDate(item.action.deadline)
            : "Zonder datum"
      group = { id, title, actions: [] }
      groups.set(id, group)
    }
    group.actions.push(item)
  }
  return [...groups.values()].sort((a, b) =>
    a.id === "~"
      ? 1
      : b.id === "~"
        ? -1
        : view === "project"
          ? a.title.localeCompare(b.title, "nl", { numeric: true })
          : a.id.localeCompare(b.id),
  )
}
