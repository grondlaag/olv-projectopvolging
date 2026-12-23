import { DataFileService } from "../../application/services"
import { BrowserDownloadService } from "../../infrastructure/files"
import { BrowserJsonDataFileGateway } from "../../infrastructure/json/browser-json-data-file-gateway"

export const jsonDataFileService = new DataFileService(
  new BrowserJsonDataFileGateway(),
  new BrowserDownloadService(),
)
