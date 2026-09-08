import type { LocalDate, UUID } from "../../domain"
import type { NormalizedDomainState } from "../services/domain-state"

export interface PlanningJournalItem {
  id: string
  sourceId: UUID
  title: string
  detail: string
  date: string
  route: string
}

export function buildPlanningJournal(
  state: NormalizedDomainState,
  projectId: UUID,
): PlanningJournalItem[] {
  const sources = new Map<
    UUID,
    {
      title: string
      date: LocalDate
      status: string
      milestone: boolean
      createdAt: string
    }
  >()
  for (const item of state.indices.planningByProject.get(projectId) ?? []) {
    if (item.audit.active)
      sources.set(item.id, {
        title: item.title,
        date: item.plannedEndDate,
        status: item.status,
        milestone: item.isMilestone,
        createdAt: item.audit.createdAt,
      })
  }
  for (const item of state.indices.milestonesByProject.get(projectId) ?? []) {
    if (item.audit.active)
      sources.set(item.id, {
        title: item.name,
        date: item.date,
        status: item.status,
        milestone: true,
        createdAt: item.audit.createdAt,
      })
  }
  for (const item of state.indices.phasesByProject.get(projectId) ?? []) {
    if (item.audit.active)
      sources.set(item.id, {
        title: item.name,
        date: item.endDate,
        status: item.status,
        milestone: false,
        createdAt: item.audit.createdAt,
      })
  }
  const route = (id: UUID) => `/planning?project=${projectId}&inspect=${id}`
  const result: PlanningJournalItem[] = []
  for (const [id, source] of sources) {
    if (source.milestone)
      result.push({
        id: `milestone:${id}`,
        sourceId: id,
        title: source.title,
        detail: `Mijlpaal · ${source.status} · ${source.date}`,
        date: source.createdAt,
        route: route(id),
      })
  }
  for (const event of state.records.log) {
    if (
      !event.audit.active ||
      !event.objectId ||
      !["PlanningEntry", "ProjectPhase", "Milestone"].includes(
        event.objectType ?? "",
      ) ||
      !event.message.startsWith("Planning · ")
    )
      continue
    const source = sources.get(event.objectId)
    if (source)
      result.push({
        id: event.id,
        sourceId: event.objectId,
        title: source.title,
        detail: event.message.slice("Planning · ".length),
        date: event.occurredAt,
        route: route(event.objectId),
      })
  }
  return result.sort(
    (a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id),
  )
}
