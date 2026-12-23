// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest"
import {
  BrowserJsonDataFileGateway,
  backgroundImportBytes,
  type JsonImportResponse,
} from "../infrastructure/json/browser-json-data-file-gateway"
import { createPortfolioTestSession } from "./test-data"

class WorkerStub {
  static latest: WorkerStub
  onmessage?: (event: { data: JsonImportResponse }) => void
  onerror?: () => void
  onmessageerror?: () => void
  postMessage = vi.fn()
  terminate = vi.fn()
  constructor() {
    WorkerStub.latest = this
  }
}
afterEach(() => vi.unstubAllGlobals())

it("houdt kleine imports lokaal en ruimt de worker na een grote import op", async () => {
  vi.stubGlobal("Worker", WorkerStub)
  const gateway = new BrowserJsonDataFileGateway()
  expect(
    (await gateway.importText("{}", "invalid.json")).hasBlockingIssues,
  ).toBe(true)
  const file = new File([" ".repeat(backgroundImportBytes)], "large.json")
  const pending = gateway.importFile(file)
  expect(WorkerStub.latest.postMessage).toHaveBeenCalledWith({ file })
  const session = createPortfolioTestSession()
  WorkerStub.latest.onmessage!({ data: { session } })
  expect(await pending).toBe(session)
  expect(WorkerStub.latest.terminate).toHaveBeenCalledOnce()
})

it.each(["onerror", "onmessageerror"] as const)(
  "maakt workerfout %s zichtbaar en stopt de worker",
  async (method) => {
    vi.stubGlobal("Worker", WorkerStub)
    const pending = new BrowserJsonDataFileGateway().importText(
      " ".repeat(backgroundImportBytes),
      "large.json",
    )
    const assertion = expect(pending).rejects.toThrow(
      "huidige gegevens zijn niet vervangen",
    )
    WorkerStub.latest[method]!()
    await assertion
    expect(WorkerStub.latest.terminate).toHaveBeenCalledOnce()
  },
)

it("bewaart de concrete validatiefout uit de worker", async () => {
  vi.stubGlobal("Worker", WorkerStub)
  const pending = new BrowserJsonDataFileGateway().importText(
    " ".repeat(backgroundImportBytes),
    "large.txt",
  )
  const assertion = expect(pending).rejects.toThrow(
    "Selecteer een .json-bestand.",
  )
  WorkerStub.latest.onmessage!({
    data: { error: "Selecteer een .json-bestand." },
  })
  await assertion
  expect(WorkerStub.latest.terminate).toHaveBeenCalledOnce()
})
