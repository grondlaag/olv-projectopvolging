import {
  emptyDraft,
  type JournalDrafts,
  type JournalDraft,
} from "../../application/services/journal-draft"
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
  localState: "idle" | "pending" | "saved" | "failed"
  drafts: JournalDrafts
  editDraft: (key: string, patch: Partial<JournalDraft> | null) => void
  lastSavedAt: string | undefined
  importPanelOpen: boolean
  portfolioFilters: PortfolioFilters
  actorLocalOnly: boolean
  chooseActor: (id?: UUID) => void
  setLoadedFile: (fileName?: string) => void
  setPendingSession: (session?: DataFileSession) => void
  confirmPendingSession: (drafts?: JournalDrafts) => void
  restoreSnapshot: (
    snapshot: RecoverableSessionSnapshot,
    session: DataFileSession,
    drafts?: JournalDrafts,
  ) => void
  discardRecovery: () => void
  setDirty: (dirty: boolean) => void
  replaceDomainState: (
    domainState: NormalizedDomainState,
    submittedDraft?: string,
  ) => void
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
  localState: "idle",
  drafts: {},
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
  | "localState"
  | "drafts"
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
  confirmPendingSession: (drafts = {}) =>
    set((state) => {
      if (!state.pendingSession || state.pendingSession.hasBlockingIssues)
        return state
      const config = state.pendingSession.state.records.config[0]
      return {
        session: state.pendingSession,
        drafts,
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
  restoreSnapshot: (snapshot, session, drafts = {}) =>
    set({
      drafts,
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
  editDraft: (key, patch) =>
    set((store) => {
      const drafts = { ...store.drafts }
      if (!patch) delete drafts[key]
      else {
        const draft = { ...(drafts[key] ?? emptyDraft), ...patch }
        if (
          !draft.value &&
          !draft.photo &&
          !draft.reference &&
          !draft.doc &&
          !draft.journalKindId &&
          draft.type === "update" &&
          !draft.current
        )
          delete drafts[key]
        else drafts[key] = draft
      }
      return { drafts }
    }),
  replaceDomainState: (domainState, submittedDraft) =>
    set((store) => {
      if (!store.session) return store
      const previous = store.session.state.records.config[0]
      const next = withSessionActor(domainState, previous?.currentActorId)
      if (previous?.currentActorId && !next.records.config[0]?.currentActorId)
        rememberActor(previous.dataSetId)
      const drafts = submittedDraft ? { ...store.drafts } : store.drafts
      if (submittedDraft) delete drafts[submittedDraft]
      return { session: { ...store.session, state: next }, dirty: true, drafts }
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
