import { z } from "zod"
import type { UUID } from "../../domain"
import type { NormalizedDomainState as State } from "../services/domain-state"
const layoutSchema = z.object({
  order: z.array(z.string().uuid()),
  pins: z.array(z.string().uuid()),
})
export function layout(state: State, project: UUID, ids: UUID[]) {
  const saved = state.records.evidence.find(
    (e) =>
      e.audit.active &&
      e.type === "JournalLayout" &&
      e.objectType === "Project" &&
      e.objectId === project,
  )
  let data
  try {
    data = layoutSchema.parse(JSON.parse(saved?.description ?? "{}"))
  } catch {
    data = { order: [], pins: [] }
  }
  const pins = new Set(data.pins as UUID[])
  const order = [
    ...new Set([
      ...(data.order as UUID[]).filter((id) => ids.includes(id)),
      ...ids,
    ]),
  ].sort((a, b) => Number(pins.has(b)) - Number(pins.has(a)))
  return { order, pins, saved }
}
