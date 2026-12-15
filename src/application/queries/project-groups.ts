import type { UUID } from "../../domain"
import { groupParent, groupsOf, type Group } from "../services/group-validation"
import type { DomainCollections } from "../services/domain-state"

export function groupPath(groups: ReadonlyMap<UUID, Group>, id: UUID) {
  const path: Group[] = []
  let group = groups.get(id)
  while (group && group.code !== "H-000" && path.length < 6) {
    path.unshift(group)
    const parent = groupParent(group)
    group = parent ? groups.get(parent) : undefined
  }
  return path
}

export function projectGroups(records: DomainCollections, current?: string) {
  const groups = groupsOf(records)
  const rows = [...groups.values()]
    .filter((g) => g.code !== "H-000" && (g.audit.active || g.id === current))
    .map((group) => {
      const path = groupPath(groups, group.id)
      const label = path.map((g) => g.code + " · " + g.title).join(" › ")
      return { id: group.id, label, path }
    })
  return rows.sort((a, b) => {
    for (let i = 0; i < Math.min(a.path.length, b.path.length); i++) {
      const x = a.path[i]!,
        y = b.path[i]!
      if (x.id !== y.id)
        return (
          x.order - y.order ||
          x.title.localeCompare(y.title, "nl") ||
          x.id.localeCompare(y.id)
        )
    }
    return a.path.length - b.path.length
  })
}
