import "@testing-library/jest-dom/vitest"
import { cleanup } from "@testing-library/react"
import { afterEach } from "vitest"
import { resetWorkspacePreferences } from "../app/preferences/workspace-preferences"
import { useAppStore } from "../app/state/app-store"

declare const jsdom: { window: Window }

if (typeof window !== "undefined") {
  // Node kan een eigen, onbeschikbare localStorage aanbieden. Gebruik de opslag van de testpagina.
  Object.defineProperty(window, "localStorage", {
    configurable: true,
    value: jsdom.window.localStorage,
  })
  HTMLElement.prototype.scrollIntoView = () => undefined
  Object.defineProperty(window, "scrollTo", {
    value: () => undefined,
    writable: true,
  })
}

afterEach(() => {
  cleanup()
  resetWorkspacePreferences()
  useAppStore.getState().reset()
  if (typeof window !== "undefined") window.location.hash = ""
})
