import { rememberedActor } from "../../app/state/local-actor"
import { InspectorDock } from "./inspector-dock"
import {
  downloadRecoveryCopy,
  forgetSession,
  resumeSession,
  sessionSnapshotRepository as repo,
} from "../../app/providers/session-persistence"
import { jsonDataFileService } from "../../app/providers/data-file-services"
import { LoadingState } from "./feedback-state"
import { WorkspaceSlot } from "./workspace-slot"
import { Suspense, useEffect, useState } from "react"
import { Outlet, useLocation, useNavigate } from "react-router-dom"
import { WriterConflict } from "../../app/providers/writer-lock"
import { useAppStore } from "../../app/state/app-store"
import { recordRecentWorkspaceLink } from "../../app/preferences/workspace-preferences"
import { workspaceLinkForPath } from "../../app/preferences/workspace-link"
import { DataFilePanel } from "../../features/workbook/workbook-import-panel"
import { RecordInspectorController } from "../../features/record-inspector/record-inspector-controller"
import { FormGuardProvider, useDialogFocusManagement } from "../patterns"
import { Button } from "./button"
import { AppHeader } from "./app-header"
import { MainNavigation } from "./main-navigation"
import "./shell.css"
import "./workspace-bar.css"
import "./module.css"

export function AppShell() {
  const navigate = useNavigate()
  const [preview, setPreview] = useState(false)
  const [toggleSlot, setToggleSlot] = useState<HTMLSpanElement | null>(null)
  const [slot, setSlot] = useState<HTMLDivElement | null>(null)
  useDialogFocusManagement()
  const location = useLocation()

  const persistenceError = useAppStore((state) => state.persistenceError)
  const session = useAppStore((state) => state.session)
  const recoveryCandidate = useAppStore((state) => state.recoveryCandidate)
  const [copies, setCopies] = useState<Awaited<ReturnType<typeof repo.list>>>(
    [],
  )
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<Error>()
  const selected = recoveryCandidate?.records.config[0]?.dataSetId

  useEffect(() => {
    function warnBeforeUnload(event: BeforeUnloadEvent) {
      const { dirty, localState } = useAppStore.getState()
      if (!dirty && localState !== "pending" && localState !== "failed") return
      event.preventDefault()
      event.returnValue = ""
    }
    window.addEventListener("beforeunload", warnBeforeUnload)
    return () => window.removeEventListener("beforeunload", warnBeforeUnload)
  }, [])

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

  async function recover(
    action: "list" | "select" | "restore" | "remove",
    id: string | undefined = selected,
  ) {
    if (!recoveryCandidate || !id || busy) return
    if (
      action === "remove" &&
      !window.confirm(
        "Deze lokale herstelkopie en de bijbehorende kladversies verwijderen? Dit kan niet ongedaan worden gemaakt. Je gedownloade bestanden blijven bestaan.",
      )
    )
      return
    setProblem(undefined)
    setBusy(true)
    setPreview(true)
    try {
      if (action === "restore") {
        const recovered = await resumeSession(recoveryCandidate)
        setPreview(false)
        if (
          /^\/(projects|meetings)\//.test(location.pathname) &&
          !workspaceLinkForPath(recovered.state, location.pathname)
        )
          navigate("/dashboard", { replace: true })
        return
      }
      if (action === "remove")
        await forgetSession(id, recoveryCandidate.savedAt)
      const list = await repo.list()
      setCopies(list)
      const target = action === "remove" ? list[0]?.id : id
      const snapshot = target ? await repo.forDataset(target) : undefined
      if (!snapshot && action !== "remove")
        throw Error(
          "Deze kopie is niet meer beschikbaar. Herlaad om de andere bestanden te zien.",
        )
      useAppStore.setState({ recoveryCandidate: snapshot })
      setPreview(!!snapshot)
    } catch (error) {
      setProblem(
        error instanceof Error ? error : Error("Sessieherstel mislukt."),
      )
    } finally {
      setBusy(false)
    }
  }

  function skipToContent() {
    document.getElementById("main-content")?.focus()
  }

  return (
    <FormGuardProvider>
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
                <Button
                  variant="secondary"
                  onClick={() =>
                    useAppStore.setState({ session: { ...session } })
                  }
                >
                  Opnieuw proberen
                </Button>
              </p>
            )}
            <div className="app-shell__body">
              <MainNavigation onDockSlot={setToggleSlot} />
              <main className="app-shell__main" id="main-content" tabIndex={-1}>
                <WorkspaceSlot value={slot}>
                  <Suspense
                    fallback={<LoadingState label="Werkruimte laden…" />}
                  >
                    <Outlet />
                  </Suspense>
                </WorkspaceSlot>
              </main>
            </div>
            <RecordInspectorController />
            <InspectorDock
              slot={toggleSlot}
              key={session.state.records.config[0]?.dataSetId}
            />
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
                  {copies.length > 1 ? (
                    <select
                      aria-label="Lokaal bestand"
                      disabled={busy}
                      value={selected}
                      onChange={(e) => void recover("select", e.target.value)}
                    >
                      {copies.map((copy) => (
                        <option key={copy.id} value={copy.id}>
                          {copy.label} · {copy.fileName} ·{" "}
                          {new Date(copy.savedAt).toLocaleString("nl-BE")}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <strong>{recoveryCandidate.fileName}</strong>
                  )}
                  <p>
                    Lokaal bewaard ·{" "}
                    {new Date(recoveryCandidate.savedAt).toLocaleString(
                      "nl-BE",
                    )}
                  </p>
                  {recoveryActor && (
                    <p>Verder als {recoveryActor.displayName}</p>
                  )}
                  {recoveryCandidate.dirty && (
                    <p>Bevat wijzigingen sinds de laatste download.</p>
                  )}
                  {problem && <p role="alert">{problem.message}</p>}
                  <div className="start-screen__actions">
                    <Button
                      variant="secondary"
                      disabled={busy}
                      onClick={() => setPreview(false)}
                    >
                      Terug
                    </Button>
                    <Button
                      disabled={busy}
                      onClick={() => void recover("restore")}
                    >
                      {problem instanceof WriterConflict
                        ? "Bewerking overnemen"
                        : "Sessie herstellen"}
                    </Button>
                  </div>
                  <Button
                    variant="tertiary"
                    disabled={busy}
                    onClick={() => void recover("remove")}
                  >
                    Lokale kopie verwijderen
                  </Button>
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
                    onClick={() => void recover("list")}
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
    </FormGuardProvider>
  )
}
