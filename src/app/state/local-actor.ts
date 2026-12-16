import type { UUID } from "../../domain"
import type { DataFileSession } from "../../application/services"
import { withSessionActor } from "../../application/services/session-actor"

const key = (id: UUID) => "olv.actor." + id
const fallback = new Map<UUID, UUID | undefined>()
export function rememberedActor(id?: UUID) {
  if (!id) return
  if (fallback.has(id)) return fallback.get(id)
  try {
    return localStorage.getItem(key(id)) ?? undefined
  } catch {
    return undefined
  }
}

export function rememberActor(id: UUID, actor?: UUID) {
  try {
    if (actor) localStorage.setItem(key(id), actor)
    else localStorage.removeItem(key(id))
    fallback.delete(id)
    return true
  } catch {
    fallback.set(id, actor)
    return false
  }
}

export function personalSession(session: DataFileSession): DataFileSession {
  const state = withSessionActor(
    session.state,
    rememberedActor(session.state.records.config[0]?.dataSetId),
  )
  return { ...session, state }
}

export function workPeriod(dataset?: UUID, actor?: UUID) {
  if (!dataset || !actor) return null
  try {
    return localStorage.getItem("olv.period." + dataset + "." + actor)
  } catch {
    return null
  }
}
export function rememberPeriod(dataset: UUID, actor: UUID, value: string) {
  const key = "olv.period." + dataset + "." + actor
  try {
    if (value) localStorage.setItem(key, value)
    else localStorage.removeItem(key)
    return true
  } catch {
    return false
  }
}
