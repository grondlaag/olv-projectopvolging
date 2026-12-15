import { BrowserDownloadService } from "../../infrastructure/files"
import { IndexedDbSessionSnapshotRepository } from "../../infrastructure/indexed-db"
import {
  createDataSessionSnapshot,
  restoreDataSession,
  type RecoverableSessionSnapshot,
} from "../../application/services"
import { useAppStore } from "../state/app-store"
import { reserveWriter } from "./writer-lock"

export const sessionSnapshotRepository =
  new IndexedDbSessionSnapshotRepository()
const repo = sessionSnapshotRepository

export function loadSessionBeforeReplacement() {
  const id = useAppStore.getState().session?.state.records.config[0]?.dataSetId
  return repo
    .load("before-import:" + id)
    .then((snapshot) => snapshot ?? repo.load("before-import"))
}

export async function downloadRecoveryCopy() {
  const raw = await repo.readRaw()
  if (raw === undefined) throw Error("Geen herstelkopie beschikbaar.")
  new BrowserDownloadService().download(
    new Blob([JSON.stringify(raw)], { type: "application/json" }),
    "OLV-herstelkopie.json",
  )
}

// A recovery preview may be several edits behind the writing tab. Only
// restore the committed version read AFTER acquiring its exclusive lock.
export async function resumeSession(candidate: RecoverableSessionSnapshot) {
  const id = candidate.records.config[0]!.dataSetId
  const writer = await reserveWriter(id)
  try {
    const snapshot = await repo.forDataset(id)
    if (!snapshot)
      throw Error(
        "De lokale kopie is niet meer beschikbaar. Open het JSON-bestand.",
      )
    const recovered = restoreDataSession(snapshot)
    const drafts = await repo.drafts(id)
    writer.activate()
    useAppStore.getState().restoreSnapshot(snapshot, recovered, drafts)
    return recovered
  } finally {
    writer.cancel()
  }
}

export async function forgetSession(id: string, savedAt: string) {
  const writer = await reserveWriter(id)
  try {
    if (!navigator.locks)
      throw Error("Verwijderen is in deze browser niet beschikbaar.")
    const latest = await repo.forDataset(id)
    if (latest && latest.savedAt !== savedAt)
      throw Error(
        "Deze kopie is intussen gewijzigd. Ga terug en bekijk de laatste versie vóór je ze verwijdert.",
      )
    await repo.clear(id)
  } finally {
    writer.cancel()
  }
}

export async function prepareReplacement(id: string, importing: boolean) {
  const writer = await reserveWriter(id)
  try {
    const store = useAppStore.getState()
    const previous = store.session
      ? createDataSessionSnapshot(store.session, store.dirty, store.lastSavedAt)
      : store.recoveryCandidate
    let stored: RecoverableSessionSnapshot | undefined
    try {
      stored = await repo.forDataset(id)
    } catch (error) {
      // A first file can still be used with manual downloads when storage is denied.
      if (previous) throw error
      return { writer, drafts: {} }
    }
    const same = previous?.records.config[0]?.dataSetId === id
    if (
      importing &&
      stored?.dirty &&
      (!same || (!store.session && previous?.savedAt !== stored.savedAt))
    ) {
      if (
        !window.confirm(
          "Van dit bestand bestaat een lokale versie met wijzigingen. Kies Annuleren en herstel de lokale versie om daarin verder te werken. Toch de gekozen JSON openen en de lokale versie als herstelpunt bewaren?",
        )
      ) {
        writer.cancel()
        return
      }
    }
    const backup =
      stored?.dirty && (!same || !store.session) ? stored : previous
    if (backup && navigator.locks) {
      await repo.save(
        backup.version === 2
          ? backup
          : createDataSessionSnapshot(
              restoreDataSession(backup),
              backup.dirty,
              backup.lastExportAt,
            ),
        "before-import:" + id,
      )
    }
    return { writer, drafts: await repo.drafts(id) }
  } catch (e) {
    writer.cancel()
    throw e
  }
}
