import { budgetEnabled } from "../../config/features"
import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { useNavigate } from "react-router-dom"
import { useAppStore } from "../../app/state/app-store"
import { prepareConversion } from "../../application/services/dossier-conversion"
import { isProjectClosed } from "../../application/queries/portfolio-query"
import { Button } from "../../design-system/components"
import type { UUID } from "../../domain"
import "./conversion-dialog.css"

export function ConversionDialog({
  projectId,
  combine = false,
  topicId,
  close,
}: {
  projectId: UUID
  combine?: boolean
  topicId?: UUID
  close: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const navigate = useNavigate()
  const state = useAppStore((s) => s.session!.state)
  const source = state.indices.projectById.get(projectId)!
  const topic = topicId ? state.indices.topicById.get(topicId) : undefined
  const [error, fail] = useState("")
  const [review, setReview] = useState<{
    base: typeof state
    plan: ReturnType<typeof prepareConversion>
  }>()
  const plan = review?.plan
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return createPortal(
    <dialog
      className="conversion"
      ref={ref}
      aria-labelledby="convert-heading"
      onCancel={close}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault()
          const data = new FormData(e.currentTarget)
          try {
            if (
              document.querySelector(
                '.journal-board [data-draft="true"],.journal-board .new-topic-bar,.journal-board .journal-entry textarea',
              )
            )
              throw Error("Sla eerst je openstaande journaaltekst op.")
            const latest = useAppStore.getState()
            if (review) {
              if (review.base !== latest.session?.state) {
                setReview(undefined)
                throw Error(
                  "Het dossier is gewijzigd. Controleer het voorstel opnieuw.",
                )
              }
              latest.replaceDomainState(review.plan.state)
              close()
              navigate(
                "/projects/" +
                  review.plan.destination.id +
                  (combine ? "" : "/journal?topicId=" + review.plan.topicId),
              )
              return
            }
            const prepared = prepareConversion(
              state,
              topicId
                ? {
                    kind: "promote",
                    topicId,
                    code: String(data.get("code")),
                    chapterId: data.get("chapter") as UUID,
                  }
                : {
                    kind: "merge",
                    combine,
                    projectId,
                    destination: data.get("project") as UUID,
                  },
            )
            fail("")
            setReview({ base: state, plan: prepared })
          } catch (e) {
            fail(e instanceof Error ? e.message : "Controleer de gegevens.")
          }
        }}
      >
        <header>
          <small>
            {source.code} · {source.title}
          </small>
          <h2 id="convert-heading">
            {topicId
              ? "Topic naar project"
              : combine
                ? "Projecten samenvoegen"
                : "Project naar topic"}
          </h2>
        </header>
        <fieldset disabled={!!plan} hidden={!!plan}>
          {topic ? (
            <>
              <strong>{topic.title}</strong>
              <label>
                Nieuwe projectcode
                <input name="code" required placeholder="P-…" />
              </label>
              <label>
                Hoofdstuk
                <select
                  name="chapter"
                  required
                  defaultValue={source.systemInbox ? "" : source.chapterId}
                >
                  <option disabled value="">
                    Kies hoofdstuk
                  </option>
                  {state.records.chapters
                    .filter((c) => c.audit.active && c.code !== "H-000")
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} · {c.title}
                      </option>
                    ))}
                </select>
              </label>
              <p>
                Het topic verhuist met zijn journaal naar het nieuwe project in
                voorbereiding.
              </p>
            </>
          ) : (
            <>
              <label>
                Doelproject
                <select required name="project" defaultValue="">
                  <option disabled value="">
                    Kies project
                  </option>
                  {state.records.projects
                    .filter(
                      (p) =>
                        p.audit.active &&
                        p.id !== projectId &&
                        !p.systemInbox &&
                        !isProjectClosed(p.status),
                    )
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.code} · {p.title}
                      </option>
                    ))}
                </select>
              </label>
              <p>
                {combine
                  ? "De topics, bijdragen en acties gaan naar het doelproject. Dat behoudt zijn eigen velden. De bron blijft raadpleegbaar als afgesloten dossier."
                  : "Het algemene journaal wordt een nieuw topic. Bestaande topics verhuizen afzonderlijk. Het oorspronkelijke dossier wordt afgesloten."}
              </p>
            </>
          )}
        </fieldset>
        {plan && (
          <div role="status">
            <strong>
              → {plan.destination.code} · {plan.destination.title}
            </strong>
            <p>
              {plan.topics} bestaande topics · {plan.contributions} updates en
              acties · {plan.planning} planningsregels
              {budgetEnabled
                ? ` · ${plan.budgets} budgetregels`
                : plan.budgets
                  ? " · gekoppelde historische gegevens verhuizen mee"
                  : ""}
            </p>
            {combine && (
              <>
                <p>
                  {source.code} · {source.title} wordt afgesloten. Het doel
                  behoudt zijn huidige projectgegevens en eventuele actuele
                  stand.
                </p>
                <p>
                  Verschillende velden · {plan.differences.join(", ") || "geen"}
                </p>
                <p>
                  {plan.agendaLinks} rechtstreekse verwijzingen op
                  conceptagenda’s of volgende agenda’s volgen het doelproject.
                </p>
              </>
            )}
            {plan.changedCodes.length > 0 && (
              <p>
                Nieuwe topiccodes bij dubbele nummers ·{" "}
                {plan.changedCodes.join(", ")}
              </p>
            )}
            <p>
              {topicId
                ? "Het topic behoudt zijn eigen historiek."
                : combine
                  ? "Projectvelden blijven bewaard op het afgesloten dossier. Rechtstreeks gekoppelde documenten verhuizen mee."
                  : "Projectvelden en dossierdocumenten blijven bij het afgesloten project."}{" "}
              Definitieve verslagen blijven bewaard.
            </p>
            <p>Bewaar vooraf een JSON-kopie als je wilt kunnen terugkeren.</p>
          </div>
        )}
        {!state.records.config[0]?.currentActorId && (
          <label>
            Werken als
            <select
              required
              value=""
              onChange={(e) =>
                useAppStore.getState().chooseActor(e.target.value as UUID)
              }
            >
              <option value="">Kies je naam</option>
              {state.records.actors
                .filter((a) => a.active && a.audit.active)
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.displayName}
                  </option>
                ))}
            </select>
          </label>
        )}
        {error && <p role="alert">{error}</p>}
        <footer>
          <Button variant="tertiary" type="button" onClick={close}>
            Annuleren
          </Button>
          {plan && (
            <Button
              type="button"
              variant="secondary"
              onClick={() => setReview(undefined)}
            >
              Terug
            </Button>
          )}
          <Button type="submit">
            {plan
              ? combine
                ? "Samenvoegen"
                : "Omzetten"
              : "Voorstel bekijken"}
          </Button>
        </footer>
      </form>
    </dialog>,
    document.body,
  )
}
