import { lazy, Suspense, useState, type Ref } from "react"
import { NavLink, useLocation, useNavigate } from "react-router-dom"
import { Icon } from "./icon"
import { PhoneSheet } from "./phone-sheet"
import "./phone-navigation.css"

const Create = lazy(() =>
  import("../../features/journal/phone-create").then((m) => ({
    default: m.PhoneCreate,
  })),
)

export function PhoneNavigation({
  slot,
}: {
  slot: Ref<HTMLSpanElement> | undefined
}) {
  const { pathname, search } = useLocation()
  const navigate = useNavigate()
  function create() {
    if (pathname === "/portfolio") {
      const button = document.querySelector<HTMLButtonElement>(
        ".work-tools .add-project",
      )
      if (button) button.click()
      else navigate("/projects/new")
      return
    }
    const match = pathname.match(/^\/projects\/([^/]+)\/actions\/?$/)
    if (match) {
      const params = new URLSearchParams({
        nieuw: "1",
        objectType: "Project",
        objectId: match[1]!,
        returnTo: pathname + search,
      })
      navigate("/actions?" + params)
      return
    }
    const field = document.querySelector<HTMLElement>(
      ".pj-detail .journal-composer .journal-input :is(textarea,[contenteditable])",
    )
    if (field) {
      field.focus({ preventScroll: true })
      return
    }
    setMenu("new")
  }
  const [menu, setMenu] = useState<"more" | "new">()
  const close = () => setMenu(undefined)
  return (
    <>
      <nav className="phone-nav" aria-label="Hoofdnavigatie">
        <NavLink to="/dashboard">
          <Icon name="dashboard" />
          Mijn werk
        </NavLink>
        <NavLink
          to="/portfolio"
          aria-label="Portfolio"
          data-project={pathname.startsWith("/projects/")}
        >
          <Icon name="portfolio" />
          Projecten
        </NavLink>
        <button
          type="button"
          aria-label="Nieuw"
          aria-haspopup="dialog"
          className="phone-add"
          onClick={create}
        >
          <Icon name="plus" />
        </button>
        <NavLink to="/actions">
          <Icon name="actions" />
          Acties
        </NavLink>
        <button
          aria-haspopup="dialog"
          onClick={() => setMenu("more")}
          data-project={/^\/(meetings|planning|settings)/.test(pathname)}
        >
          <span aria-hidden="true">•••</span>Meer
        </button>
      </nav>
      <span ref={slot} className="phone-dock dock-slot" />
      {menu === "more" && (
        <PhoneSheet title="Meer" close={close}>
          {(
            [
              ["meetings", "Overleg"],
              ["planning", "Planning"],
              ["settings", "Instellingen"],
            ] as const
          ).map(([route, label]) => (
            <NavLink
              key={route}
              className="phone-option"
              to={"/" + route}
              onClick={close}
            >
              {label}
              <Icon name={route} />
            </NavLink>
          ))}
        </PhoneSheet>
      )}
      {menu === "new" && (
        <Suspense
          fallback={
            <PhoneSheet title="Nieuw" close={close}>
              Laden…
            </PhoneSheet>
          }
        >
          <Create close={close} />
        </Suspense>
      )}
    </>
  )
}
