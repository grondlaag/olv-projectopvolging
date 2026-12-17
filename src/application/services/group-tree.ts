import type { UUID, Cluster } from "../../domain"
import type {
  DomainCollections,
  NormalizedDomainState as State,
} from "./domain-state"
import { normalizeDomainState } from "./domain-state"
import { cloneDomainCollections } from "./semantic-comparison"
import { SettingsManagementService } from "./settings-management-service"
import { ProjectManagementService } from "./project-management-service"
import { projectCodeAvailable, projectInGroup } from "./project-start"
import { ensureInboxChapter } from "./project-inbox"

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
// A legacy subgroup has both a visible parent and a storage chapter. Keep
// its identity (including open membership history) when the branch moves.
function alignMembership(state: State, affected: UUID, retiring = false) {
  const groups = groupsOf(state.records)
  const changes = new Map<UUID, UUID | null>()
  for (const cluster of state.records.clusters) {
    let parent = groupParent(cluster)
    let anchor: UUID | null = null
    let moved = cluster.id === affected
    while (parent) {
      if (parent === affected) moved = true
      const next = groups.get(parent)!
      if (!isCluster(next)) {
        anchor = next.id
        break
      }
      parent = groupParent(next)
    }
    if (
      (retiring ? cluster.chapterId === affected : moved) &&
      cluster.chapterId !== anchor
    )
      changes.set(cluster.id, anchor)
  }
  if (!changes.size) return state
  const inbox = [...changes.values()].includes(null)
    ? ensureInboxChapter(state)
    : undefined
  const r = cloneDomainCollections((inbox?.state ?? state).records)
  for (const item of r.clusters) {
    if (changes.has(item.id))
      item.chapterId = changes.get(item.id) ?? inbox!.chapter.id
  }
  for (const project of r.projects) {
    if (project.clusterId && changes.has(project.clusterId))
      project.chapterId = changes.get(project.clusterId) ?? inbox!.chapter.id
  }
  return finish(r)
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
  return orderBefore(alignMembership(finish(records), id), id, parent, before)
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
    if (child.audit.active && groupParent(child) === id)
      next = moveNode(next, child.id, target)
  for (const p of state.records.projects)
    if (p.audit.active && (p.clusterId ?? p.chapterId) === id)
      next = moveNode(next, p.id, target)
  const input = { code: group.code, title: group.title, active: false }
  if (isCluster(group)) {
    if (next.records.topics.some((t) => t.audit.active && t.clusterId === id))
      throw Error(
        "Verplaats eerst de topics die rechtstreeks bij deze groep horen.",
      )
    next = service.updateCluster(next, id, {
      ...input,
      chapterId: group.chapterId,
      description: group.description,
    }).state
  } else
    next = service.updateChapter(
      alignMembership(next, id, true),
      id,
      input,
    ).state
  validateGroups(next.records)
  return next
}

// Keep the existing subgroup description and membership history. The visible
// parent may be nested below the chapter required by the JSON contract.
export function addProjectGroup(
  state: State,
  parent: UUID | null,
  title: string,
  code: string,
  description: string,
) {
  const groups = groupsOf(state.records)
  const codes = new Set(
    [...groups.values()].map((g) => g.code.trim().toUpperCase()),
  )
  let i = 1
  while (codes.has("G-" + i)) i++
  const number = code.trim() || "G-" + i
  if (number.toUpperCase() === "H-000" || codes.has(number.toUpperCase()))
    throw Error("Kies een vrije groepscode.")
  if (!title.trim()) throw Error("Vul een groepsnaam in.")
  if (!parent)
    return service.createChapter(state, {
      title: title.trim(),
      code: number,
      active: true,
    })
  const group = groups.get(parent)
  if (!group?.audit.active || group.code === "H-000")
    throw Error("Kies een actieve groep.")
  const result = new ProjectManagementService().createCluster(state, {
    title,
    code: number,
    description,
    chapterId: isCluster(group) ? group.chapterId : group.id,
  })
  result.record.parentGroupId = parent
  validateGroups(result.state.records)
  return result
}
export function renameNode(
  state: State,
  id: UUID,
  title: string,
  code: string,
) {
  if (!title.trim() || !code.trim())
    throw Error("Naam en nummer zijn verplicht.")
  const project = state.indices.projectById.get(id)
  if (!project) return editGroup(state, title, null, id, code)
  if (!projectCodeAvailable(state.records, code, project))
    throw Error("Kies een vrije projectcode.")
  return new ProjectManagementService().updateProject(state, id, {
    ...project,
    title,
    code,
  }).state
}
export function orderBefore(
  state: State,
  id: UUID,
  parent: UUID | null,
  before?: UUID,
) {
  const records = cloneDomainCollections(state.records)
  const general = records.chapters.find((g) => g.code === "H-000")?.id
  const nodes = [
    ...[...groupsOf(records).values()]
      .filter((g) => g.id !== general && groupParent(g) === parent)
      .map((g) => ({
        id: g.id,
        n: g.order,
        set: (i: number) => {
          g.order = i
        },
      })),
    ...records.projects
      .filter(
        (p) =>
          (p.clusterId ?? (p.chapterId === general ? null : p.chapterId)) ===
          parent,
      )
      .map((p) => ({
        id: p.id,
        n: p.structureOrder ?? Infinity,
        set: (i: number) => {
          p.structureOrder = i
        },
      })),
  ]
  const moved = nodes.find((x) => x.id === id)
  if (!moved) throw Error("Bestemming niet gevonden.")
  const others = nodes.filter((x) => x !== moved).sort((a, b) => a.n - b.n)
  const at = others.findIndex((x) => x.id === before)
  others.splice(at < 0 ? others.length : at, 0, moved)
  others.forEach((x, i) => x.set(i + 1))
  return finish(records)
}

// All three entry points use the same parent, numbering and sibling order.
export function insertStructureNode(
  state: State,
  parent: UUID | null,
  name: string,
  project: boolean,
  options: { before?: UUID | undefined; code?: string | undefined } = {},
) {
  const result = project ? projectInGroup(state, parent, name) : undefined
  let next = result?.state ?? editGroup(state, name, parent)
  const id = result?.record.id ?? next.records.chapters.at(-1)!.id
  if (options.code) next = renameNode(next, id, name, options.code)
  return { state: orderBefore(next, id, parent, options.before), id }
}
