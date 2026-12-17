// The persisted string is the source of truth. No pasted HTML is interpreted.
export function safeHref(value: string) {
  const url = value.trim()
  return /^(https?:\/\/|mailto:|#\/)/i.test(url) ? url : undefined
}
export const inlineToken =
  /(\*\*\*[^*]+\*\*\*|\*\*[^*]+\*\*|\*[^*]+\*|\x60[^\x60]+\x60|\[[^\]]+\]\([^)]+\))/g
export const linePrefix = /^(#{1,3}\s+|\s*(?:[-*]|\d+\.)\s+(?:\[[ xX]\]\s+)?)/
export function hasFormatting(value: string) {
  return value
    .split("\n")
    .some((v) => linePrefix.test(v) || v.split(inlineToken).length > 1)
}
export type SelectionOffsets = { start: number; end: number }
export function drawText(root: HTMLElement, value: string) {
  const fragment = document.createDocumentFragment()
  value.split("\n").forEach((line, index) => {
    if (index) fragment.append("\n")
    const prefix = line.match(linePrefix)?.[0] ?? ""
    const row = document.createElement("span")
    if (prefix) {
      row.dataset.before = prefix
      if (prefix.startsWith("#")) row.className = "rich-heading"
      else if (/\[[ xX]\]/.test(prefix))
        row.dataset.marker = /\[x\]/i.test(prefix) ? "☑" : "☐"
      else
        row.dataset.marker = prefix.trim().match(/^\d+/) ? prefix.trim() : "•"
    }
    line
      .slice(prefix.length)
      .split(inlineToken)
      .forEach((part, i) => {
        if (!part) return
        if (i % 2 === 0) {
          row.append(part)
          return
        }
        const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part)
        const mark = part.startsWith("***")
          ? "***"
          : part.startsWith("**")
            ? "**"
            : part[0]!
        const node = document.createElement(
          link
            ? "span"
            : mark.startsWith("**")
              ? "strong"
              : mark === "*"
                ? "em"
                : "code",
        )
        if (mark === "***") node.style.fontStyle = "italic"
        node.dataset.before = mark
        node.dataset.after = link ? "](" + link[2] + ")" : mark
        if (link) {
          node.className = "rich-link"
          node.title = link[2]!
        }
        node.textContent = link
          ? link[1]!
          : part.slice(mark.length, -mark.length)
        row.append(node)
      })
    if (!row.hasChildNodes()) row.append("\u200b")
    fragment.append(row)
  })
  root.replaceChildren(fragment)
}

// Translate between visible selections and the same characters in the stored text.
export function readText(root: HTMLElement) {
  let value = ""
  const range = window.getSelection()?.rangeCount
    ? window.getSelection()!.getRangeAt(0)
    : undefined
  let start: number | undefined, end: number | undefined
  const parts: { node: Text; at: number; size: number }[] = []
  function visit(node: Node) {
    if (node instanceof Text) {
      const raw = node.data.replaceAll("\u200b", "")
      const at = value.length
      parts.push({ node, at, size: raw.length })
      const offset = (n: number) =>
        at + node.data.slice(0, n).replaceAll("\u200b", "").length
      if (range?.startContainer === node) start = offset(range.startOffset)
      if (range?.endContainer === node) end = offset(range.endOffset)
      value += raw
      return
    }
    if (!(node instanceof HTMLElement)) return
    if (node.tagName === "BR") {
      if (node.nextSibling) value += "\n"
      return
    }
    if (node !== root && node.tagName === "DIV" && node.previousSibling)
      value += "\n"
    const initial = value.length
    value += node.dataset.before ?? ""
    for (let i = 0; i <= node.childNodes.length; i++) {
      if (range?.startContainer === node && range.startOffset === i)
        start = value.length
      if (range?.endContainer === node && range.endOffset === i)
        end = value.length
      if (i < node.childNodes.length) visit(node.childNodes[i]!)
    }
    if (
      node.dataset.after &&
      value.length === initial + (node.dataset.before?.length ?? 0)
    )
      value = value.slice(0, initial)
    else value += node.dataset.after ?? ""
  }
  visit(root)
  return {
    value,
    offsets: { start: start ?? value.length, end: end ?? value.length },
    parts,
  }
}
export function restoreSelection(
  root: HTMLElement,
  { start, end }: SelectionOffsets,
) {
  const { parts } = readText(root)
  if (!parts.length) return
  const point = (n: number) => {
    const part =
      parts.find((p) => n >= p.at && n <= p.at + p.size) ??
      parts.find((p) => n <= p.at) ??
      parts.at(-1)!
    return [part.node, Math.max(0, Math.min(part.size, n - part.at))] as const
  }
  const range = document.createRange()
  range.setStart(...point(start))
  range.setEnd(...point(end))
  const selection = window.getSelection()
  selection?.removeAllRanges()
  selection?.addRange(range)
}

// A line break must sit outside inline delimiters, including a link's URL.
// Close a partial span on the left and reopen any remainder on the right.
export function insertLines(
  root: HTMLElement,
  source: string,
  { start, end }: SelectionOffsets,
  text: string,
) {
  let left = source.slice(0, start)
  let right = source.slice(end)
  for (const part of readText(root).parts) {
    const { before, after } = part.node.parentElement?.dataset ?? {}
    if (!before || !after) continue
    if (start >= part.at && start <= part.at + part.size) {
      left = start === part.at ? left.slice(0, -before.length) : left + after
    }
    if (end >= part.at && end <= part.at + part.size) {
      right =
        end === part.at + part.size ? right.slice(after.length) : before + right
    }
  }
  return { value: left + text + right, caret: left.length + text.length }
}
