import { useState, type ChangeEvent } from "react"
import { useNavigate } from "react-router-dom"
import { jsonDataFileService } from "../../app/providers/data-file-services"
import { useAppStore } from "../../app/state/app-store"
import {
  loadSessionBeforeReplacement,
  preserveSessionBeforeReplacement,
} from "../../app/providers/session-persistence"
import { inbox } from "../../application/services/meeting-workflow"
import {
  ProjectManagementService,
  SettingsManagementService,
  restoreDataSession,
} from "../../application/services"
import type { DataValidationLevel } from "../../application/services"
import {
  Badge,
  Button,
  ErrorState,
  LoadingState,
} from "../../design-system/components"
import { useEscapeKey } from "../../design-system/patterns"
import "./workbook-import-panel.css"

const levelTone: Record<DataValidationLevel, "danger" | "warning" | "info"> = {
  Blocking: "danger",
  Warning: "warning",
  Info: "info",
}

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
  const [chapter, setChapter] = useState("H2")
  const [selectedActor, setSelectedActor] = useState("")
  const pendingSession = useAppStore((state) => state.pendingSession)
  const setOpen = useAppStore((state) => state.setImportPanelOpen)
  const setPendingSession = useAppStore((state) => state.setPendingSession)
  const confirmPendingSession = useAppStore(
    (state) => state.confirmPendingSession,
  )
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()

  useEscapeKey(close, open)
  function close() {
    if (busy) return
    setTitle("")
    setChapter("H2")
    setAuthor("")
    setSelectedActor("")
    setPendingSession(undefined)
    setError(undefined)
    setOpen(false)
  }

  if (!open) return null

  async function importFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    setSelectedActor("")
    setBusy(true)
    setError(undefined)
    setPendingSession(undefined)
    try {
      setPendingSession(await jsonDataFileService.importFile(file))
    } catch (cause) {
      setError(userImportError(cause))
    } finally {
      setBusy(false)
      event.target.value = ""
    }
  }

  function startNewDataSet() {
    setError(undefined)
    setPendingSession(jsonDataFileService.createNewSession())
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
    if (!pendingSession || pendingSession.hasBlockingIssues) return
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
        state = settings.updateGeneral(created.state, {
          defaultCurrency: "EUR",
          currentActorId: created.record.id,
        }).state
      }
      const selected = state.records.actors.find(
        (a) => a.id === selectedActor && a.active && a.audit.active,
      )
      if (selected && pendingSession.origin !== "new")
        state = settings.updateGeneral(state, {
          defaultCurrency: state.records.config[0]?.defaultCurrency ?? "EUR",
          currentActorId: selected.id,
        }).state
      if (mode === "project") {
        const target = state.records.chapters.find((c) => c.code === chapter)
        if (!target || !title.trim())
          throw Error("Vul een projectnaam in en kies een hoofdstuk.")
        const created = new ProjectManagementService().createProject(state, {
          chapterId: target.id,
          code: "P-001",
          description: "",
          title: title.trim(),
          status: "Voorbereiding",
          phase: "Algemeen",
        })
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
    try {
      const current = useAppStore.getState()
      if (current.session)
        await preserveSessionBeforeReplacement(
          current.session,
          current.dirty,
          current.lastSavedAt,
        )
      else if (current.recoveryCandidate) {
        const snapshot = current.recoveryCandidate
        await preserveSessionBeforeReplacement(
          restoreDataSession(snapshot),
          snapshot.dirty,
          snapshot.version === 1 ? snapshot.lastExportAt : snapshot.lastSavedAt,
        )
      }
      await navigate(route, {
        flushSync: true,
        state: { focusContribution: mode !== "empty" },
      })
      setPendingSession({ ...pendingSession, state })
      confirmPendingSession()
      if (state !== pendingSession.state) useAppStore.getState().setDirty(true)
      setTitle("")
      setAuthor("")
      setChapter("H2")
      setSelectedActor("")
    } catch {
      setError(
        "De huidige sessie kon niet als herstelpunt worden bewaard. Download eerst een JSON-back-up; de actieve gegevensset is niet vervangen.",
      )
    } finally {
      setBusy(false)
    }
  }

  async function recoverPrevious() {
    setSelectedActor("")
    setBusy(true)
    setError(undefined)
    try {
      const snapshot = await loadSessionBeforeReplacement()
      if (!snapshot)
        setError("Er is geen herstelpunt van vóór een import beschikbaar.")
      else setPendingSession(restoreDataSession(snapshot))
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Herstelpunt openen mislukt.",
      )
    } finally {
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
            P-001 · Hoofdstuk
            <select
              value={chapter}
              onChange={(event) => setChapter(event.target.value)}
            >
              {pendingSession.state.records.chapters.map((c) => (
                <option key={c.id} value={c.code}>
                  {c.title}
                </option>
              ))}
            </select>
          </label>
          <label>
            Je naam (optioneel)
            <input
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
  const actors =
    pendingSession?.state.records.actors.filter(
      (a) => a.active && a.audit.active,
    ) ?? []
  const currentActor = actors.find(
    (a) => a.id === pendingSession?.state.records.config[0]?.currentActorId,
  )
  const issueCounts = new Map<DataValidationLevel, number>()
  for (const issue of pendingSession?.issues ?? []) {
    issueCounts.set(issue.level, (issueCounts.get(issue.level) ?? 0) + 1)
  }
  const recordCount = pendingSession
    ? Object.values(pendingSession.state.records).reduce(
        (total, collection) => total + collection.length,
        0,
      )
    : 0

  return (
    <div className="workbook-panel__backdrop">
      <section
        className="workbook-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="data-file-panel-title"
      >
        <header className="workbook-panel__header">
          <div>
            <p>Lokale gegevensbron</p>
            <h2 id="data-file-panel-title">JSON-gegevensbestand</h2>
          </div>
          <Button variant="tertiary" onClick={close} aria-label="Sluiten">
            Sluiten
          </Button>
        </header>

        <div className="workbook-panel__intro">
          <p>
            Open een eerder opgeslagen OLV-gegevensbestand of start een nieuwe
            lege gegevensset. Alles blijft uitsluitend in deze browser.
          </p>
          {warning}
          <div className="workbook-panel__actions">
            <label className="workbook-panel__file">
              JSON-bestand kiezen
              <input
                type="file"
                disabled={busy}
                accept=".json,application/json"
                onChange={(event) => void importFile(event)}
              />
            </label>
            <Button
              variant="secondary"
              disabled={busy}
              onClick={startNewDataSet}
            >
              Nieuwe gegevensset
            </Button>
            <Button
              variant="tertiary"
              disabled={busy}
              onClick={() => void recoverPrevious()}
            >
              Herstelpunt vóór import
            </Button>
          </div>
        </div>

        {busy ? <LoadingState label="JSON lokaal controleren…" /> : null}
        {error ? <ErrorState description={error} /> : null}

        {pendingSession ? (
          <div className="workbook-panel__report">
            {actors.length > 0 && !pendingSession.hasBlockingIssues && (
              <label>
                Werken als{" "}
                <select
                  value={selectedActor || currentActor?.id || ""}
                  onChange={(e) => setSelectedActor(e.target.value)}
                >
                  {!currentActor && <option value="">Later kiezen</option>}
                  {actors.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.displayName}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className="workbook-panel__report-heading">
              <div>
                <p>Gegevenscontrole</p>
                <h3>{pendingSession.fileName}</h3>
              </div>
              <span>
                Schema {pendingSession.schemaVersion} · {recordCount} records
              </span>
            </div>
            <div className="workbook-panel__badges">
              {(["Blocking", "Warning", "Info"] as const).map((level) => (
                <Badge tone={levelTone[level]} key={level}>
                  {level}: {issueCounts.get(level) ?? 0}
                </Badge>
              ))}
            </div>
            <ul className="workbook-panel__issues">
              {pendingSession.issues.slice(0, 12).map((issue, index) => (
                <li key={`${issue.code}-${index}`}>
                  <Badge tone={levelTone[issue.level]}>{issue.level}</Badge>
                  <span>{issue.message}</span>
                </li>
              ))}
            </ul>
            {!pendingSession.issues.length ? (
              <p className="workbook-panel__valid">
                Geen problemen gevonden. Het bestand kan veilig worden geopend.
              </p>
            ) : null}
            <footer className="workbook-panel__footer">
              <span>
                {pendingSession.hasBlockingIssues
                  ? "Los de blokkerende gegevensfouten op vóór het openen."
                  : "Na bevestiging wordt dit de actieve lokale sessie."}
              </span>
              <Button
                disabled={busy || pendingSession.hasBlockingIssues}
                onClick={() => void confirm()}
              >
                Bestand openen
              </Button>
            </footer>
          </div>
        ) : null}
      </section>
    </div>
  )
}
