import { useLayoutEffect, useRef, type ReactNode } from "react"
import "./phone-sheet.css"

export function PhoneSheet({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const sheet = ref.current!
    sheet.showModal()
    return () => sheet.close()
  }, [])
  return (
    <dialog
      className="phone-sheet"
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (
          e.target === e.currentTarget &&
          e.clientY < e.currentTarget.getBoundingClientRect().top
        )
          close()
      }}
    >
      <div className="phone-sheet-heading">
        <strong>{title}</strong>
        <button type="button" onClick={close}>
          Sluiten
        </button>
      </div>
      {children}
    </dialog>
  )
}
