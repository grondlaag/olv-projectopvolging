import { startWorkspace, type Workspace } from "../domain/journal"

export interface Session {
  workspace: Workspace
  authorId: string
  version: number
}
export const newId = () => crypto.randomUUID()

export async function connect() {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("olv-v2-project-preview", 1)
    request.onupgradeneeded = () => request.result.createObjectStore("session")
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  db.onversionchange = () => db.close()
  // Check and write in the same transaction so an older tab cannot overwrite another.
  function transact(next?: Session) {
    return new Promise<Session>((resolve, reject) => {
      const tx = db.transaction("session", "readwrite")
      const store = tx.objectStore("session")
      const request = store.get("active")
      let result: Session
      tx.onabort = () =>
        reject(
          Error("Opslaan mislukt. Controleer de beschikbare browseropslag."),
        )
      tx.oncomplete = () => resolve(result)
      request.onsuccess = () => {
        const saved = request.result as Session | undefined
        if (
          saved &&
          (!(saved.workspace?.projects instanceof Map) ||
            !saved.workspace.projects.has(saved.workspace.inboxId) ||
            !saved.workspace.people.has(saved.authorId))
        ) {
          reject(Error("De lokale werkruimte kan niet worden geopend."))
          tx.abort()
          return
        }
        if (!next) {
          result = saved ?? { ...startWorkspace(newId, "Ik"), version: 0 }
          if (!saved) store.put(result, "active")
          return
        }
        if ((saved?.version ?? 0) !== next.version) {
          reject(
            Error(
              "Een ander tabblad heeft wijzigingen bewaard. Kopieer je invoer en vernieuw deze pagina.",
            ),
          )
          tx.abort()
          return
        }
        result = { ...next, version: next.version + 1 }
        store.put(result, "active")
      }
    })
  }
  return { session: await transact(), save: (next: Session) => transact(next) }
}
