import { usePhonePress } from "../../design-system/components/use-phone-press"
import { toggleFavoriteWorkspaceLink } from "../../app/preferences/workspace-preferences"
import type { PortfolioProjectRow } from "../../application/queries"
import "./phone-project.css"

export function PhoneProject({
  row,
  dataSetId,
  fields,
  favorite,
  selecting,
  selected,
  open,
  inspect,
  toggle,
}: {
  row: PortfolioProjectRow
  dataSetId: string
  fields: string[]
  favorite: boolean
  selecting: boolean
  selected: boolean
  open: () => void
  inspect: () => void
  toggle: () => void
}) {
  const { project: p, openActionCount: count, overdueActionCount: late } = row
  const press = usePhonePress(
    selecting ? toggle : open,
    toggle,
    selecting ? undefined : inspect,
  )
  return (
    <div className="pp-row" data-checked={selected}>
      {selecting && (
        <input
          type="checkbox"
          checked={selected}
          aria-label={p.code + " selecteren"}
          onChange={toggle}
        />
      )}
      <button
        className="mobile-row"
        {...press}
        aria-label={
          p.code +
          " " +
          p.title +
          (selecting ? " selectie wijzigen" : " journaal openen")
        }
      >
        <strong>
          {p.code} · {p.title}
        </strong>
        <span>
          {[
            ...fields,
            count ? count + (count === 1 ? " open actie" : " open acties") : "",
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
        {late > 0 && <b>{late} te laat</b>}
      </button>
      {!selecting && (
        <button
          className="pp-star"
          aria-pressed={favorite}
          aria-label={p.code + " favoriet"}
          onClick={() =>
            toggleFavoriteWorkspaceLink({
              dataSetId,
              route: "/projects/" + p.id,
              label: p.code + " · " + p.title,
              kind: "Project",
            })
          }
        >
          {favorite ? "★" : "☆"}
        </button>
      )}
    </div>
  )
}
