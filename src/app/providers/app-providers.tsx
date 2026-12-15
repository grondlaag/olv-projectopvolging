import { useEffect, type PropsWithChildren } from "react"
import {
  createDataSessionSnapshot,
  restoreDataSession,
  type DataFileSession,
} from "../../application/services"
import { useAppStore } from "../state/app-store"
import { sessionSnapshotRepository as repo } from "./session-persistence"
import { canWrite } from "./writer-lock"

type Store = ReturnType<typeof useAppStore.getState>
const tabKey = "olv.recovery.dataset"
function tabDataset(id?: string) {
  try {
    if (id) sessionStorage.setItem(tabKey, id)
    return sessionStorage.getItem(tabKey)
  } catch {
    return undefined
  }
}

export function AppProviders({ children }: PropsWithChildren) {
  useEffect(() => {
    let active = true
    let sequence = 0
    let persisted: DataFileSession | undefined
    async function load() {
      try {
        const preferred = tabDataset()
        let snapshot =
          (preferred ? await repo.forDataset(preferred) : undefined) ??
          (await repo.load())
        if (!snapshot) {
          const latest = (await repo.list())[0]
          if (latest) snapshot = await repo.forDataset(latest.id)
        }
        if (!active || !snapshot || useAppStore.getState().session) return
        try {
          restoreDataSession(snapshot)
          useAppStore.setState({ recoveryCandidate: snapshot })
        } catch (error) {
          useAppStore.setState({
            recoveryCandidate: undefined,
            persistenceError:
              error instanceof Error
                ? error.message
                : "Lokale back-up kan niet worden hersteld.",
          })
        }
      } catch {
        if (active && !useAppStore.getState().session)
          useAppStore.setState({
            persistenceError:
              "Lokale back-up kon niet worden gelezen. Open je laatst gedownloade JSON-bestand.",
          })
      }
    }
    void load()
    // Subscribe before any user mutation. Each transaction starts immediately,
    // even when a render is deferred or a tab is about to be closed.
    async function save(store: Store, previous?: Store) {
      const { session, dirty, lastSavedAt, drafts } = store
      if (!session) return
      const full =
        session !== previous?.session ||
        dirty !== previous.dirty ||
        lastSavedAt !== previous.lastSavedAt
      if (!full && drafts === previous?.drafts) return
      const token = ++sequence
      const id = session.state.records.config[0]?.dataSetId
      const latest = () =>
        active &&
        token === sequence &&
        useAppStore.getState().session === session
      const snapshot = full || previous?.localState === "failed"
      if (store.localState !== "pending")
        useAppStore.setState({ localState: "pending" })
      try {
        if (!id || !canWrite(id)) throw Error("Geen exclusieve toegang")
        if (snapshot) {
          await repo.save(
            createDataSessionSnapshot(session, dirty, lastSavedAt),
            "active",
            drafts,
          )
          persisted = session
          if (active && useAppStore.getState().session === session)
            tabDataset(id)
        } else {
          await repo.saveDrafts(id, drafts)
          if (persisted !== session)
            throw Error("De vorige sessie is niet bewaard")
        }
        if (latest())
          useAppStore.setState({
            localState: "saved",
            persistenceError: undefined,
          })
      } catch {
        if (latest())
          useAppStore.setState({
            localState: "failed",
            persistenceError:
              (id && canWrite(id)
                ? "Lokaal bewaren mislukt."
                : "Deze browser kan bewerking in meerdere tabbladen niet beveiligen. Lokaal bewaren staat uit.") +
              " Download nu een JSON-back-up. Kopieer kladteksten apart.",
          })
      }
    }
    const unsubscribe = useAppStore.subscribe((store, previous) => {
      void save(store, previous)
    })
    if (useAppStore.getState().session) void save(useAppStore.getState())
    return () => {
      active = false
      unsubscribe()
    }
  }, [])
  return children
}
