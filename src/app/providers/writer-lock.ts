// Take a lock before reading recovery data. Re-opening the same UUID with
// another filename must not create an independent writer.
type Writer = { id: string; release: () => void }
let current: Writer | undefined
export class WriterConflict extends Error {
  constructor() {
    super(
      "Dit bestand is open in een ander tabblad. Sluit dat tabblad en probeer opnieuw om met de laatste lokale versie verder te werken.",
    )
  }
}
function acquire(id: string): Promise<Writer> {
  return new Promise((resolve, reject) => {
    void navigator.locks
      .request("olv:writer:" + id, { ifAvailable: true }, (lock) => {
        if (!lock) {
          reject(new WriterConflict())
          return
        }
        return new Promise<void>((release) => resolve({ id, release }))
      })
      .catch(reject)
  })
}

export function canWrite(id: string) {
  return current?.id === id
}
export async function reserveWriter(id: string) {
  if (!id) throw Error("Geen gegevensset gevonden.")
  if (current?.id === id) return { activate: () => {}, cancel: () => {} }
  const writer = navigator.locks ? await acquire(id) : undefined
  let used = false
  return {
    activate() {
      if (used) return
      used = true
      current?.release()
      current = writer
    },
    cancel() {
      if (!used) writer?.release()
      used = true
    },
  }
}
