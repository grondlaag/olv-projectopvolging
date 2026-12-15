import { afterEach, expect, it } from "vitest"
import { useAppStore } from "../app/state/app-store"
import { personalSession, rememberActor } from "../app/state/local-actor"
import {
  createDataSessionSnapshot,
  restoreDataSession,
} from "../application/services"
import { withSessionActor } from "../application/services/session-actor"
import { createPortfolioTestSession, testIds } from "./test-data"
import type { UUID } from "../domain"

const dataset = createPortfolioTestSession().state.records.config[0]!.dataSetId
afterEach(() => {
  rememberActor(dataset)
  useAppStore.getState().reset()
})
it("wisselt lokaal zonder audit of back-upstatus te wijzigen", () => {
  const session = createPortfolioTestSession()
  const original = structuredClone(session.state.records.config[0])
  useAppStore.setState({ session, dirty: false })
  useAppStore.getState().chooseActor(testIds.actorTwo)
  const next = useAppStore.getState()
  expect(next.dirty).toBe(false)
  expect(next.session!.state.records.config[0]).toEqual({
    ...original,
    currentActorId: testIds.actorTwo,
  })
  expect(session.state.records.config[0]).toEqual(original)
  expect(personalSession(session).state.records.config[0]?.currentActorId).toBe(
    testIds.actorTwo,
  )
  const second = createPortfolioTestSession()
  second.state.records.config[0]!.dataSetId =
    "90000000-0000-4000-8000-000000000033" as UUID
  expect(
    personalSession(second).state.records.config[0]?.currentActorId,
  ).toBeUndefined()
  useAppStore.getState().chooseActor()
  expect(
    personalSession(session).state.records.config[0]?.currentActorId,
  ).toBeUndefined()
})
it("herstelt met de lokale keuze en negeert de actor van een oude momentopname", () => {
  const session = createPortfolioTestSession()
  const snap = createDataSessionSnapshot(session, true)
  expect(snap.records.config[0]?.currentActorId).toBeUndefined()
  snap.records.config[0]!.currentActorId = testIds.actorOne
  rememberActor(dataset, testIds.actorTwo)
  useAppStore.getState().restoreSnapshot(snap, restoreDataSession(snap))
  expect(
    useAppStore.getState().session!.state.records.config[0]?.currentActorId,
  ).toBe(testIds.actorTwo)
  expect(useAppStore.getState().dirty).toBe(true)
})
it("past geen verdwenen of gearchiveerde identiteit toe", () => {
  const { state } = createPortfolioTestSession()
  state.indices.actorById.get(testIds.actorOne)!.audit.active = false
  expect(
    withSessionActor(state, testIds.actorOne).records.config[0]?.currentActorId,
  ).toBeUndefined()
  expect(
    withSessionActor(state, "onbekend").records.config[0]?.currentActorId,
  ).toBeUndefined()
})
