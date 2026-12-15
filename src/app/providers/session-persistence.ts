import { BrowserDownloadService } from "../../infrastructure/files"
import { IndexedDbSessionSnapshotRepository } from "../../infrastructure/indexed-db"
import {
  createDataSessionSnapshot,
  type DataFileSession,
} from "../../application/services"

export const sessionSnapshotRepository =
  new IndexedDbSessionSnapshotRepository()

export async function discardPersistedSession(): Promise<void> {
  await sessionSnapshotRepository.clear()
}

export function preserveSessionBeforeReplacement(
  session: DataFileSession,
  dirty: boolean,
  lastSavedAt?: string,
) {
  return sessionSnapshotRepository.save(
    createDataSessionSnapshot(session, dirty, lastSavedAt),
    "before-import",
  )
}

export function loadSessionBeforeReplacement() {
  return sessionSnapshotRepository.load("before-import")
}

export async function downloadRecoveryCopy() {
  const raw = await sessionSnapshotRepository.readRaw()
  if (raw === undefined) throw Error("Geen herstelkopie beschikbaar.")
  new BrowserDownloadService().download(
    new Blob([JSON.stringify(raw)], { type: "application/json" }),
    "OLV-herstelkopie.json",
  )
}
