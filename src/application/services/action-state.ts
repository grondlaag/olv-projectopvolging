import type { Action, ActionHistory, UUID } from "../../domain"
import {
  normalizeDomainState,
  type NormalizedDomainState,
} from "./domain-state"

/** Preserve every unrelated record/index; order remains the collection order. */
export function commitAction(
  state: NormalizedDomainState,
  action: Action,
  history: readonly ActionHistory[] = [],
): NormalizedDomainState {
  const previous = state.indices.actionById.get(action.id)
  const actions = previous
    ? state.records.actions.map((row) => (row.id === action.id ? action : row))
    : [...state.records.actions, action]
  const records = {
    ...state.records,
    actions,
    actionHistory: history.length
      ? [...state.records.actionHistory, ...history]
      : state.records.actionHistory,
  }
  // Source moves also affect agenda-derived meetings. Those uncommon operations
  // use the complete normalizer; ordinary edits never change their source.
  if (
    previous &&
    (previous.objectType !== action.objectType ||
      previous.objectId !== action.objectId)
  )
    return normalizeDomainState(records)

  function group<K>(
    index: ReadonlyMap<K, readonly Action[]>,
    key: (value: Action) => K | undefined,
  ) {
    const before = previous && key(previous)
    const after = key(action)
    if (before === undefined && after === undefined) return index
    const next = new Map(index)
    for (const id of new Set([before, after])) {
      if (id === undefined) continue
      const rows =
        before === after
          ? previous
            ? (index.get(id) ?? []).map((row) =>
                row.id === action.id ? action : row,
              )
            : [...(index.get(id) ?? []), action]
          : actions.filter((row) => key(row) === id)
      if (rows.length) next.set(id, rows)
      else next.delete(id)
    }
    return next
  }
  function projectId(value: Action): UUID | undefined {
    if (value.objectType === "Project") return value.objectId
    if (value.objectType === "Topic")
      return state.indices.topicById.get(value.objectId)?.projectId
    if (value.objectType === "Meeting") {
      const meeting = state.indices.meetingById.get(value.objectId)
      if (meeting?.scopeType === "Project") return meeting.scopeId
    }
  }
  const actionById = new Map(state.indices.actionById)
  actionById.set(action.id, action)
  const actionHistoryByAction = history.length
    ? new Map(state.indices.actionHistoryByAction)
    : state.indices.actionHistoryByAction
  if (actionHistoryByAction instanceof Map && history.length)
    actionHistoryByAction.set(action.id, [
      ...(actionHistoryByAction.get(action.id) ?? []),
      ...history,
    ])
  return {
    records,
    indices: {
      ...state.indices,
      actionById,
      actionHistoryByAction,
      actionsByObject: group(
        state.indices.actionsByObject,
        (row) => `${row.objectType}:${row.objectId}`,
      ),
      actionsByOwner: group(
        state.indices.actionsByOwner,
        (row) => row.ownerActorId,
      ),
      actionsByProject: group(state.indices.actionsByProject, projectId),
      actionsByMeeting: group(
        state.indices.actionsByMeeting,
        (row) => row.sourceMeetingId,
      ),
    },
  }
}
