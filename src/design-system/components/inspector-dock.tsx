import { useEffect, useRef, useState } from "react"
import "./inspector-dock.css"

const key = "olv.inspector.width"
function width(value: number) {
  return Math.max(310, Math.min(620, value))
}
function readWidth() {
  try {
    return width(Number(localStorage.getItem(key)) || 340)
  } catch {
    return 340
  }
}
export function InspectorDock() {
  const bar = useRef<HTMLDivElement>(null)
  const [size, resize] = useState(readWidth)
  const [pinned, pin] = useState(false)
  const [collapsed, collapse] = useState(false)
  const [full, expand] = useState(false)
  const [panels, setPanels] = useState<HTMLElement[]>([])
  const [active, select] = useState<HTMLElement>()
  useEffect(() => {
    const shell = bar.current?.closest(".app-shell")
    if (!shell) return
    let previous: HTMLElement[] = []
    function sync() {
      const list = Array.from(
        shell!.querySelectorAll<HTMLElement>(".record-inspector"),
      )
      if (
        list.length === previous.length &&
        list.every((p, i) => previous[i] === p)
      )
        return
      const added = list.filter((p) => !previous.includes(p))
      previous = list
      setPanels(list)
      select(
        (old) =>
          added.at(-1) ?? (old && list.includes(old) ? old : list.at(-1)),
      )
      if (!list.length && !pinned) collapse(false)
      if (!list.length) expand(false)
    }
    const observer = new MutationObserver(sync)
    observer.observe(shell, { childList: true, subtree: true })
    sync()
    return () => observer.disconnect()
  }, [pinned])
  const visible = !!active || pinned
  useEffect(() => {
    const shell = bar.current?.closest<HTMLElement>(".app-shell")
    if (!shell) return
    shell.style.setProperty("--dock-size", size + "px")
    shell.dataset.dock = visible
      ? collapsed
        ? "closed"
        : full
          ? "full"
          : "open"
      : "off"
    for (const p of panels) {
      p.setAttribute("data-current", String(p === active))
      p.toggleAttribute("inert", collapsed || p !== active)
    }
    return () => {
      delete shell.dataset.dock
      for (const p of panels) {
        p.removeAttribute("inert")
        p.removeAttribute("data-current")
      }
    }
  }, [size, visible, collapsed, full, active, panels])
  useEffect(() => {
    try {
      localStorage.setItem(key, String(size))
    } catch {
      /* Session only */
    }
  }, [size])
  return (
    <div ref={bar} className="dock-controls" hidden={!visible}>
      {!collapsed && (
        <div
          className="dock-grip"
          role="separator"
          aria-label="Paneelbreedte"
          aria-orientation="vertical"
          aria-valuenow={size}
          aria-valuemin={310}
          aria-valuemax={620}
          tabIndex={0}
          onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId))
              resize(width(Math.round(window.innerWidth - e.clientX)))
          }}
          onDoubleClick={() => resize(340)}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
              e.preventDefault()
              resize(width(size + (e.key === "ArrowLeft" ? 20 : -20)))
            }
          }}
        />
      )}
      {panels.length > 1 && !collapsed ? (
        <select
          aria-label="Open panelen"
          value={active ? panels.indexOf(active) : 0}
          onChange={(e) => select(panels[Number(e.target.value)])}
        >
          {panels.map((p, i) => (
            <option key={i} value={i}>
              {p.getAttribute("aria-label") ||
                p.querySelector("h2,strong")?.textContent ||
                "Paneel " + (i + 1)}
            </option>
          ))}
        </select>
      ) : (
        <strong>Eigenschappen</strong>
      )}
      {!collapsed && (
        <>
          <button
            className="dock-pin"
            data-empty={!active}
            title={
              pinned
                ? "Paneel losmaken"
                : "Ruimte voor eigenschappen vrijhouden"
            }
            aria-pressed={pinned}
            onClick={() => pin(!pinned)}
          >
            <svg
              aria-hidden="true"
              width="13"
              height="13"
              viewBox="0 0 16 16"
              fill={pinned ? "currentColor" : "none"}
              stroke="currentColor"
              strokeWidth="1.4"
            >
              <path d="M5 1h6l-1 5 3 3H3l3-3zM8 9v6" />
            </svg>{" "}
            {pinned ? "Losmaken" : "Vastzetten"}
          </button>
          <button className="dock-expand" onClick={() => expand(!full)}>
            {full ? "Kleiner" : "Groter"}
          </button>
        </>
      )}
      <button
        title={
          collapsed
            ? "Eigenschappen tonen"
            : "Inklappen met behoud van selectie"
        }
        aria-expanded={!collapsed}
        aria-label={
          collapsed ? "Eigenschappen tonen" : "Eigenschappen inklappen"
        }
        onClick={() => collapse(!collapsed)}
      >
        <span aria-hidden="true">{collapsed ? "‹" : "›"}</span>{" "}
        {collapsed ? "Open" : "Inklappen"}
      </button>
      {!active && pinned && !collapsed && (
        <div className="dock-empty">
          Selecteer een item om de eigenschappen te bekijken.
        </div>
      )}
    </div>
  )
}
