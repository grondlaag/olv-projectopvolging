import { rememberedActor } from "../../app/state/local-actor"
import { InspectorDock } from "./inspector-dock"
import { downloadRecoveryCopy } from "../../app/providers/session-persistence"
import { jsonDataFileService } from "../../app/providers/data-file-services"
import { LoadingState } from "./feedback-state"
import { WorkspaceSlot } from "./workspace-slot"
import { Suspense, useEffect, useState } from "react"
import { Outlet, useLocation, useNavigate } from "react-router-dom"
import { restoreDataSession } from "../../application/services"
import { useAppStore } from "../../app/state/app-store"
import { recordRecentWorkspaceLink } from "../../app/preferences/workspace-preferences"
import { workspaceLinkForPath } from "../../app/preferences/workspace-link"
import { DataFilePanel } from "../../features/workbook/workbook-import-panel"
import { RecordInspectorController } from "../../features/record-inspector/record-inspector-controller"
import { useDialogFocusManagement } from "../patterns"
import { Button } from "./button"
import { AppHeader } from "./app-header"
import { MainNavigation } from "./main-navigation"
import "./shell.css"
import "./workspace-bar.css"
import "./module.css"

export function AppShell() {
  const navigate = useNavigate()
  const [preview, setPreview] = useState(false)
  const [slot, setSlot] = useState<HTMLDivElement | null>(null)
  useDialogFocusManagement()
  const location = useLocation()
  const dirty = useAppStore((state) => state.dirty)
  const persistenceError = useAppStore((state) => state.persistenceError)
  const session = useAppStore((state) => state.session)
  const recoveryCandidate = useAppStore((state) => state.recoveryCandidate)
  const restoreSnapshot = useAppStore((state) => state.restoreSnapshot)

  useEffect(() => {
    function warnBeforeUnload(event: BeforeUnloadEvent) {
      if (!dirty) return
      event.preventDefault()
      event.returnValue = ""
    }
    window.addEventListener("beforeunload", warnBeforeUnload)
    return () => window.removeEventListener("beforeunload", warnBeforeUnload)
  }, [dirty])

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" })
  }, [location.pathname])

  useEffect(() => {
    if (!session) return
    const link = workspaceLinkForPath(session.state, location.pathname)
    if (link)
      recordRecentWorkspaceLink({
        ...link,
        dataSetId: session.state.records.config[0]?.dataSetId,
      })
  }, [location.pathname, session])

  function openDataFile(create: boolean) {
    const store = useAppStore.getState()
    store.setPendingSession(
      create ? jsonDataFileService.createNewSession() : undefined,
    )
    store.setImportPanelOpen(true)
  }

  const actorId = rememberedActor(
    recoveryCandidate?.records.config?.[0]?.dataSetId,
  )
  const recoveryActor = recoveryCandidate?.records.actors?.find(
    (actor) => actor.id === actorId && actor.active && actor.audit.active,
  )

  function restore() {
    if (!recoveryCandidate) return
    try {
      const recovered = restoreDataSession(recoveryCandidate)
      restoreSnapshot(recoveryCandidate, recovered)
      setPreview(false)
      if (
        /^\/(projects|meetings)\//.test(location.pathname) &&
        !workspaceLinkForPath(recovered.state, location.pathname)
      )
        navigate("/dashboard", { replace: true })
    } catch (error) {
      useAppStore.setState({
        persistenceError:
          error instanceof Error ? error.message : "Sessieherstel mislukt.",
      })
    }
  }

  function skipToContent() {
    document.getElementById("main-content")?.focus()
  }

  return (
    <div className="app-shell">
      {session ? (
        <>
          <button className="skip-link" type="button" onClick={skipToContent}>
            Ga naar inhoud
          </button>
          <AppHeader onSlot={setSlot} />
          {persistenceError && (
            <p className="session-recovery" role="alert">
              {persistenceError}
            </p>
          )}
          <div className="app-shell__body">
            <MainNavigation />
            <main className="app-shell__main" id="main-content" tabIndex={-1}>
              <WorkspaceSlot value={slot}>
                <Suspense fallback={<LoadingState label="Werkruimte laden…" />}>
                  <Outlet />
                </Suspense>
              </WorkspaceSlot>
            </main>
          </div>
          <RecordInspectorController />
          <InspectorDock key={session.state.records.config[0]?.dataSetId} />
        </>
      ) : (
        <main className="start-screen" id="main-content" tabIndex={-1}>
          <div className="start-screen__panel">
            {persistenceError && (
              <div role="alert">
                <p>
                  {persistenceError} Bewaar de ruwe herstelkopie vóór je
                  verdergaat.
                </p>
                <Button
                  variant="secondary"
                  onClick={() =>
                    void downloadRecoveryCopy().catch(() =>
                      useAppStore.setState({
                        persistenceError:
                          "De herstelkopie is niet toegankelijk.",
                      }),
                    )
                  }
                >
                  Herstelkopie downloaden
                </Button>
              </div>
            )}
            {preview && recoveryCandidate ? (
              <div className="start-screen__recovery">
                <h1>Sessie herstellen</h1>
                <strong>{recoveryCandidate.fileName}</strong>
                <p>
                  Lokaal bewaard ·{" "}
                  {new Date(recoveryCandidate.savedAt).toLocaleString("nl-BE")}
                </p>
                {recoveryActor && <p>Verder als {recoveryActor.displayName}</p>}
                {recoveryCandidate.dirty && (
                  <p>Bevat wijzigingen sinds de laatste download.</p>
                )}
                <div className="start-screen__actions">
                  <Button variant="secondary" onClick={() => setPreview(false)}>
                    Terug
                  </Button>
                  <Button onClick={restore}>Sessie herstellen</Button>
                </div>
              </div>
            ) : (
              <div className="start-screen__actions">
                <Button
                  variant={recoveryCandidate ? "secondary" : "primary"}
                  onClick={() => openDataFile(true)}
                >
                  Nieuw
                </Button>
                <Button
                  disabled={!recoveryCandidate}
                  variant={recoveryCandidate ? "primary" : "secondary"}
                  onClick={() => setPreview(true)}
                >
                  Herstellen
                </Button>
                <Button
                  aria-label="JSON openen"
                  variant="secondary"
                  onClick={() => openDataFile(false)}
                >
                  Openen
                </Button>
              </div>
            )}
          </div>
        </main>
      )}
      <DataFilePanel />
    </div>
  )
}
