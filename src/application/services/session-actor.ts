import type { Config, UUID } from "../../domain"
import type { NormalizedDomainState } from "./domain-state"

// This projection is also used for JSON roundtrip comparisons.
export function sharedConfig(config: Config): Config {
  const copy = { ...config }
  delete copy.currentActorId
  return copy
}

// Domain commands use this session-only value to attribute new work. Changing
// it must not change the config audit trail or rebuild unrelated indices.
export function withSessionActor(
  state: NormalizedDomainState,
  id?: string,
): NormalizedDomainState {
  const config = state.records.config[0]
  if (!config) return state
  const actor = id ? state.indices.actorById.get(id as UUID) : undefined
  const active = actor?.active && actor.audit.active ? actor.id : undefined
  if (active === config.currentActorId) return state
  const next = sharedConfig(config)
  if (active) next.currentActorId = active
  return {
    ...state,
    records: {
      ...state.records,
      config: [next, ...state.records.config.slice(1)],
    },
  }
}
