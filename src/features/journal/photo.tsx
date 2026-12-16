import { useEffect, useRef, useState } from "react"
import type { UUID } from "../../domain"
import { useAppStore } from "../../app/state/app-store"

function encode(source: CanvasImageSource, w: number, h: number) {
  if (!w || !h) throw Error("Geen camerabeeld.")
  const canvas = document.createElement("canvas")
  const scale = Math.min(1, 1440 / Math.max(w, h))
  canvas.width = Math.max(1, Math.round(w * scale))
  canvas.height = Math.max(1, Math.round(h * scale))
  canvas.getContext("2d")!.drawImage(source, 0, 0, canvas.width, canvas.height)
  const value = canvas.toDataURL("image/jpeg", 0.78)
  if (value.length > 1600000)
    throw Error("Foto te groot. Kies een kleiner beeld.")
  return value
}
export function Camera({
  photo,
  set,
}: {
  photo: string
  set: (s: string) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    video = useRef<HTMLVideoElement>(null),
    stream = useRef<MediaStream | null>(null),
    token = useRef(0)
  const [error, setError] = useState(""),
    [live, setLive] = useState(false)
  function release() {
    token.current++
    stream.current?.getTracks().forEach((t) => t.stop())
    stream.current = null
  }
  useEffect(() => {
    function hide() {
      if (document.hidden) {
        release()
        setLive(false)
      }
    }
    document.addEventListener("visibilitychange", hide)
    return () => {
      release()
      document.removeEventListener("visibilitychange", hide)
    }
  }, [])
  async function start() {
    release()
    const attempt = token.current
    setError("")
    try {
      const cam = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      })
      if (attempt !== token.current || !dialog.current?.open) {
        cam.getTracks().forEach((t) => t.stop())
        return
      }
      stream.current = cam
      video.current!.srcObject = cam
      await video.current!.play()
      setLive(true)
    } catch {
      if (attempt === token.current) {
        release()
        setError(
          "Camera niet beschikbaar. Controleer de toestemming of kies een foto.",
        )
      }
    }
  }
  function accept(value: string) {
    set(value)
    release()
    dialog.current?.close()
  }
  return (
    <>
      <button
        type="button"
        className="camera-key"
        aria-label="Foto toevoegen"
        title="Foto toevoegen"
        onClick={() => {
          setError("")
          dialog.current?.showModal()
        }}
      >
        <svg
          viewBox="0 0 24 24"
          width="19"
          height="19"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          aria-hidden="true"
        >
          <path d="M3 6h4l2-3h6l2 3h4v14H3Z" />
          <circle cx="12" cy="13" r="4" />
        </svg>
      </button>
      {photo && (
        <span className="photo-preview">
          <img src={photo} alt="Gekozen foto" />
          <button
            type="button"
            aria-label="Foto verwijderen"
            onClick={() => set("")}
          >
            ×
          </button>
        </span>
      )}
      <dialog
        ref={dialog}
        className="camera-sheet"
        aria-label="Foto maken"
        onClose={() => {
          release()
          setLive(false)
        }}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <strong>Foto toevoegen</strong>
        <video muted playsInline ref={video} hidden={!live} />
        {live ? (
          <button
            type="button"
            onClick={() => {
              try {
                const v = video.current!
                accept(encode(v, v.videoWidth, v.videoHeight))
              } catch (e) {
                setError((e as Error).message)
              }
            }}
          >
            Foto maken
          </button>
        ) : (
          <button type="button" onClick={start}>
            Camera starten
          </button>
        )}
        <label>
          Foto kiezen
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
            onChange={async (e) => {
              const file = e.target.files?.[0]
              e.target.value = ""
              if (!file) return
              release()
              setLive(false)
              const attempt = token.current
              try {
                const img = await createImageBitmap(file)
                try {
                  if (attempt === token.current && dialog.current?.open)
                    accept(encode(img, img.width, img.height))
                } finally {
                  img.close()
                }
              } catch {
                setError(
                  "Kan de foto niet lezen. Kies een kleinere JPEG of PNG.",
                )
              }
            }}
          />
        </label>
        <small>
          De foto wordt verkleind en in het JSON-bestand bewaard. Vermijd
          herkenbare patiënten en vertrouwelijke informatie.
        </small>
        {error && <p role="alert">{error}</p>}
        <button type="button" onClick={() => dialog.current?.close()}>
          Annuleren
        </button>
      </dialog>
    </>
  )
}
export function Photos({ id }: { id: UUID }) {
  const records = useAppStore((s) =>
    s.session?.state.indices.evidenceByObjectId.get(id),
  )
  return (
    <>
      {records
        ?.filter(
          (e) =>
            e.audit.active &&
            e.type === "JournalPhoto" &&
            e.objectId === id &&
            e.description &&
            e.description.length <= 1600000 &&
            /^data:image\/jpeg;base64,[a-zA-Z0-9+/]+=*$/.test(e.description),
        )
        .map((e) => (
          <a
            key={e.id}
            href={e.description}
            download={"OLV-" + e.id + ".jpg"}
            title="Foto downloaden"
            className="photo-link"
          >
            <img alt={e.title} src={e.description} loading="lazy" />
          </a>
        ))}
    </>
  )
}
