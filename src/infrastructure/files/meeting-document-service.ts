import { PDFDocument, StandardFonts, rgb } from "pdf-lib"
import type { MeetingDocument } from "../../application/services/meeting-document"
export {
  buildMeetingDocument,
  type MeetingDocument,
  type MeetingDocumentKind,
} from "../../application/services/meeting-document"
function pdfSafe(value: string): string {
  return value
    .replaceAll("→", "->")
    .replaceAll("·", "-")
    .replaceAll("—", "-")
    .replaceAll("…", "...")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
}

function wrapText(
  text: string,
  maxWidth: number,
  font: { widthOfTextAtSize(value: string, size: number): number },
  size: number,
): string[] {
  const result: string[] = []
  for (const paragraph of pdfSafe(text).split("\n")) {
    const safeParagraph = [...paragraph]
      .map((character) => {
        try {
          font.widthOfTextAtSize(character, size)
          return character
        } catch {
          return "?"
        }
      })
      .join("")
    const words = safeParagraph.split(/\s+/).filter(Boolean)
    let line = ""
    for (const word of words) {
      if (font.widthOfTextAtSize(word, size) > maxWidth) {
        if (line) result.push(line)
        line = ""
        for (const character of word) {
          if (
            line &&
            font.widthOfTextAtSize(line + character, size) > maxWidth
          ) {
            result.push(line)
            line = ""
          }
          line += character
        }
        continue
      }
      const candidate = line ? `${line} ${word}` : word
      if (line && font.widthOfTextAtSize(candidate, size) > maxWidth) {
        result.push(line)
        line = word
      } else {
        line = candidate
      }
    }
    result.push(line)
  }
  return result
}

export async function createMeetingPdfBytes(
  document: MeetingDocument,
): Promise<Uint8Array> {
  const pdf = await PDFDocument.create()
  const regular = await pdf.embedFont(StandardFonts.Helvetica)
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
  const pageSize: [number, number] = [595.28, 841.89]
  const margin = 54
  let page = pdf.addPage(pageSize)
  const drawPageHeader = (current: typeof page, continuation = false) => {
    const titleLines = wrapText(
      continuation ? "OLV Projectopvolging · vervolg" : document.title,
      pageSize[0] - margin * 2,
      bold,
      18,
    )
    const height = 64 + titleLines.length * 23
    current.drawRectangle({
      x: 0,
      y: pageSize[1] - height,
      width: pageSize[0],
      height,
      color: rgb(0, 0.3, 0.25),
    })
    current.drawText("OLV PROJECTOPVOLGING", {
      x: margin,
      y: pageSize[1] - 28,
      size: 8,
      font: bold,
      color: rgb(0.72, 0.86, 0.83),
    })
    titleLines.forEach((text, index) =>
      current.drawText(text, {
        x: margin,
        y: pageSize[1] - 54 - index * 23,
        size: 18,
        font: bold,
        color: rgb(1, 1, 1),
      }),
    )
    return pageSize[1] - height - 28
  }
  let y = drawPageHeader(page)

  for (const line of document.lines.slice(1)) {
    const size = line.level === 1 ? 15 : line.level === 2 ? 11 : 10
    const font = (line.bold ?? Boolean(line.level)) ? bold : regular
    const leading = size * 1.38
    const before = line.level === 1 ? 12 : line.level === 2 ? 7 : 2
    y -= before
    const wrapped = wrapText(line.text, pageSize[0] - margin * 2, font, size)
    if (line.level && y - wrapped.length * leading - 28 < margin + 24) {
      page = pdf.addPage(pageSize)
      y = drawPageHeader(page, true)
    }
    for (const [rowIndex, row] of wrapped.entries()) {
      if (y < margin + 24) {
        page = pdf.addPage(pageSize)
        y = drawPageHeader(page, true)
      }
      if (line.level === 1 && rowIndex === wrapped.length - 1) {
        page.drawLine({
          start: { x: margin, y: y - 4 },
          end: { x: pageSize[0] - margin, y: y - 4 },
          thickness: 1.4,
          color: rgb(0.37, 0.66, 0.65),
        })
      }
      page.drawText(row, {
        x: margin,
        y,
        size,
        font,
        color: line.level === 1 ? rgb(0, 0.3, 0.25) : rgb(0.14, 0.2, 0.17),
      })
      y -= leading
    }
  }

  const pages = pdf.getPages()
  pages.forEach((current, index) => {
    current.drawText(`${index + 1} / ${pages.length}`, {
      x: pageSize[0] - margin - 28,
      y: 28,
      size: 8,
      font: regular,
      color: rgb(0.42, 0.46, 0.44),
    })
  })
  return pdf.save()
}

export async function downloadMeetingPdf(
  document: MeetingDocument,
): Promise<void> {
  const bytes = await createMeetingPdfBytes(document)
  const blob = new Blob([bytes as BlobPart], { type: "application/pdf" })
  const url = URL.createObjectURL(blob)
  const link = window.document.createElement("a")
  link.href = url
  link.download = document.fileName
  link.click()
  URL.revokeObjectURL(url)
}

export async function copyMeetingRichText(
  document: MeetingDocument,
): Promise<void> {
  if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
    await navigator.clipboard.write([
      new ClipboardItem({
        "text/html": new Blob([document.html], { type: "text/html" }),
        "text/plain": new Blob([document.plainText], { type: "text/plain" }),
      }),
    ])
    return
  }
  await navigator.clipboard.writeText(document.plainText)
}
