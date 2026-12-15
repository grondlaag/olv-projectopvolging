import { rememberActor, personalSession } from "./local-actor"
import { withSessionActor } from "../../application/services/session-actor"
import type { UUID } from "../../domain"
import { create } from "zustand"
import {
  defaultPortfolioFilters,
  type PortfolioFilters,
} from "../../application/queries"
import type {
  DataFileSession,
  NormalizedDomainState,
  RecoverableSessionSnapshot,
} from "../../application/services"

interface AppState {
  loadedFileName: string | undefined
  session: DataFileSession | undefined
  pendingSession: DataFileSession | undefined
  recoveryCandidate: RecoverableSessionSnapshot | undefined
  dirty: boolean
  persistenceError: string | undefined
  lastSavedAt: string | undefined
  importPanelOpen: boolean
  portfolioFilters: PortfolioFilters
  actorLocalOnly: boolean
  chooseActor: (id?: UUID) => void
  setLoadedFile: (fileName?: string) => void
  setPendingSession: (session?: DataFileSession) => void
  confirmPendingSession: () => void
  restoreSnapshot: (
    snapshot: RecoverableSessionSnapshot,
    session: DataFileSession,
  ) => void
  discardRecovery: () => void
  setDirty: (dirty: boolean) => void
  replaceDomainState: (domainState: NormalizedDomainState) => void
  markSaved: (fileName?: string, savedAt?: string) => void
  setImportPanelOpen: (open: boolean) => void
  setPortfolioFilters: (filters: PortfolioFilters) => void
  reset: () => void
}

const initialState = {
  actorLocalOnly: false,
  loadedFileName: undefined,
  session: undefined,
  pendingSession: undefined,
  recoveryCandidate: undefined,
  dirty: false,
  persistenceError: undefined,
  lastSavedAt: undefined,
  importPanelOpen: false,
  portfolioFilters: defaultPortfolioFilters,
} satisfies Pick<
  AppState,
  | "actorLocalOnly"
  | "loadedFileName"
  | "session"
  | "pendingSession"
  | "recoveryCandidate"
  | "dirty"
  | "persistenceError"
  | "lastSavedAt"
  | "importPanelOpen"
  | "portfolioFilters"
>

export const useAppStore = create<AppState>((set) => ({
  ...initialState,
  chooseActor: (id) =>
    set((store) => {
      if (!store.session) return store
      const state = withSessionActor(store.session.state, id)
      const config = state.records.config[0]
      if (!config || (id && config.currentActorId !== id)) return store
      return {
        session: { ...store.session, state },
        actorLocalOnly: !rememberActor(config.dataSetId, config.currentActorId),
      }
    }),
  setLoadedFile: (loadedFileName) => set({ loadedFileName }),
  setPendingSession: (pendingSession) => set({ pendingSession }),
  confirmPendingSession: () =>
    set((state) => {
      if (!state.pendingSession || state.pendingSession.hasBlockingIssues)
        return state
      const config = state.pendingSession.state.records.config[0]
      return {
        session: state.pendingSession,
        actorLocalOnly:
          !!config && !rememberActor(config.dataSetId, config.currentActorId),
        portfolioFilters: defaultPortfolioFilters,
        loadedFileName: state.pendingSession.fileName,
        pendingSession: undefined,
        recoveryCandidate: undefined,
        dirty: state.pendingSession.origin !== "import",
        lastSavedAt: undefined,
        importPanelOpen: false,
      }
    }),
  restoreSnapshot: (snapshot, session) =>
    set({
      session: personalSession(session),
      actorLocalOnly: false,
      loadedFileName: session.fileName,
      recoveryCandidate: undefined,
      dirty: snapshot.dirty,
      lastSavedAt:
        snapshot.version === 1 ? snapshot.lastExportAt : snapshot.lastSavedAt,
    }),
  discardRecovery: () => set({ recoveryCandidate: undefined }),
  setDirty: (dirty) => set({ dirty }),
  replaceDomainState: (domainState) =>
    set((store) => {
      if (!store.session) return store
      const previous = store.session.state.records.config[0]
      const next = withSessionActor(domainState, previous?.currentActorId)
      if (previous?.currentActorId && !next.records.config[0]?.currentActorId)
        rememberActor(previous.dataSetId)
      return { session: { ...store.session, state: next }, dirty: true }
    }),
  markSaved: (fileName, savedAt = new Date().toISOString()) =>
    set((state) => ({
      dirty: false,
      lastSavedAt: savedAt,
      ...(fileName ? { loadedFileName: fileName } : {}),
      ...(state.session && fileName
        ? { session: { ...state.session, fileName, origin: "import" } }
        : {}),
    })),
  setImportPanelOpen: (importPanelOpen) => set({ importPanelOpen }),
  setPortfolioFilters: (portfolioFilters) => set({ portfolioFilters }),
  reset: () => set({ ...initialState }),
}))
