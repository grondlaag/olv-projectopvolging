import type { Milestone, PlanningEntry, ProjectPhase } from "../../domain"
import type { DomainCollections } from "./domain-state"

export function appendPlanningHistory(
  records: DomainCollections,
  before: Milestone | PlanningEntry | ProjectPhase,
  after: Milestone | PlanningEntry | ProjectPhase,
) {
  const changes: string[] = []
  const fields = [
    "date",
    "startDate",
    "endDate",
    "plannedEndDate",
    "actualEndDate",
    "status",
    "progressPercent",
    "dependsOnPhaseId",
    "topicId",
    "name",
    "title",
    "ownerActorId",
    "intensity",
    "order",
  ] as const
  const significant = new Set(["status", "dependsOnPhaseId", "topicId"])
  if ("date" in after || ("isMilestone" in after && after.isMilestone)) {
    significant.add("date")
    significant.add("plannedEndDate")
  }
  let visible = false
  const labels: Record<string, string> = {
    date: "Datum",
    startDate: "Start",
    endDate: "Einde",
    plannedEndDate: "Gepland einde",
    actualEndDate: "Werkelijk einde",
    status: "Status",
    progressPercent: "Voortgang",
    dependsOnPhaseId: "Voorganger",
    topicId: "Topic",
    name: "Naam",
    title: "Titel",
    ownerActorId: "Eigenaar",
    intensity: "Intensiteit",
    order: "Volgorde",
  }
  for (const field of fields) {
    const oldValue = Reflect.get(before, field) as unknown
    const newValue = Reflect.get(after, field) as unknown
    if (oldValue === newValue) continue
    changes.push(
      `${labels[field]}: ${String(oldValue ?? "—")} → ${String(newValue ?? "—")}`,
    )
    if (significant.has(field)) visible = true
  }
  if (!changes.length) return
  records.log.push({
    id: crypto.randomUUID() as Milestone["id"],
    objectType:
      "date" in after
        ? "Milestone"
        : "kind" in after
          ? "PlanningEntry"
          : "ProjectPhase",
    objectId: after.id,
    level: "Info",
    message: `${visible ? "Planning" : "Planninghistoriek"} · ${changes.join("; ")}`,
    occurredAt: after.audit.updatedAt,
    audit: {
      createdAt: after.audit.updatedAt,
      updatedAt: after.audit.updatedAt,
      active: true,
      ...(after.audit.updatedByActorId
        ? {
            createdByActorId: after.audit.updatedByActorId,
            updatedByActorId: after.audit.updatedByActorId,
          }
        : {}),
    },
  })
}
