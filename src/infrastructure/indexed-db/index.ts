import type {
  DataSessionSnapshot,
  RecoverableSessionSnapshot,
  SessionSnapshotRepository,
} from "../../application/services"
import type { JournalDrafts } from "../../application/services/journal-draft"

const databaseName = "olv-projectopvolging"
const storeName = "session-snapshots"
const active = "active"
const fileKey = (id: string) => "session:" + id
const draftsKey = (id: string) => "drafts:" + id
const metaKey = (id: string) => "meta:" + id
export type RecoveryInfo = {
  id: string
  fileName: string
  savedAt: string
  label: string
}

function putRecovery(
  store: IDBObjectStore,
  id: string,
  snapshot: RecoverableSessionSnapshot,
) {
  const { savedAt, fileName, records } = snapshot
  const label =
    records.config[0]?.workspace?.name ||
    records.projects[0]?.title ||
    id.slice(0, 8)
  store.put(snapshot, fileKey(id))
  store.put({ id, savedAt, fileName, label }, metaKey(id))
}

function result<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error ?? Error("Leesfout"))
  })
}
function isSnapshot(v: unknown): v is RecoverableSessionSnapshot {
  return (
    !!v &&
    typeof v === "object" &&
    "version" in v &&
    (v.version === 1 || v.version === 2)
  )
}
export class IndexedDbSessionSnapshotRepository implements SessionSnapshotRepository {
  private db: IDBDatabase | undefined
  private legacyActive = true
  private opening: Promise<IDBDatabase> | undefined
  private async open() {
    if (this.db) return this.db
    if (typeof indexedDB === "undefined")
      throw Error("Lokale browseropslag is niet beschikbaar.")
    if (!this.opening) {
      const req = indexedDB.open(databaseName, 1)
      req.onupgradeneeded = () => req.result.createObjectStore(storeName)
      this.opening = result(req)
        .then(async (db) => {
          // Current writers only store IDs here. Check once per connection so
          // an ordinary save never depends on a read callback after navigation.
          try {
            const pointer = await result(
              db.transaction(storeName).objectStore(storeName).get(active),
            )
            this.legacyActive = isSnapshot(pointer)
          } catch (error) {
            db.close()
            throw error
          }
          this.db = db
          db.onversionchange = db.onclose = () => {
            db.close()
            if (this.db === db) this.db = undefined
          }
          return db
        })
        .finally(() => {
          this.opening = undefined
        })
    }
    return this.opening
  }
  private async read(key: string): Promise<unknown> {
    const db = await this.open()
    return result(db.transaction(storeName).objectStore(storeName).get(key))
  }
  async readRaw(key = active): Promise<unknown> {
    const raw = await this.read(key)
    // Older versions stored the whole snapshot directly under "active".
    return key === active && typeof raw === "string"
      ? this.read(fileKey(raw))
      : raw
  }
  async load(key = active) {
    const value = await this.readRaw(key)
    if (value === undefined) return
    if (isSnapshot(value)) return value
    throw Error("Onbekend formaat van de herstelkopie.")
  }
  async forDataset(id: string) {
    const saved = await this.load(fileKey(id))
    if (saved) return saved
    const legacy = await this.read(active)
    return isSnapshot(legacy) && legacy.records?.config?.[0]?.dataSetId === id
      ? legacy
      : undefined
  }
  async list(): Promise<RecoveryInfo[]> {
    const db = await this.open()
    const items: RecoveryInfo[] = await result(
      db
        .transaction(storeName)
        .objectStore(storeName)
        .getAll(IDBKeyRange.bound("meta:", "meta;")),
    )
    return items.sort((a, b) => b.savedAt.localeCompare(a.savedAt))
  }
  async drafts(id: string): Promise<JournalDrafts> {
    return ((await this.read(draftsKey(id))) as JournalDrafts | undefined) ?? {}
  }
  // The hot path creates the transaction in the event that changes the store.
  // IndexedDB orders these transactions and clones the values on put().
  private write(change: (store: IDBObjectStore) => void): Promise<void> {
    if (!this.db) return this.open().then(() => this.write(change))
    return new Promise((resolve, reject) => {
      const tx = this.db!.transaction(storeName, "readwrite")
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error ?? Error("Lokale opslag onderbroken."))
      try {
        change(tx.objectStore(storeName))
      } catch (error) {
        tx.abort()
        reject(error)
      }
    })
  }
  save(snapshot: DataSessionSnapshot, key = active, drafts?: JournalDrafts) {
    return this.write((store) => {
      const id = snapshot.records.config[0]?.dataSetId
      if (key !== active || !id) {
        store.put(snapshot, key)
        store.transaction.commit?.()
        return
      }
      if (this.legacyActive) {
        // Read again within this transaction. Another tab may already have
        // indexed the old copy, so never write back a cached snapshot.
        const last = store.get(active)
        last.onsuccess = () => {
          const old = last.result
          if (isSnapshot(old)) {
            const oldId = old.records?.config?.[0]?.dataSetId
            if (oldId && oldId !== id) putRecovery(store, oldId, old)
          }
          store.transaction.commit?.()
        }
        store.transaction.addEventListener("complete", () => {
          if (this.db === store.transaction.db) this.legacyActive = false
        })
      }
      putRecovery(store, id, snapshot)
      store.put(id, active)
      if (drafts) store.put(drafts, draftsKey(id))
      // Queue the commit in this event, before a reload can end the document.
      // oncomplete remains the only success signal.
      if (!this.legacyActive) store.transaction.commit?.()
    })
  }
  saveDrafts(id: string, drafts: JournalDrafts) {
    return this.write((store) => {
      store.put(drafts, draftsKey(id))
      store.transaction.commit?.()
    })
  }
  async clear(id?: string) {
    const target = id ?? (await this.load())?.records.config[0]?.dataSetId
    if (!target) return
    await this.write((store) => {
      store.delete(fileKey(target))
      store.delete(metaKey(target))
      store.delete(draftsKey(target))
      store.delete("before-import:" + target)
      const req = store.get(active)
      req.onsuccess = () => {
        const last = req.result
        if (
          last === target ||
          (isSnapshot(last) && last.records.config[0]?.dataSetId === target)
        )
          store.delete(active)
      }
    })
  }
}
