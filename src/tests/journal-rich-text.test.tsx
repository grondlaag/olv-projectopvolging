import { describe, expect, it } from "vitest"
import { render } from "@testing-library/react"
import { MarkdownContent } from "../features/journal/markdown-content"
import {
  drawText,
  insertLines,
  readText,
  restoreSelection,
} from "../features/journal/rich-text"

describe("Visuele journaalinvoer", () => {
  it("bewaart opmaak en meerdere regels zonder HTML uit te voeren", () => {
    const source =
      "# Overleg\n\n- [x] **Besproken**\n- *Voorstel*\n***Aandacht*** en [link](https://example.org)\n<img src=x>"
    const root = document.createElement("div")
    document.body.append(root)
    try {
      drawText(root, source)
      expect(readText(root).value).toBe(source)
      expect(root.querySelector("img")).toBeNull()
      const start = source.indexOf("Besproken"),
        end = source.indexOf("Voorstel") + 8
      restoreSelection(root, { start, end })
      expect(readText(root).offsets).toEqual({ start, end })
    } finally {
      root.remove()
    }
  })
  it("laat onvolledige regels zichtbaar en maakt onveilige koppelingen onklikbaar", () => {
    const { container } = render(
      <MarkdownContent>
        {"- \n# \n[proef](javascript:alert)\n***Samen***"}
      </MarkdownContent>,
    )
    expect(container.querySelector("a")).toBeNull()
    expect(container).toHaveTextContent("proef")
    expect(container.querySelector("strong em")).toHaveTextContent("Samen")
  })
})
it("splitst een opgemaakt woord en verlaat de opmaak na het laatste teken", () => {
  const root = document.createElement("div")
  const value = "**Controle**"
  drawText(root, value)
  expect(insertLines(root, value, { start: 5, end: 5 }, "\n").value).toBe(
    "**Con**\n**trole**",
  )
  expect(insertLines(root, value, { start: 10, end: 10 }, "\n")).toEqual({
    value: value + "\n",
    caret: 13,
  })
})
