import {
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type Ref,
  type KeyboardEvent,
  type ReactNode,
} from "react"
import {
  drawText,
  hasFormatting,
  insertLines,
  linePrefix,
  readText,
  restoreSelection,
  safeHref,
  type SelectionOffsets,
} from "./rich-text"
import "./rich-text.css"

export interface TextHandle {
  focus: () => void
  blur: () => void
  setSelectionRange: (start: number, end: number) => void
}

export function RichTextField({
  value,
  onChange,
  label,
  placeholder,
  rows = 3,
  onKeyDown,
  onLeave,
  autoFocus = false,
  handle,
  children,
}: {
  value: string
  onChange: (value: string) => void
  label: string
  placeholder?: string
  rows?: number
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void
  onLeave?: () => void
  autoFocus?: boolean
  handle?: Ref<TextHandle>
  children?: ReactNode
}) {
  const plain = useRef<HTMLTextAreaElement>(null)
  const rich = useRef<HTMLDivElement>(null)
  const [visual, setVisual] = useState(() => hasFormatting(value))
  const applied = useRef<string | undefined>(undefined)
  const restore = useRef<SelectionOffsets | undefined>(undefined)
  const [link, setLink] = useState<SelectionOffsets>()
  const [url, setUrl] = useState("")
  const [invalid, setInvalid] = useState(false)
  const useRich = visual && !!value
  if (!value && visual) setVisual(false)
  function focus() {
    ;(rich.current ?? plain.current)?.focus()
  }
  function select(start: number, end: number) {
    if (rich.current) restoreSelection(rich.current, { start, end })
    else plain.current?.setSelectionRange(start, end)
  }
  useImperativeHandle(handle, () => ({
    focus,
    blur() {
      ;(rich.current ?? plain.current)?.blur()
    },
    setSelectionRange: select,
  }))
  useLayoutEffect(() => {
    if (autoFocus && rich.current) rich.current.focus()
  }, [autoFocus])
  useLayoutEffect(() => {
    if (rich.current && applied.current !== value) {
      drawText(rich.current, value)
      applied.current = value
    }
    if (!rich.current) applied.current = undefined
    if (restore.current) {
      const { start, end } = restore.current
      restore.current = undefined
      focus()
      select(start, end)
    }
  }, [value, useRich, link])
  function offsets() {
    if (rich.current) return readText(rich.current).offsets
    return {
      start: plain.current?.selectionStart ?? value.length,
      end: plain.current?.selectionEnd ?? value.length,
    }
  }
  function change(next: string, start: number, end = start) {
    if (next === value && useRich) {
      focus()
      select(start, end)
      return
    }
    restore.current = { start, end }
    setVisual(true)
    onChange(next)
  }
  function replace(text: string, { start, end } = offsets()) {
    if (rich.current && text.includes("\n")) {
      const next = insertLines(rich.current, value, { start, end }, text)
      change(next.value, next.caret)
      return
    }
    change(value.slice(0, start) + text + value.slice(end), start + text.length)
  }
  function mark(before: string, after = before, range = offsets()) {
    const { start, end } = range
    const left = value.slice(0, start),
      right = value.slice(end)
    const selected = value.slice(start, end)
    if (
      selected &&
      selected.length > before.length + after.length &&
      selected.startsWith(before) &&
      selected.endsWith(after) &&
      !(
        before === "*" &&
        selected.startsWith("**") &&
        !selected.startsWith("***")
      ) &&
      !selected.includes("\n")
    ) {
      change(
        left + selected.slice(before.length, -after.length) + right,
        start,
        end - before.length - after.length,
      )
      return
    }
    if (
      selected &&
      left.endsWith(before) &&
      right.startsWith(after) &&
      !(before === "*" && left.endsWith("**") && !left.endsWith("***"))
    ) {
      change(
        left.slice(0, -before.length) + selected + right.slice(after.length),
        start - before.length,
        end - before.length,
      )
      return
    }
    const text = selected || "tekst"
    const formatted = text
      .split("\n")
      .map((line) => (line ? before + line + after : ""))
      .join("\n")
    change(
      left + formatted + right,
      start + before.length,
      start + formatted.length - after.length,
    )
  }
  function list(prefix: string) {
    const { start, end } = offsets()
    const from = value.slice(0, start).lastIndexOf("\n") + 1
    const stop = value.indexOf("\n", end)
    const to = stop < 0 ? value.length : stop
    const lines = value.slice(from, to).split("\n")
    const remove = lines.every((l) => l.match(linePrefix)?.[0] === prefix)
    const text = lines
      .map((line) => (remove ? "" : prefix) + line.replace(linePrefix, ""))
      .join("\n")
    change(value.slice(0, from) + text + value.slice(to), from + text.length)
  }
  function key(event: KeyboardEvent<HTMLElement>) {
    if (event.nativeEvent.isComposing) return
    if (event.metaKey || event.ctrlKey) {
      const key = event.key.toLowerCase()
      if (key === "b" || key === "i") {
        event.preventDefault()
        mark(key === "b" ? "**" : "*")
        return
      }
    }
    onKeyDown(event)
    if (useRich && !event.defaultPrevented && event.key === "Enter") {
      event.preventDefault()
      const { start } = offsets()
      const current = value.slice(0, start).split("\n").at(-1) ?? ""
      const prefix = current.match(linePrefix)?.[0] ?? ""
      if (prefix && prefix === current)
        replace("", { start: start - prefix.length, end: start })
      else
        replace(
          "\n" +
            (prefix.startsWith("#") ? "" : prefix.replace(/\[x\]/i, "[ ]")),
        )
    }
  }
  function submitLink() {
    const href = safeHref(url)
    if (!link || !href || /[\r\n\s)]/.test(href)) {
      setInvalid(true)
      return
    }
    setLink(undefined)
    if (link.start === link.end) replace("[" + href + "](" + href + ")", link)
    else mark("[", "](" + href + ")", link)
  }
  const tools = [
    ["Vet", <strong>B</strong>],
    ["Cursief", <em>I</em>],
    ["Opsomming", "•"],
    ["Checklist", "☐"],
    ["Inline code", "</>"],
    ["Link invoegen", children ? "🔗" : "↗"],
  ] as const
  function apply(name: (typeof tools)[number][0]) {
    switch (name) {
      case "Vet":
        return mark("**")
      case "Cursief":
        return mark("*")
      case "Opsomming":
        return list("- ")
      case "Checklist":
        return list("- [ ] ")
      case "Inline code":
        return mark("\x60")
      case "Link invoegen":
        setUrl("")
        setInvalid(false)
        setLink(offsets())
    }
  }
  return (
    <div
      className="journal-input"
      onBlur={(e) => {
        if (!restore.current && !e.currentTarget.contains(e.relatedTarget)) {
          setLink(undefined)
          onLeave?.()
        }
      }}
      onClick={(e) => e.stopPropagation()}
    >
      {useRich ? (
        <div
          className="rich-input"
          ref={rich}
          contentEditable="plaintext-only"
          role="textbox"
          aria-multiline="true"
          aria-label={label}
          autoFocus={autoFocus}
          onKeyDown={key}
          onInput={(e) => {
            const next = readText(e.currentTarget).value
            applied.current = next
            if (!next) {
              restore.current = { start: 0, end: 0 }
              setVisual(false)
            }
            onChange(next)
          }}
          onPaste={(e) => {
            e.preventDefault()
            replace(
              e.clipboardData.getData("text/plain").replace(/\r\n?/g, "\n"),
            )
          }}
          onDrop={(e) => e.preventDefault()}
        />
      ) : (
        <textarea
          ref={plain}
          autoFocus={autoFocus}
          rows={rows}
          aria-label={label}
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={key}
        />
      )}
      <div
        className="journal-markdown-toolbar"
        role="group"
        aria-label="Tekstopmaak"
      >
        {tools.map(([name, icon]) => (
          <button
            type="button"
            key={name}
            title={name}
            aria-label={name}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => apply(name)}
          >
            {icon}
          </button>
        ))}
        {(useRich || hasFormatting(value)) && (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              restore.current = offsets()
              setVisual(!useRich)
            }}
          >
            {useRich ? "Brontekst" : "Opmaak tonen"}
          </button>
        )}
        {children}
      </div>
      {link && (
        <div className="rich-url">
          <input
            autoFocus
            aria-label="Linkadres"
            placeholder="https://"
            value={url}
            onChange={(e) => {
              setUrl(e.target.value)
              setInvalid(false)
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === "Escape") {
                e.preventDefault()
                e.stopPropagation()
                if (e.key === "Enter") submitLink()
                else {
                  setLink(undefined)
                  focus()
                }
              }
            }}
          />
          <button type="button" onClick={submitLink}>
            Link plaatsen
          </button>
          <button
            type="button"
            onClick={() => {
              setLink(undefined)
              focus()
            }}
          >
            Annuleren
          </button>
          {invalid && (
            <span role="alert">
              Gebruik een geldig webadres of mailto-link.
            </span>
          )}
        </div>
      )}
    </div>
  )
}
