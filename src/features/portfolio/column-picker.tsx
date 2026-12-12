import { useState } from "react"
import { defaultPortfolioColumns } from "../../application/services/customization-service"

export function ColumnPicker({
  columns,
  available,
  title,
  change,
  add,
  reset,
  freeze,
  pinned,
  mobile,
  phone,
  setPhone,
}: {
  columns: string[]
  available: string[]
  title: (key: string) => string
  change: (keys: string[]) => void
  add: () => void
  reset: () => void
  freeze: (key: string) => void
  pinned: string[]
  mobile: boolean
  phone: string[]
  setPhone: (keys: string[]) => void
}) {
  const [query, search] = useState("")
  const [drag, setDrag] = useState("")
  const [over, setOver] = useState("")
  const visible = mobile ? phone : columns
  const update = mobile ? setPhone : change
  const keys = [
    ...visible,
    ...available.filter((k) => !visible.includes(k)),
  ].filter(
    (k) =>
      available.includes(k) &&
      title(k)
        .toLocaleLowerCase("nl")
        .includes(query.trim().toLocaleLowerCase("nl")),
  )
  function move(key: string, to: number) {
    const next = visible.filter((k) => k !== key)
    next.splice(to, 0, key)
    update(next)
  }
  return (
    <>
      <input
        type="search"
        placeholder="Zoek kolom…"
        aria-label="Zoek kolom"
        value={query}
        onChange={(e) => search(e.target.value)}
      />
      <small>
        {mobile
          ? "Tweede regel · kies maximaal drie velden"
          : "Code en projectnaam blijven zichtbaar"}
      </small>
      <div className="column-list">
        {keys.map((k) => {
          const index = visible.indexOf(k),
            checked = index !== -1
          const name = title(k)
          return (
            <div
              key={k}
              className={over === k ? "over" : ""}
              draggable={checked}
              onDragStart={(e) => {
                setDrag(k)
                e.dataTransfer.setData("text/plain", k)
              }}
              onDragOver={(e) => {
                if (checked && drag) {
                  e.preventDefault()
                  setOver(k)
                }
              }}
              onDragEnd={() => {
                setDrag("")
                setOver("")
              }}
              onDrop={(e) => {
                e.preventDefault()
                if (checked && drag) move(drag, index)
                setDrag("")
                setOver("")
              }}
            >
              <span aria-hidden="true">{checked ? "⠿" : ""}</span>
              <label>
                <input
                  type="checkbox"
                  checked={checked}
                  aria-label={"Kolom " + name}
                  disabled={mobile && !checked && visible.length >= 3}
                  onChange={() =>
                    update(
                      checked
                        ? visible.filter((c) => c !== k)
                        : [...visible, k],
                    )
                  }
                />
                {name}
              </label>
              {checked && (
                <>
                  {!mobile && (
                    <button
                      title={pinned.includes(k) ? "Losmaken" : "Vastzetten"}
                      aria-label={name + " vastzetten"}
                      aria-pressed={pinned.includes(k)}
                      onClick={() => freeze(k)}
                    >
                      <svg
                        width="14"
                        height="14"
                        viewBox="0 0 24 24"
                        fill={pinned.includes(k) ? "currentColor" : "none"}
                        stroke="currentColor"
                        strokeWidth="1.7"
                      >
                        <path d="M6 3h12l-2 2v6l4 4H4l4-4V5zM12 15v7" />
                      </svg>
                    </button>
                  )}
                  <button
                    aria-label={name + " naar links"}
                    disabled={index === 0}
                    onClick={() => move(k, index - 1)}
                  >
                    ↑
                  </button>
                  <button
                    aria-label={name + " naar rechts"}
                    disabled={index === visible.length - 1}
                    onClick={() => move(k, index + 1)}
                  >
                    ↓
                  </button>
                </>
              )}
            </div>
          )
        })}
        {!keys.length && <p>Geen kolommen gevonden.</p>}
      </div>
      <div className="picker-foot">
        <button
          onClick={() => {
            search("")
            if (mobile) setPhone(["coordinator", "status"])
            else {
              change(defaultPortfolioColumns.slice(1))
              reset()
            }
          }}
        >
          Herstel standaard
        </button>
        {!mobile && <button onClick={add}>+ Eigen veld</button>}
      </div>
    </>
  )
}
