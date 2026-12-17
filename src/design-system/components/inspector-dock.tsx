import { PanelIcon } from "./panel-icon"
import { createPortal } from "react-dom"
import { useLayoutEffect, useEffect, useRef, useState } from "react"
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
function readPin() {
  try {
    return sessionStorage.getItem("olv.inspector.pin") === "true"
  } catch {
    return false
  }
}
export function InspectorDock({ slot }: { slot: HTMLSpanElement | null }) {
  const bar = useRef<HTMLDivElement>(null)
  const [size, resize] = useState(readWidth)
  const [pinned, pin] = useState(readPin)
  const [manual, show] = useState(false)
  const [collapsed, collapse] = useState(false)
  const [full, expand] = useState(false)
  const [small, setSmall] = useState(() => window.innerWidth < 960)
  useEffect(() => {
    if (!window.matchMedia) return
    const media = window.matchMedia("(max-width: 959px)")
    let wasSmall = media.matches
    const update = () => {
      // A minimized window or full-page capture can briefly report a 1px viewport.
      if (
        window.innerWidth <= 1 ||
        window.innerHeight <= 1 ||
        media.matches === wasSmall
      )
        return
      wasSmall = media.matches
      setSmall(media.matches)
      expand(false)
      // Keep the underlying page usable on rotation without discarding the form.
      if (
        media.matches &&
        bar.current
          ?.closest(".app-shell")
          ?.querySelector(
            '.record-inspector[data-current="true"]:not(.selection-panel)',
          )
      )
        collapse(true)
    }
    window.addEventListener("resize", update)
    return () => window.removeEventListener("resize", update)
  }, [])
  useEffect(() => {
    try {
      sessionStorage.setItem("olv.inspector.pin", String(pinned))
    } catch {
      /* Memory only */
    }
  }, [pinned])
  const toggleButton = useRef<HTMLButtonElement>(null)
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
      if (added.length) {
        // A journal selection updates the contents, never the user's visibility choice.
        const panel = added.at(-1)!
        const followsJournal = panel.matches(
          ".journal-workspace .workspace-grid__inspector :is(.journal-properties, .action-panel)",
        )
        const wasOpen = shell!.matches('[data-dock="open"],[data-dock="full"]')
        show(false)
        collapse(followsJournal && !wasOpen)
        if (!followsJournal && window.innerWidth < 960)
          expand(!panel.classList.contains("selection-panel"))
      }
      if (!list.length) expand(false)
    }
    // A selected record may already be mounted behind another editor.
    function reveal(event: Event) {
      const current = (event as CustomEvent<HTMLElement>).detail
      if (!previous.includes(current)) return
      select(current)
      collapse(false)
      if (window.innerWidth < 960) expand(true)
    }
    shell.addEventListener("inspector-reveal", reveal)
    const observer = new MutationObserver(sync)
    observer.observe(shell, { childList: true, subtree: true })
    sync()
    return () => {
      observer.disconnect()
      shell.removeEventListener("inspector-reveal", reveal)
    }
  }, [])
  const visible = !!active || manual || (pinned && !small)
  const open = visible && !collapsed
  function toggle() {
    requestAnimationFrame(() =>
      toggleButton.current?.focus({ preventScroll: true }),
    )
    if (!open)
      bar.current
        ?.closest(".app-shell")
        ?.dispatchEvent(new Event("inspector-request"))
    if (!active) show(!open)
    collapse(open)
    if (!open && small) expand(true)
  }
  useEffect(() => {
    function escape(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented || event.isComposing)
        return
      if (
        document.querySelector(
          'dialog[open],[aria-modal="true"],:popover-open,.app-header__quick-menu,.app-header__search.searching,[role=menu]',
        )
      )
        return
      if (!open) {
        if (active && collapsed) event.stopPropagation()
        return
      }
      if (
        event.target instanceof HTMLElement &&
        event.target.closest("input,textarea,select,[contenteditable]") &&
        !active?.contains(event.target)
      )
        return
      if (active?.classList.contains("selection-panel")) return
      if (active?.matches(".journal-properties")) {
        event.preventDefault()
        active.dispatchEvent(new Event("inspector-dismiss"))
        return
      }
      const close = active?.querySelector<HTMLButtonElement>(
        "header .inspector-dismiss,header button[aria-label*='sluiten' i],header > button:last-child",
      )
      if (
        close &&
        (close.textContent?.trim() === "Sluiten" ||
          close.getAttribute("aria-label")?.toLowerCase().includes("sluiten"))
      ) {
        event.preventDefault()
        close.click()
      } else if (!active) {
        event.preventDefault()
        show(false)
        collapse(true)
        requestAnimationFrame(() =>
          toggleButton.current?.focus({ preventScroll: true }),
        )
      }
    }
    document.addEventListener("keydown", escape)
    return () => document.removeEventListener("keydown", escape)
  }, [active, open, collapsed])
  useLayoutEffect(() => {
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
  const control = (
    <button
      ref={toggleButton}
      type="button"
      className="dock-toggle"
      aria-label={open ? "Eigenschappen inklappen" : "Eigenschappen tonen"}
      aria-controls="inspector-controls"
      aria-expanded={open}
      title={open ? "Inklappen met behoud van selectie" : "Eigenschappen tonen"}
      onClick={toggle}
    >
      <PanelIcon open={open} />
      {!open && !small && <span aria-hidden="true">Eigenschappen</span>}
    </button>
  )
  return (
    <>
      {!open &&
        (small && slot ? (
          createPortal(control, slot)
        ) : (
          <div className="dock-rail" data-selection={!!active}>
            {control}
          </div>
        ))}
      <div
        ref={bar}
        id="inspector-controls"
        className="dock-controls"
        hidden={!open}
      >
        {!full && (
          <div
            className="dock-grip"
            role="separator"
            aria-label="Paneelbreedte"
            aria-orientation="vertical"
            aria-valuenow={size}
            aria-valuemin={310}
            aria-valuemax={620}
            tabIndex={0}
            onPointerDown={(e) =>
              e.currentTarget.setPointerCapture(e.pointerId)
            }
            onPointerMove={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId))
                resize(width(Math.round(window.innerWidth - e.clientX)))
            }}
            onDoubleClick={() => resize(340)}
            onKeyDown={(e) => {
              if (e.key === "Home" || e.key === "End") {
                e.preventDefault()
                resize(e.key === "Home" ? 310 : 620)
              } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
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
              onClick={() => {
                show(false)
                pin(!pinned)
              }}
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
            <button
              className="dock-expand"
              title={full ? "Normale breedte" : "Paneel vergroten"}
              aria-pressed={full}
              onClick={() => expand(!full)}
            >
              {full ? "Kleiner" : "Groter"}
            </button>
          </>
        )}
        {open && control}
        {!active && open && (
          <div className="dock-empty">
            Selecteer een item om de eigenschappen te bekijken.
          </div>
        )}
      </div>
    </>
  )
}
