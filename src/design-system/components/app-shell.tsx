import { jsonDataFileService } from "../../app/providers/data-file-services"
import { LoadingState } from "./feedback-state"
import { WorkspaceSlot } from "./workspace-slot"
import { Suspense, useEffect, useState } from "react"
import { Outlet, useLocation } from "react-router-dom"
import {
  restoreDataSession,
  type NormalizedDomainState,
} from "../../application/services"
import { useAppStore } from "../../app/state/app-store"
import { recordRecentWorkspaceLink } from "../../app/preferences/workspace-preferences"
import type { UUID } from "../../domain"
import { DataFilePanel } from "../../features/workbook/workbook-import-panel"
import { RecordInspectorController } from "../../features/record-inspector/record-inspector-controller"
import { useDialogFocusManagement } from "../patterns"
import { Button } from "./button"
import { AppHeader } from "./app-header"
import { MainNavigation } from "./main-navigation"
import "./shell.css"
import "./workspace-bar.css"
import "./module.css"

function workspaceLinkForPath(state: NormalizedDomainState, pathname: string) {
  const topicMatch = pathname.match(
    /^\/(projects|clusters)\/([^/]+)\/topics\/([^/]+)\/??$/,
  )
  if (topicMatch?.[1] && topicMatch[2] && topicMatch[3]) {
    const topic = state.indices.topicById.get(topicMatch[3] as UUID)
    if (topic)
      return {
        route: `/${topicMatch[1]}/${topicMatch[2]}/topics/${topic.id}`,
        label: `${topic.code} · ${topic.title}`,
        kind: "Topic" as const,
      }
  }
  const meetingMatch = pathname.match(/^\/meetings\/([^/]+)\/??$/)
  if (meetingMatch?.[1]) {
    const meeting = state.indices.meetingById.get(meetingMatch[1] as UUID)
    if (meeting)
      return {
        route: `/meetings/${meeting.id}`,
        label: meeting.title,
        kind: "Overleg" as const,
      }
  }
  const projectMatch = pathname.match(/^\/projects\/([^/]+)/)
  if (projectMatch?.[1]) {
    const project = state.indices.projectById.get(projectMatch[1] as UUID)
    if (project)
      return {
        route: `/projects/${project.id}`,
        label: `${project.code} · ${project.title}`,
        kind: "Project" as const,
      }
  }
  return undefined
}

export function AppShell() {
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
    if (link) recordRecentWorkspaceLink(link)
  }, [location.pathname, session])

  function openDataFile(create: boolean) {
    const store = useAppStore.getState()
    store.setPendingSession(
      create ? jsonDataFileService.createNewSession() : undefined,
    )
    store.setImportPanelOpen(true)
  }

  const actorId = recoveryCandidate?.records.config?.[0]?.currentActorId
  const recoveryActor = recoveryCandidate?.records.actors?.find(
    (actor) => actor.id === actorId && actor.active && actor.audit.active,
  )

  function restore() {
    if (!recoveryCandidate) return
    try {
      restoreSnapshot(recoveryCandidate, restoreDataSession(recoveryCandidate))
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
      <button className="skip-link" type="button" onClick={skipToContent}>
        Ga naar inhoud
      </button>
      {session ? (
        <>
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
        </>
      ) : (
        <main className="start-screen" id="main-content" tabIndex={-1}>
          <div className="start-screen__panel">
            <span className="start-screen__brand">OLV</span>
            <h1>Projectopvolging</h1>
            {persistenceError && <p role="alert">{persistenceError}</p>}
            {recoveryCandidate && (
              <div className="start-screen__recovery">
                <Button onClick={restore}>Sessie herstellen</Button>
                <p>
                  {recoveryCandidate.fileName} · bewaard om{" "}
                  {new Intl.DateTimeFormat("nl-BE", {
                    hour: "2-digit",
                    minute: "2-digit",
                  }).format(new Date(recoveryCandidate.savedAt))}
                </p>
                {recoveryActor && <p>Verder als {recoveryActor.displayName}</p>}
              </div>
            )}
            <div className="start-screen__actions">
              <Button
                variant={recoveryCandidate ? "secondary" : "primary"}
                onClick={() => openDataFile(false)}
              >
                JSON openen
              </Button>
              <Button variant="secondary" onClick={() => openDataFile(true)}>
                Nieuw
              </Button>
            </div>
          </div>
        </main>
      )}
      <DataFilePanel />
    </div>
  )
}
