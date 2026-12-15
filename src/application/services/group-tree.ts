import type { UUID, Cluster } from "../../domain"
import type {
  DomainCollections,
  NormalizedDomainState as State,
} from "./domain-state"
import { normalizeDomainState } from "./domain-state"
import { cloneDomainCollections } from "./semantic-comparison"
import { SettingsManagementService } from "./settings-management-service"
import { ProjectManagementService } from "./project-management-service"
import { ensureInboxChapter } from "./meeting-workflow"

import { groupsOf, groupParent, validateGroups } from "./group-validation"
export { groupsOf, groupParent } from "./group-validation"
function isCluster(g: import("./group-validation").Group): g is Cluster {
  return "chapterId" in g
}
const service = new SettingsManagementService()
function finish(records: DomainCollections) {
  validateGroups(records)
  return normalizeDomainState(records)
}
export function editGroup(
  state: State,
  title: string,
  parent: UUID | null,
  id?: UUID,
  code?: string,
) {
  const groups = groupsOf(state.records)
  const current = id ? groups.get(id) : undefined
  if (id && !current) throw Error("Groep niet gevonden.")
  const name = title.trim()
  if (!name) throw Error("Vul een groepsnaam in.")
  if (current) {
    const input = {
      title: name,
      code: code?.trim() || current.code,
      active: true,
    }
    const next = isCluster(current)
      ? service.updateCluster(state, current.id, {
          ...input,
          chapterId: current.chapterId,
          description: current.description,
        })
      : service.updateChapter(state, current.id, input)
    return next.state
  }
  const codes = new Set([...groups.values()].map((g) => g.code.toUpperCase()))
  let number = 1
  while (codes.has("G-" + number)) number++
  const result = service.createChapter(state, {
    title: name,
    code: "G-" + number,
    active: true,
  })
  result.record.parentGroupId = parent
  validateGroups(result.state.records)
  return result.state
}
export function moveNode(
  state: State,
  id: UUID,
  parent: UUID | null,
  before?: UUID,
) {
  const project = state.indices.projectById.get(id)
  if (project) {
    const next = parent ? state : ensureInboxChapter(state).state
    const group: import("./group-validation").Group | undefined = parent
      ? groupsOf(next.records).get(parent)
      : next.records.chapters.find((g) => g.code === "H-000" && g.audit.active)
    if (!group?.audit.active) throw Error("Kies een actieve groep.")
    const input = {
      ...project,
      chapterId: isCluster(group) ? group.chapterId : group.id,
    }
    if (isCluster(group)) input.clusterId = group.id
    else delete input.clusterId
    return new ProjectManagementService().updateProject(next, id, input).state
  }
  const records = cloneDomainCollections(state.records)
  const groups = groupsOf(records)
  const group = groups.get(id)
  if (!group || group.code === "H-000") throw Error("Deze groep is beschermd.")
  group.parentGroupId = parent
  const siblings = [...groups.values()]
    .filter((g) => g.id !== id && groupParent(g) === parent)
    .sort((a, b) => a.order - b.order)
  const at = siblings.findIndex((g) => g.id === before)
  siblings.splice(at < 0 ? siblings.length : at, 0, group)
  siblings.forEach((g, i) => {
    g.order = i + 1
  })
  return finish(records)
}
export function retireGroup(state: State, id: UUID, target: UUID | null) {
  const groups = groupsOf(state.records)
  const group = groups.get(id)
  if (!group || id === target || group.code === "H-000")
    throw Error("Kies een andere bestemming.")
  if (target) {
    let ancestor = groups.get(target)
    while (ancestor) {
      if (ancestor.id === id)
        throw Error("Kies een bestemming buiten deze tak.")
      const parent = groupParent(ancestor)
      ancestor = parent ? groups.get(parent) : undefined
    }
  }
  let next = state
  for (const child of groups.values())
    if (groupParent(child) === id) next = moveNode(next, child.id, target)
  for (const p of state.records.projects)
    if (p.audit.active && (p.clusterId ?? p.chapterId) === id)
      next = moveNode(next, p.id, target)
  const input = { code: group.code, title: group.title, active: false }
  if (isCluster(group)) {
    if (next.records.topics.some((t) => t.audit.active && t.clusterId === id))
      throw Error("Verplaats eerst de eigen clustertopics.")
    next = service.updateCluster(next, id, {
      ...input,
      chapterId: group.chapterId,
      description: group.description,
    }).state
  } else next = service.updateChapter(next, id, input).state
  validateGroups(next.records)
  return next
}
