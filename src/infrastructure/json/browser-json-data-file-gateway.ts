import type { DataFileSession } from "../../application/services/data-file-service"
import { JsonDataFileGateway } from "./json-data-file-gateway"

export const backgroundImportBytes = 5 * 1024 * 1024
export type JsonImportRequest =
  { file: File } | { text: string; fileName: string }
export type JsonImportResponse =
  { session: DataFileSession } | { error: string }

/** Local worker only: the file never leaves the browser. */
export class BrowserJsonDataFileGateway extends JsonDataFileGateway {
  override importFile(file: File): Promise<DataFileSession> {
    if (file.size < backgroundImportBytes || typeof Worker === "undefined")
      return super.importFile(file)
    return this.background({ file })
  }

  override importText(
    text: string,
    fileName: string,
  ): Promise<DataFileSession> {
    if (text.length < backgroundImportBytes || typeof Worker === "undefined")
      return super.importText(text, fileName)
    return this.background({ text, fileName })
  }

  private background(request: JsonImportRequest): Promise<DataFileSession> {
    return new Promise((resolve, reject) => {
      const worker = new Worker(
        new URL("./json-import-worker.ts", import.meta.url),
        { type: "module" },
      )
      function fail() {
        worker.terminate()
        reject(
          new Error(
            "Het bestand kon niet op de achtergrond worden geopend. Probeer het opnieuw. Je huidige gegevens zijn niet vervangen.",
          ),
        )
      }
      worker.onmessage = (event: MessageEvent<JsonImportResponse>) => {
        worker.terminate()
        if ("session" in event.data) resolve(event.data.session)
        else reject(new Error(event.data.error))
      }
      worker.onerror = fail
      worker.onmessageerror = fail
      try {
        worker.postMessage(request)
      } catch {
        fail()
      }
    })
  }
}
