import { InspectorDismiss } from "../../design-system/components/inspector-dismiss"
import { useAppStore } from "../../app/state/app-store"
import { useState } from "react"
import { Link, useSearchParams } from "react-router-dom"
import { EvidenceForm } from "./evidence-form"
import { Button } from "../../design-system/components"
import { useEscapeKey } from "../../design-system/patterns"
import type { UUID } from "../../domain"
import { MarkdownContent } from "../journal/markdown-content"
import "../projects/project-inspector.css"

export function EvidenceInspector({
  evidenceId,
  projectId,
  onClose,
}: {
  evidenceId?: UUID
  projectId?: UUID
  onClose: () => void
}) {
  const [editing, setEditing] = useState(false)
  const [parameters, setParameters] = useSearchParams()
  const records = useAppStore((store) => store.session!.state.records.evidence)
  const evidence = useAppStore((store) =>
    store.session?.state.records.evidence.find(
      (item) => item.id === evidenceId,
    ),
  )
  useEscapeKey(onClose)
  if (!evidence && !projectId) return null
  function saved(id: UUID) {
    setEditing(false)
    const next = new URLSearchParams(parameters)
    next.set("record", `evidence:${id}`)
    if (id !== evidenceId) setParameters(next, { replace: true })
  }
  if (!evidence && projectId)
    return (
      <aside
        className="project-inspector record-inspector"
        role="dialog"
        aria-modal="false"
        aria-label="Bestandsverwijzing toevoegen"
      >
        <header className="project-inspector__header">
          <h2>Bestandsverwijzing toevoegen</h2>
          <InspectorDismiss onClick={onClose} />
        </header>
        <EvidenceForm
          objectType="Project"
          objectId={projectId}
          onClose={onClose}
          onSaved={saved}
        />
      </aside>
    )
  if (!evidence) return null
  const external = /^https?:\/\//i.test(evidence.urlOrReference ?? "")
  return (
    <aside
      className="project-inspector record-inspector"
      role="dialog"
      aria-modal="false"
      aria-labelledby="evidence-inspector-title"
    >
      <header className="project-inspector__header">
        <div>
          <span>Bewijs en bestanden</span>
          <h2 id="evidence-inspector-title">{evidence.title}</h2>
        </div>
        <InspectorDismiss onClick={onClose} />
      </header>
      {editing ? (
        <EvidenceForm
          objectType={evidence.objectType}
          objectId={evidence.objectId}
          previous={evidence}
          onSaved={saved}
          onClose={() => setEditing(false)}
        />
      ) : (
        <>
          <div className="project-inspector__form">
            <p>
              {evidence.type} ·{" "}
              {evidence.date ?? evidence.audit.createdAt.slice(0, 10)}
            </p>
            {evidence.description ? (
              <MarkdownContent>{evidence.description}</MarkdownContent>
            ) : null}
            {external ? (
              <a
                href={evidence.urlOrReference}
                target="_blank"
                rel="noreferrer"
              >
                Extern bestand openen
              </a>
            ) : evidence.urlOrReference ? (
              <>
                <p>Bestandsverwijzing: {evidence.urlOrReference}</p>
                <p>
                  Open dit pad in je bestandsbeheer. De browser bewaart het
                  bestand zelf niet.
                </p>
              </>
            ) : (
              <p>Er is nog geen bestandslink of pad gekoppeld.</p>
            )}
            <Button onClick={() => setEditing(true)}>
              Nieuwe versie of correctie
            </Button>
            {records
              .filter(
                (item) =>
                  item.objectType === "Evidence" &&
                  item.objectId === evidence.id &&
                  item.type === "Bestandsversie" &&
                  item.urlOrReference?.startsWith("#/"),
              )
              .map((item) => (
                <p key={item.id}>
                  <Link to={item.urlOrReference?.slice(1) ?? "/dashboard"}>
                    {item.title}
                  </Link>
                </p>
              ))}
            {evidence.objectType === "Project" ? (
              <Link to={`/projects/${evidence.objectId}`}>
                Open bronproject
              </Link>
            ) : null}
          </div>
        </>
      )}
    </aside>
  )
}
