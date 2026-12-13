import { useMemo, useState } from "react"
import { useAppStore } from "../../app/state/app-store"
import {
  addLocalDateDays,
  buildResourceCapacity,
  type PlanningRow,
} from "../../application/queries"
import {
  PlanningManagementService,
  type NormalizedDomainState,
} from "../../application/services"
import type { LocalDate, PhaseIntensity, UUID } from "../../domain"
import { formatLocalDate } from "../../utils"

const service = new PlanningManagementService()
interface Values {
  startDate: string
  endDate: string
  allocation: string
  intensity: PhaseIntensity
}
interface Draft extends Values {
  row: PlanningRow
  source: NormalizedDomainState
}

function values(row: PlanningRow): Values {
  return {
    startDate: row.startDate ?? "",
    endDate: row.endDate ?? "",
    allocation: String(row.assignment?.allocation ?? 0),
    intensity: row.phase?.intensity ?? "Normaal",
  }
}
function preview(d: Draft, state: NormalizedDomainState | undefined) {
  if (state !== d.source)
    return { error: "De planning is gewijzigd. Annuleer en herhaal je invoer." }
  try {
    const { row } = d
    const dates = {
      startDate: d.startDate as LocalDate,
      endDate: d.endDate as LocalDate,
    }
    const notes: string[] = []
    let next: NormalizedDomainState
    const affected = new Set<UUID>()
    if (row.phase) {
      const phase = row.phase
      next = service.updatePhase(state, phase.id, {
        ...phase,
        ...dates,
        intensity: d.intensity,
      }).state
      const linked = (
        next.indices.assignmentsByPhase.get(phase.id) ?? []
      ).filter((a) => a.audit.active)
      const changed = linked.filter(
        (a) => state.indices.resourceAssignmentById.get(a.id) !== a,
      )
      if (changed.length)
        notes.push(
          changed.length === 1
            ? "1 toewijzing volgt"
            : changed.length + " toewijzingen volgen",
        )
      for (const a of linked) affected.add(a.id)
      const phases = state.indices.phasesByProject.get(phase.projectId) ?? []
      for (const p of phases.filter(
        (p) => p.audit.active && p.dependsOnPhaseId === phase.id,
      ))
        notes.push(
          "Opvolger " + p.name + " blijft op " + formatLocalDate(p.startDate),
        )
      if (phase.dependsOnPhaseId) {
        const previous = state.indices.projectPhaseById.get(
          phase.dependsOnPhaseId,
        )
        if (previous)
          notes.push(
            "Na " +
              previous.name +
              " (" +
              formatLocalDate(previous.endDate) +
              ")",
          )
      }
      const milestones = state.indices.milestonesByPhase.get(phase.id) ?? []
      for (const m of milestones.filter(
        (m) => m.audit.active && (m.date < d.startDate || m.date > d.endDate),
      ))
        notes.push("Mijlpaal buiten fase: " + m.name)
    } else if (row.assignment) {
      if (!d.allocation.trim()) throw Error("Vul de inzet in.")
      const a = row.assignment
      const phase = a.phaseId && state.indices.projectPhaseById.get(a.phaseId)
      if (
        phase &&
        (dates.startDate < phase.startDate || dates.endDate > phase.endDate)
      )
        notes.push("Inzet buiten fase " + phase.name)
      next = service.updateAssignment(state, a.id, {
        ...a,
        ...dates,
        allocation: Number(d.allocation),
      }).state
      affected.add(a.id)
    } else throw Error("Geen bewerkbare rij.")
    return { next, notes, affected }
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Controleer de invoer." }
  }
}

export function useWbs(projectId: string | undefined) {
  const state = useAppStore((s) => s.session?.state)
  const [draft, setDraft] = useState<Draft>()
  const [message, setMessage] = useState("")
  const active = draft?.row.projectId === projectId ? draft : undefined
  const result = useMemo(
    () => (active ? preview(active, state) : undefined),
    [active, state],
  )
  const projected = result?.next ?? state
  const conflicts = useMemo(() => {
    const warnings = new Map<UUID, string>()
    if (!projected || !projectId) return warnings
    const assignments = (
      projected.indices.assignmentsByProject.get(projectId as UUID) ?? []
    ).filter((a) => a.audit.active)
    if (!assignments.length) return warnings
    const resources = new Set(assignments.map((a) => a.resourceId ?? a.roleId))
    const dates = assignments.flatMap((a) => [a.startDate, a.endDate]).sort()
    const periods = buildResourceCapacity(
      projected,
      { startDate: dates[0]!, endDate: dates.at(-1)! },
      "week",
      resources,
    )
    for (const period of periods) {
      if (!period.conflict) continue
      for (const item of period.breakdown) {
        const a = item.assignment
        if (a.projectId !== projectId || item.indicative || warnings.has(a.id))
          continue
        const day = period.overloadDates.find(
          (d) => a.startDate <= d && a.endDate >= d,
        )
        if (day)
          warnings.set(
            a.id,
            period.resource.name + " overbelast op " + formatLocalDate(day),
          )
      }
    }
    return warnings
  }, [projected, projectId])
  function change(row: PlanningRow, patch: Partial<Values>) {
    if (!state || (active && active.row.id !== row.id)) return
    setMessage("")
    const original = values(row)
    const updated = {
      ...(active ?? { ...original, source: state, row }),
      ...patch,
    }
    setDraft(
      (Object.keys(original) as (keyof Values)[]).every(
        (k) => original[k] === updated[k],
      )
        ? undefined
        : updated,
    )
  }
  function shift(row: PlanningRow, days: number) {
    const current = active ?? values(row)
    if (!current.startDate || !current.endDate) return
    change(row, {
      startDate: addLocalDateDays(current.startDate, days),
      endDate: addLocalDateDays(current.endDate, days),
    })
  }
  function apply() {
    if (
      !result?.next ||
      !active ||
      useAppStore.getState().session?.state !== active.source
    )
      return
    useAppStore.getState().replaceDomainState(result.next)
    setMessage(active.row.title + " bijgewerkt · back-up nodig")
    setDraft(undefined)
  }
  return {
    active,
    result,
    change,
    shift,
    apply,
    cancel: () => setDraft(undefined),
    message,
    conflicts,
  }
}
export type Wbs = ReturnType<typeof useWbs>
