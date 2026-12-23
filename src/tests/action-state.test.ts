// @vitest-environment node
import { describe, expect, it } from "vitest"
import { commitAction } from "../application/services/action-state"
import { changeAction } from "../application/services/action-management-service"
import { normalizeDomainState } from "../application/services/domain-state"
import {
  createDataSessionSnapshot,
  createDataSessionWrite,
} from "../application/services/data-session"
import { createPortfolioTestSession, testIds } from "./test-data"
import type { Action, UUID } from "../domain"

describe("incrementele actie-indices", () => {
  it("behoudt alle niet gewijzigde collecties en levert dezelfde indices als volledige normalisatie", () => {
    const state = createPortfolioTestSession().state
    const before = structuredClone(state)
    for (const action of state.records.actions) {
      const next = changeAction(state, action.id, {
        priority: "Laag",
        ownerActorId: testIds.actorTwo,
      })
      expect(next.indices).toEqual(normalizeDomainState(next.records).indices)
      expect(next.records.evidence).toBe(state.records.evidence)
      expect(next.records.projects).toBe(state.records.projects)
      expect(next.indices.evidenceByObjectId).toBe(
        state.indices.evidenceByObjectId,
      )
      expect(next.indices.meetingsByProject).toBe(
        state.indices.meetingsByProject,
      )
    }
    expect(state).toEqual(before)
  })

  it.each(["Project", "Cluster", "Topic", "Meeting"] as const)(
    "indexeert nieuwe %s-acties en bronwijzigingen correct",
    (objectType) => {
      const state = createPortfolioTestSession().state
      state.records.meetings.push({
        id: "00000000-0000-4000-8000-00000000fffe" as UUID,
        scopeType: "Project",
        type: "Werfoverleg",
        scopeId: testIds.projectOne,
        number: "M-1",
        title: "Synthetisch overleg",
        date: "2026-12-23" as import("../domain").LocalDate,
        status: "Concept",
        audit: state.records.actions[0]!.audit,
      })
      const indexed = normalizeDomainState(state.records)
      const sources = {
        Project: testIds.projectOne,
        Cluster: state.records.clusters[0]!.id,
        Topic: state.records.topics[0]!.id,
        Meeting: state.records.meetings[0]!.id,
      }
      const action: Action = {
        ...state.records.actions[0]!,
        id: "00000000-0000-4000-8000-00000000ffff" as UUID,
        objectType,
        objectId: sources[objectType],
        sourceMeetingId: state.records.meetings[0]!.id,
      }
      const added = commitAction(indexed, action)
      expect(added.indices).toEqual(normalizeDomainState(added.records).indices)
      const moved = commitAction(added, {
        ...action,
        objectType: "Project",
        objectId: testIds.projectTwo,
      })
      expect(moved.indices).toEqual(normalizeDomainState(moved.records).indices)
    },
  )

  it("biedt een schrijfview aan IndexedDB en houdt expliciete snapshots onafhankelijk", () => {
    const session = createPortfolioTestSession()
    const snapshot = createDataSessionSnapshot(session, true)
    const write = createDataSessionWrite(session, true)
    expect(write.records.actions).toBe(session.state.records.actions)
    expect(snapshot.records.actions).not.toBe(session.state.records.actions)
    expect(write.records).toEqual(snapshot.records)
    const stored = structuredClone(write) // IndexedDB structured-clones at put().
    session.state = changeAction(
      session.state,
      session.state.records.actions[0]!.id,
      { priority: "Laag" },
    )
    expect(stored.records).toEqual(snapshot.records)
  })
})
