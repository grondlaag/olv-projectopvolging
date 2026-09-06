import { useRef } from "react"
import { NavLink } from "react-router-dom"
import {
  toggleFavoriteWorkspaceLink,
  useWorkspacePreferences,
} from "../../app/preferences/workspace-preferences"
import { Icon, type IconName } from "./icon"
import "./shell.css"

const navigationItems = [
  { to: "/dashboard", label: "Dashboard", icon: "dashboard" },
  { to: "/portfolio", label: "Portfolio", icon: "portfolio" },
  { to: "/actions", label: "Acties", icon: "actions" },
  { to: "/planning", label: "Planning", icon: "planning" },
  { to: "/budget", label: "Budget", icon: "budget" },
  { to: "/meetings", label: "Overleg", icon: "meetings" },
] as const

export function MainNavigation() {
  const quickLinksRef = useRef<HTMLDetailsElement>(null)
  const preferences = useWorkspacePreferences()
  const favoriteLinks = preferences.links.filter((item) => item.favorite)
  const quickLinks = [
    ...favoriteLinks,
    ...preferences.links.filter((item) => !item.favorite),
  ].slice(0, 5)

  return (
    <div className="main-navigation">
      <nav aria-label="Hoofdnavigatie" className="main-navigation__primary">
        <p className="main-navigation__label">Werkruimtes</p>
        <ul className="main-navigation__list">
          {navigationItems.map((item) => (
            <li key={item.to}>
              <NavLink
                className={({ isActive }) =>
                  `main-navigation__link${isActive ? " main-navigation__link--active" : ""}`
                }
                to={item.to}
              >
                <Icon name={item.icon as IconName} />
                {item.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      {quickLinks.length ? (
        <details className="main-navigation__quick" ref={quickLinksRef}>
          <summary>
            Snel bereikbaar <span>{quickLinks.length}</span>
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

      <nav className="main-navigation__settings" aria-label="Beheer">
        <NavLink
          className={({ isActive }) =>
            `main-navigation__link${isActive ? " main-navigation__link--active" : ""}`
          }
          to="/settings"
        >
          <Icon name="settings" />
          Instellingen
        </NavLink>
      </nav>
    </div>
  )
}
