import { useState } from "react"
import type { Project, Topic } from "../domain/journal"

export function PortfolioRow({
  p,
  topics,
  chapter,
  busy,
  open,
}: {
  p: Project
  topics: readonly Topic[]
  chapter: string
  busy: boolean
  open: (topicId?: string) => void
}) {
  const [expanded, toggle] = useState(false)
  return (
    <div className="project-group">
      <div
        className="grid row"
        onDoubleClick={() => open()}
        onClick={(e) => {
          if (busy) return
          if (
            matchMedia("(pointer:coarse), (max-width:620px)").matches ||
            e.detail === 0
          )
            open()
          else if (e.detail === 1) toggle(!expanded)
        }}
      >
        <button
          className="code"
          disabled={busy}
          title="Open project"
          onClick={(e) => {
            e.stopPropagation()
            open()
          }}
        >
          {p.code}
        </button>
        <div className="project-cell">
          <button
            className="fold"
            aria-expanded={expanded}
            aria-label={"Topics van " + p.title}
            onDoubleClick={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation()
              toggle(!expanded)
            }}
          >
            {expanded ? "▾" : "▸"}
          </button>
          <button
            className="name"
            disabled={busy}
            title="Klik voor topics · Dubbelklik of Enter om te openen"
          >
            {p.title}
          </button>
        </div>
        <span>
          {chapter}
          {p.location && (
            <span className="mobile-location"> · {p.location}</span>
          )}
        </span>
        <span>{p.location ?? "—"}</span>
      </div>
      {expanded &&
        topics.map((t) => (
          <div key={t.id} className="grid topic-link">
            <button disabled={busy} onClick={() => open(t.id)}>
              <span>
                {t.pinned ? "◆ " : ""}
                {t.code}
              </span>{" "}
              {t.title}
            </button>
          </div>
        ))}
    </div>
  )
}
