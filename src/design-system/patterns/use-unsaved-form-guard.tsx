import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react"
import { createPortal } from "react-dom"
import { useBlocker } from "react-router-dom"
import { Button } from "../components/button"

type Pending = () => boolean
type Registry = Map<Pending, boolean>
const Guards = createContext<Registry | null>(null)

// React Router supports a single blocker. A workspace and its nested editors
// can both hold drafts, including while the inspector itself is inert.
export function FormGuardProvider({ children }: { children: ReactNode }) {
  const [registry] = useState<Registry>(() => new Map())
  return (
    <Guards.Provider value={registry}>
      {children}
      <NavigationGuard registry={registry} />
    </Guards.Provider>
  )
}

function NavigationGuard({ registry }: { registry: Registry }) {
  const active = () => Array.from(registry).filter(([pending]) => pending())
  const blocker = useBlocker(
    ({ currentLocation: a, nextLocation: b }) =>
      (a.pathname !== b.pathname || a.search !== b.search) &&
      active().length > 0,
  )
  if (blocker.state !== "blocked") return null
  return createPortal(
    <UnsavedChangesDialog
      journalDraft={active().every(([, draft]) => draft)}
      onContinue={() => blocker.reset()}
      onDiscard={() => blocker.proceed()}
    />,
    document.body,
  )
}

export function useUnsavedFormGuard(isDirty: boolean, journalDraft = false) {
  const registry = useContext(Guards)
  const [standalone] = useState<Registry>(() => new Map())
  const allowed = useRef(false)
  useLayoutEffect(() => {
    if (!isDirty) {
      allowed.current = false
      return
    }
    allowed.current = false
    const pending = () => !allowed.current
    const target = registry ?? standalone
    target.set(pending, journalDraft)
    function warn(event: BeforeUnloadEvent) {
      if (!pending()) return
      event.preventDefault()
      event.returnValue = ""
    }
    window.addEventListener("beforeunload", warn)
    return () => {
      target.delete(pending)
      window.removeEventListener("beforeunload", warn)
    }
  }, [registry, standalone, isDirty, journalDraft])
  const allowNextNavigation = useCallback(() => {
    allowed.current = true
  }, [])
  return { blocker: registry ? null : standalone, allowNextNavigation }
}

// A standalone editor (outside AppShell) can still guard its own route.
export function UnsavedFormDialog({ blocker }: { blocker: Registry | null }) {
  return blocker ? <NavigationGuard registry={blocker} /> : null
}

export function UnsavedChangesDialog({
  onContinue,
  onDiscard,
  journalDraft = false,
}: {
  journalDraft?: boolean
  onContinue: () => void
  onDiscard: () => void
}) {
  return (
    <div className="form-guard__backdrop">
      <section
        className="form-guard"
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault()
            e.stopPropagation()
            onContinue()
          }
        }}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="form-guard-title"
        aria-describedby="form-guard-description"
      >
        <span>{journalDraft ? "Kladversie" : "Niet-bewaarde invoer"}</span>
        <h2 id="form-guard-title">
          {journalDraft
            ? "Je bijdrage is nog niet verzonden"
            : "Deze wijzigingen zijn nog niet toegepast"}
        </h2>
        <p id="form-guard-description">
          {journalDraft
            ? "Je klad blijft bij het agendapunt. Pas na verzending verschijnt je bijdrage in het verslag en het JSON-bestand."
            : "Bij het verlaten van een formulier gaat de niet-bewaarde invoer verloren. Eerder bewaarde wijzigingen blijven in de sessie."}
        </p>
        <footer>
          <Button variant="tertiary" onClick={onContinue}>
            Verder bewerken
          </Button>
          <Button variant="secondary" onClick={onDiscard}>
            {journalDraft ? "Verder zonder verzenden" : "Invoer verwerpen"}
          </Button>
        </footer>
      </section>
    </div>
  )
}
