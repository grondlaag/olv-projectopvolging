import { useEffect, useRef, useState, type PropsWithChildren } from "react"
import {
  createDataSessionSnapshot,
  restoreDataSession,
} from "../../application/services"
import { useAppStore } from "../state/app-store"
import { sessionSnapshotRepository } from "./session-persistence"

export function AppProviders({ children }: PropsWithChildren) {
  const [hydrated, setHydrated] = useState(false)
  const lastDataset = useRef<string | undefined>(undefined)
  const session = useAppStore((state) => state.session)
  const dirty = useAppStore((state) => state.dirty)
  const lastSavedAt = useAppStore((state) => state.lastSavedAt)

  useEffect(() => {
    let active = true
    void sessionSnapshotRepository
      .load()
      .then((snapshot) => {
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
      })
      .catch(() => {
        if (active)
          useAppStore.setState({
            persistenceError:
              "Lokale back-up kon niet worden gelezen. Open je laatst gedownloade JSON-bestand.",
          })
      })
      .finally(() => {
        if (active) setHydrated(true)
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!hydrated || !session) return
    const save = () => {
      void sessionSnapshotRepository
        .save(createDataSessionSnapshot(session, dirty, lastSavedAt))
        .then(() => useAppStore.setState({ persistenceError: undefined }))
        .catch(() =>
          useAppStore.setState({
            persistenceError:
              "Lokale back-up opslaan mislukt. Download nu een JSON-back-up om je wijzigingen te bewaren.",
          }),
        )
    }
    const dataset = session.state.records.config[0]?.dataSetId
    if (dataset && lastDataset.current !== dataset) {
      lastDataset.current = dataset
      save()
      return
    }
    const timer = window.setTimeout(save, 250)
    return () => window.clearTimeout(timer)
  }, [dirty, hydrated, lastSavedAt, session])

  return hydrated ? children : null
}
