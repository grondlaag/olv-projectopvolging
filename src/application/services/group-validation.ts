import type { Chapter, Cluster, UUID } from "../../domain"
import type { DomainCollections } from "./domain-state"
export type Group = Chapter | Cluster
export function groupParent(g: Group) {
  return g.parentGroupId === undefined
    ? "chapterId" in g
      ? g.chapterId
      : null
    : g.parentGroupId
}
export function groupsOf(records: DomainCollections): Map<UUID, Group> {
  return new Map(
    [...records.chapters, ...records.clusters].map((g) => [g.id, g]),
  )
}
export function validateGroups(records: DomainCollections) {
  const groups = groupsOf(records)
  for (const group of groups.values()) {
    let current = group
    const seen = new Set<UUID>([group.id])
    for (let id = groupParent(current); id; id = groupParent(current)) {
      if (seen.has(id))
        throw Error("Een groep kan niet in haar eigen tak staan.")
      if (seen.size >= 6)
        throw Error("Een tak kan maximaal zes groepsniveaus bevatten.")
      const parent = groups.get(id)
      if (!parent || (current.audit.active && !parent.audit.active))
        throw Error("De bovenliggende groep ontbreekt of is gearchiveerd.")
      seen.add(id)
      current = parent
    }
  }
}
