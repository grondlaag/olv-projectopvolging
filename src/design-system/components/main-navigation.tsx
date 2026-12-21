import { usePhone } from "./use-phone"
import { PhoneNavigation } from "./phone-navigation"
import { PanelIcon } from "./panel-icon"
import { useAppStore } from "../../app/state/app-store"
import { workspaceLinkForPath } from "../../app/preferences/workspace-link"
import { budgetEnabled } from "../../config/features"
import { useEffect, useRef, useState } from "react"
import { NavLink } from "react-router-dom"
import {
  toggleFavoriteWorkspaceLink,
  toggleNavigation,
  useWorkspacePreferences,
} from "../../app/preferences/workspace-preferences"
import { Icon, type IconName } from "./icon"
import "./shell.css"

const navigationItems = [
  { to: "/dashboard", label: "Mijn werk", icon: "dashboard" },
  { to: "/portfolio", label: "Portfolio", icon: "portfolio" },
  { to: "/actions", label: "Acties", icon: "actions" },
  { to: "/planning", label: "Planning", icon: "planning" },
  { to: "/budget", label: "Budget", icon: "budget" },
  { to: "/meetings", label: "Overleg", icon: "meetings" },
] as const

export function MainNavigation({
  onDockSlot,
}: {
  onDockSlot?: (node: HTMLSpanElement | null) => void
}) {
  const phone = usePhone()
  const quickLinksRef = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    function closeLinks(event: Event) {
      const links = quickLinksRef.current
      if (
        links?.open &&
        event.target instanceof Node &&
        !links.contains(event.target)
      )
        links.open = false
    }
    document.addEventListener("pointerdown", closeLinks)
    document.addEventListener("focusin", closeLinks)
    return () => {
      document.removeEventListener("pointerdown", closeLinks)
      document.removeEventListener("focusin", closeLinks)
    }
  }, [])
  const preferences = useWorkspacePreferences()
  const [expanded, setExpanded] = useState(false)
  const [compact, setCompact] = useState(() => window.innerWidth <= 1024)
  useEffect(() => {
    function resize() {
      setCompact(window.innerWidth <= 1024)
    }
    window.addEventListener("resize", resize)
    return () => window.removeEventListener("resize", resize)
  }, [])
  const collapsed = compact ? !expanded : preferences.navigationCollapsed
  const label = collapsed ? "Navigatie uitklappen" : "Navigatie inklappen"
  const state = useAppStore((store) => store.session?.state)
  const dataSetId = state?.records.config[0]?.dataSetId
  const visibleLinks = preferences.links
    .filter(
      (item) =>
        (budgetEnabled ||
          !/^\/(?:projects\/[^/]+\/)?budget(?:[/?#]|$)/i.test(item.route)) &&
        state &&
        dataSetId &&
        item.dataSetId === dataSetId &&
        workspaceLinkForPath(state, item.route)?.kind === item.kind,
    )
    .map((item) => ({
      ...item,
      ...(state && workspaceLinkForPath(state, item.route)),
    }))
  const favoriteLinks = visibleLinks.filter((item) => item.favorite)
  const quickLinks = [
    ...favoriteLinks,
    ...visibleLinks.filter((item) => !item.favorite),
  ].slice(0, 5)

  if (phone) return <PhoneNavigation slot={onDockSlot} key={dataSetId} />
  return (
    <div
      className="main-navigation"
      data-collapsed={collapsed}
      onClickCapture={(event) => {
        const target = event.target as Element
        if (compact && target.closest("a")) setExpanded(false)
      }}
      onKeyDown={(event) => {
        if (compact && event.key === "Escape") setExpanded(false)
      }}
    >
      <button
        className="main-navigation__toggle"
        type="button"
        onClick={() => {
          if (compact) setExpanded(!expanded)
          else toggleNavigation()
        }}
        aria-label={label}
        title={label}
        aria-expanded={!collapsed}
        aria-controls="workspace-nav"
      >
        <PanelIcon open={!collapsed} left />
        <span>Werkruimtes</span>
      </button>
      <nav
        id="workspace-nav"
        aria-label="Hoofdnavigatie"
        className="main-navigation__primary"
      >
        <ul className="main-navigation__list">
          {navigationItems
            .filter((item) => budgetEnabled || item.icon !== "budget")
            .map((item) => (
              <li key={item.to} data-module={item.icon}>
                <NavLink
                  className={({ isActive }) =>
                    `main-navigation__link${isActive ? " main-navigation__link--active" : ""}`
                  }
                  to={item.to}
                  aria-label={item.label}
                  title={item.label}
                >
                  <Icon name={item.icon as IconName} />
                  <span>{item.label}</span>
                </NavLink>
              </li>
            ))}
        </ul>
      </nav>

      {quickLinks.length ? (
        <details
          className="main-navigation__quick"
          ref={quickLinksRef}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.currentTarget.open = false
              event.currentTarget.querySelector("summary")?.focus()
            }
          }}
        >
          <summary aria-label="Snel bereikbaar" title="Snel bereikbaar">
            <Icon name="recent" />
            <span>Snel bereikbaar</span> <small>{quickLinks.length}</small>
          </summary>
          <nav aria-label="Snel bereikbaar">
            <ul>
              {quickLinks.map((item) => (
                <li key={item.route}>
                  <NavLink
                    to={item.route}
                    title={item.label}
                    onClick={() =>
                      quickLinksRef.current?.removeAttribute("open")
                    }
                  >
                    <small>{item.kind}</small>
                    <span>{item.label}</span>
                  </NavLink>
                  <button
                    type="button"
                    aria-label={`${item.favorite ? "Verwijder" : "Maak"} ${item.label} ${item.favorite ? "uit favorieten" : "favoriet"}`}
                    aria-pressed={item.favorite}
                    onClick={() =>
                      toggleFavoriteWorkspaceLink({
                        dataSetId,
                        route: item.route,
                        label: item.label,
                        kind: item.kind,
                      })
                    }
                  >
                    <span aria-hidden="true">{item.favorite ? "★" : "☆"}</span>
                  </button>
                </li>
              ))}
            </ul>
          </nav>
        </details>
      ) : null}

      <button
        type="button"
        className="global-more"
        popoverTarget="global-extra"
      >
        •••<span>Meer</span>
      </button>
      <div
        id="global-extra"
        popover="auto"
        onClick={(e) => e.currentTarget.hidePopover()}
      >
        {[
          ["/planning", "Planning"],
          ...(budgetEnabled ? [["/budget", "Budget"]] : []),
          ["/settings", "Instellingen"],
        ].map(([to, label]) => (
          <NavLink key={to} to={to!}>
            {label}
          </NavLink>
        ))}
      </div>
      <nav className="main-navigation__settings" aria-label="Beheer">
        <NavLink
          className={({ isActive }) =>
            `main-navigation__link${isActive ? " main-navigation__link--active" : ""}`
          }
          to="/settings"
          aria-label="Instellingen"
          title="Instellingen"
        >
          <Icon name="settings" />
          <span>Instellingen</span>
        </NavLink>
      </nav>
      <span className="dock-slot" ref={onDockSlot} />
    </div>
  )
}
