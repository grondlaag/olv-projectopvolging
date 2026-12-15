import { personalSession } from "../../app/state/local-actor"
import { withSessionActor } from "../../application/services/session-actor"
import { useLayoutEffect, useRef, useState, type ChangeEvent } from "react"
import { useNavigate } from "react-router-dom"
import { jsonDataFileService } from "../../app/providers/data-file-services"
import { useAppStore } from "../../app/state/app-store"
import { WriterConflict } from "../../app/providers/writer-lock"
import { prepareReplacement } from "../../app/providers/session-persistence"
import {
  inbox,
  ensureInboxChapter,
} from "../../application/services/meeting-workflow"
import {
  ProjectManagementService,
  SettingsManagementService,
  restoreDataSession,
} from "../../application/services"
import {
  Button,
  ErrorState,
  LoadingState,
} from "../../design-system/components"
import { useEscapeKey } from "../../design-system/patterns"
import "./workbook-import-panel.css"

function userImportError(cause: unknown): string {
  if (
    cause instanceof Error &&
    cause.message === "Selecteer een .json-bestand."
  ) {
    return cause.message
  }
  return "Het JSON-bestand kon niet lokaal worden gelezen. Controleer het bestand en probeer opnieuw."
}

export function DataFilePanel() {
  const navigate = useNavigate()
  const open = useAppStore((state) => state.importPanelOpen)
  const dirty = useAppStore((state) =>
    state.session ? state.dirty : state.recoveryCandidate?.dirty,
  )
  const recovery = useAppStore((state) => state.recoveryCandidate)
  const [title, setTitle] = useState("")
  const [author, setAuthor] = useState("")
  const picker = useRef<HTMLInputElement>(null)
  const pendingSession = useAppStore((state) => state.pendingSession)
  const setOpen = useAppStore((state) => state.setImportPanelOpen)
  const setPendingSession = useAppStore((state) => state.setPendingSession)
  const confirmPendingSession = useAppStore(
    (state) => state.confirmPendingSession,
  )
  const [reading, setReading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()

  useEscapeKey(close, open)
  function close() {
    if (busy) return
    setTitle("")
    setAuthor("")
    setPendingSession(undefined)
    setError(undefined)
    setOpen(false)
  }

  const choosing = open && !pendingSession && !reading && !busy && !error
  useLayoutEffect(() => {
    if (!choosing) return
    const input = picker.current
    if (!input) return
    const cancel = () => setOpen(false)
    input.addEventListener("cancel", cancel)
    input.click()
    return () => input.removeEventListener("cancel", cancel)
  }, [choosing, setOpen])
  if (!open || reading) return null

  async function importFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    setReading(true)
    setError(undefined)
    setPendingSession(undefined)
    try {
      setPendingSession(
        personalSession(await jsonDataFileService.importFile(file)),
      )
    } catch (cause) {
      setError(userImportError(cause))
    } finally {
      setReading(false)
      event.target.value = ""
    }
  }

  function downloadPrevious() {
    try {
      const current = useAppStore.getState()
      const previous =
        current.session ?? (recovery && restoreDataSession(recovery))
      if (previous)
        jsonDataFileService.exportAndDownload(
          previous.state,
          previous.preservation,
        )
    } catch {
      setError("Download mislukt. Ga terug en herstel de vorige sessie.")
    }
  }
  async function confirm(mode: "empty" | "project" | "note" = "empty") {
    if (busy || !pendingSession || pendingSession.hasBlockingIssues) return
    setBusy(true)
    setError(undefined)
    let state = pendingSession.state
    let route = pendingSession.origin === "new" ? "/settings" : "/dashboard"
    try {
      const settings = new SettingsManagementService()
      if (pendingSession.origin === "new" && author.trim()) {
        const created = settings.createActor(state, {
          type: "Intern",
          active: true,
          displayName: author,
        })
        state = withSessionActor(created.state, created.record.id)
      }
      if (mode === "project") {
        if (!title.trim()) throw Error("Vul een projectnaam in.")
        const target = ensureInboxChapter(state)
        const created = new ProjectManagementService().createProject(
          target.state,
          {
            chapterId: target.chapter.id,
            code: "P-001",
            description: "",
            title: title.trim(),
            status: "Voorbereiding",
            phase: "Algemeen",
          },
        )
        state = created.state
        route = "/projects/" + created.record.id
      } else if (mode === "note") {
        const result = inbox(state)
        state = result.state
        route = "/projects/" + result.project.id
      }
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Controleer de gegevens.",
      )
      setBusy(false)
      return
    }
    const startHash = window.location.hash
    let prepared: Awaited<ReturnType<typeof prepareReplacement>>
    try {
      prepared = await prepareReplacement(
        state.records.config[0]!.dataSetId,
        pendingSession.origin === "import",
      )
      if (!prepared) return
      // Lock acquisition and the recovery check are asynchronous. A newer
      // hash navigation takes precedence over the default landing page.
      if (window.location.hash === startHash && startHash !== "#" + route)
        await navigate(route, {
          flushSync: true,
          state: { focusContribution: mode !== "empty" },
        })
      setPendingSession({ ...pendingSession, state })
      prepared.writer.activate()
      confirmPendingSession(prepared.drafts)
      setTitle("")
      setAuthor("")
    } catch (e) {
      setError(
        e instanceof WriterConflict
          ? useAppStore.getState().session
            ? e.message
            : "Dit bestand is open in een ander tabblad. Kies Annuleren en daarna Herstellen om de laatste lokale versie over te nemen zodra dat tabblad gesloten is."
          : "De huidige sessie kon niet als herstelpunt worden bewaard. Download eerst een JSON-back-up. De actieve gegevensset is niet vervangen.",
      )
    } finally {
      prepared?.writer.cancel()
      setBusy(false)
    }
  }

  const warning = dirty && (
    <div className="workbook-panel__warning" role="status">
      Er zijn nog wijzigingen sinds de laatste download. Bij doorgaan bewaren we
      de vorige sessie als herstelpunt.{" "}
      <Button variant="secondary" disabled={busy} onClick={downloadPrevious}>
        Vorige sessie downloaden
      </Button>
    </div>
  )
  if (pendingSession?.origin === "new")
    return (
      <div className="workbook-panel__backdrop">
        <form
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-title"
          className="new-file"
          onSubmit={(event) => {
            event.preventDefault()
            void confirm("project")
          }}
        >
          <h2 id="new-title">Nieuw gegevensbestand</h2>
          {warning}
          <label>
            Projectnaam
            <input
              required
              autoFocus
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Bijvoorbeeld A51 – Deuren"
            />
          </label>
          <label>
            Je naam (optioneel)
            <input
              autoComplete="off"
              value={author}
              onChange={(event) => setAuthor(event.target.value)}
            />
          </label>
          {error && <p role="alert">{error}</p>}
          <Button disabled={busy} type="submit">
            Project aanmaken
          </Button>
          <Button
            disabled={busy}
            variant="secondary"
            onClick={() => void confirm("note")}
          >
            Eerst een losse notitie
          </Button>
          <Button
            disabled={busy}
            variant="tertiary"
            onClick={() => void confirm()}
          >
            Leeg starten in Instellingen
          </Button>
          <Button disabled={busy} variant="tertiary" onClick={close}>
            Terug
          </Button>
        </form>
      </div>
    )
  if (choosing)
    return (
      <input
        ref={picker}
        hidden
        type="file"
        accept=".json,application/json"
        onChange={(event) => void importFile(event)}
      />
    )
  const actors =
    pendingSession?.state.records.actors.filter(
      (a) => a.active && a.audit.active,
    ) ?? []
  const currentActor = actors.find(
    (a) => a.id === pendingSession?.state.records.config[0]?.currentActorId,
  )
  const blocked = pendingSession?.hasBlockingIssues
  const issues = pendingSession?.issues.filter((i) => i.level !== "Info") ?? []
  return (
    <div className="workbook-panel__backdrop">
      <section
        role="dialog"
        aria-modal="true"
        aria-label="JSON-gegevensbestand"
        tabIndex={-1}
        className="new-file file-review"
      >
        <h2>
          {pendingSession?.origin === "recovery"
            ? "Herstelpunt openen"
            : "Bestand openen"}
        </h2>
        {busy && <LoadingState label="Bestand verwerken…" />}
        {error && <ErrorState description={error} />}
        {pendingSession && (
          <>
            <strong>{pendingSession.fileName}</strong>
            {pendingSession.state.records.config[0]?.workspace?.name && (
              <span>
                {pendingSession.state.records.config[0].workspace.name}
              </span>
            )}
            <div className="file-check">
              <span>Gegevenscontrole</span>{" "}
              <span>
                {blocked ? "Bestand niet geldig" : "Geen blokkerende fouten"}
              </span>
            </div>
            {issues.length > 0 && (
              <ul>
                {issues.slice(0, 12).map((i, index) => (
                  <li key={index}>{i.message}</li>
                ))}
              </ul>
            )}
            {!blocked && actors.length > 0 && (
              <label>
                Werken als
                <select
                  value={currentActor?.id ?? ""}
                  onChange={(e) =>
                    setPendingSession({
                      ...pendingSession,
                      state: withSessionActor(
                        pendingSession.state,
                        e.target.value,
                      ),
                    })
                  }
                >
                  <option value="">Later kiezen</option>
                  {actors.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.displayName}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </>
        )}
        {pendingSession && recovery && (
          <div className="workbook-panel__warning" role="status">
            Je kunt de vorige lokale sessie <strong>{recovery.fileName}</strong>{" "}
            nog herstellen. Kies Annuleren en daarna Herstellen om daarin verder
            te werken.
          </div>
        )}
        {warning}
        {pendingSession && !blocked ? (
          <Button disabled={busy} onClick={() => void confirm()}>
            Bestand openen
          </Button>
        ) : (
          <Button
            disabled={busy}
            onClick={() => {
              setPendingSession(undefined)
              setError(undefined)
            }}
          >
            Ander bestand kiezen
          </Button>
        )}
        <Button variant="secondary" disabled={busy} onClick={close}>
          Annuleren
        </Button>
      </section>
    </div>
  )
}
