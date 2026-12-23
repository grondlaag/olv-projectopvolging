import { JsonDataFileGateway } from "./json-data-file-gateway"
import type {
  JsonImportRequest,
  JsonImportResponse,
} from "./browser-json-data-file-gateway"

const gateway = new JsonDataFileGateway()
self.onmessage = async (event: MessageEvent<JsonImportRequest>) => {
  let response: JsonImportResponse
  try {
    const request = event.data
    response = {
      session: await ("file" in request
        ? gateway.importFile(request.file)
        : gateway.importText(request.text, request.fileName)),
    }
  } catch (error) {
    response = {
      error:
        error instanceof Error
          ? error.message
          : "Het JSON-bestand kon niet worden geopend.",
    }
  }
  self.postMessage(response)
}
