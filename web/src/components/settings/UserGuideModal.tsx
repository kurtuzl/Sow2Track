import { useEffect, useState, type ReactNode } from 'react'
import { ArrowLeft, Lightbulb, X } from 'lucide-react'
import { useLanguage } from '../../hooks/useLanguage'
import { ownerGuide } from '../../lib/userGuide'
import { translations, type TranslationKey } from '../../lib/i18n/translations'

/** A guide line: each `{key}` becomes the app's own (bold) button or page
 *  name in the chosen language, so the guide always matches the screen. */
export function GuideText({ text }: { text: string }) {
  const { t } = useLanguage()
  const parts: ReactNode[] = []
  text.split(/(\{[A-Za-z0-9]+\})/).forEach((piece, i) => {
    const key = piece.match(/^\{([A-Za-z0-9]+)\}$/)?.[1]
    if (key && key in translations.en) {
      parts.push(
        <strong key={i} className="font-semibold text-neutral-900">
          {t(key as TranslationKey).replace(/:\s*$/, '')}
        </strong>,
      )
    } else if (piece) {
      parts.push(piece)
    }
  })
  return <>{parts}</>
}

/**
 * Settings → Help & Support → User Guide (the website is the Owner's):
 * topics on the left, the chosen topic's steps on the right. Same words as
 * the phone's guide; animations like the login screens.
 */
export function UserGuideModal({ onBack, onClose }: { onBack: () => void; onClose: () => void }) {
  const { t, language } = useLanguage()
  const topics = ownerGuide(language)
  const [picked, setPicked] = useState(0)
  const topic = topics[picked]

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [onClose])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 anim-fade">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="user-guide-title"
        data-testid="user-guide"
        className="auth-pop-in flex h-[85vh] max-h-[900px] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
      >
        <div className="flex items-center gap-3 border-b border-neutral-200 px-4 py-4 sm:px-6">
          <button
            type="button"
            onClick={onBack}
            aria-label={t('guideBack')}
            className="rounded-full p-2 text-neutral-500 transition hover:bg-neutral-100 hover:text-neutral-700"
          >
            <ArrowLeft className="size-5" />
          </button>
          <div className="min-w-0 flex-1">
            <h2 id="user-guide-title" className="text-xl font-semibold text-neutral-900">
              {t('userGuideLabel')}
            </h2>
            <p className="text-sm text-neutral-500">{t('guideSubtitleOwner')}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-full p-2 text-neutral-500 transition hover:bg-neutral-100 hover:text-neutral-700"
          >
            <X className="size-5" />
          </button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          <nav
            aria-label={t('userGuideLabel')}
            className="flex flex-shrink-0 gap-1 overflow-x-auto border-b border-neutral-100 p-3 md:w-72 md:flex-col md:overflow-y-auto md:border-b-0 md:border-r"
          >
            {topics.map((item, i) => {
              const on = i === picked
              return (
                <button
                  key={item.title}
                  type="button"
                  data-testid={`guide-topic-${i + 1}`}
                  aria-current={on ? 'true' : undefined}
                  onClick={() => setPicked(i)}
                  className={`guide-tap flex min-h-11 flex-shrink-0 items-center gap-3 rounded-xl px-3 py-2 text-left text-sm ${
                    on ? 'bg-emerald-50 font-semibold text-emerald-800' : 'text-neutral-700 hover:bg-neutral-50'
                  }`}
                >
                  <span
                    className={`flex size-7 flex-shrink-0 items-center justify-center rounded-full text-xs font-bold transition-colors duration-300 ${
                      on ? 'bg-emerald-600 text-white' : 'bg-emerald-50 text-emerald-700'
                    }`}
                  >
                    {i + 1}
                  </span>
                  <span className="whitespace-nowrap md:whitespace-normal">{item.title}</span>
                </button>
              )
            })}
          </nav>

          {/* Keyed by topic: switching slides the new one in. */}
          <main key={picked} className="min-h-0 flex-1 overflow-y-auto px-5 py-6 sm:px-9">
            <p className="guide-rise text-xs font-semibold uppercase tracking-wide text-emerald-700">
              {t('guideTopicOf', { n: picked + 1, total: topics.length })}
            </p>
            <h3 className="guide-rise mt-1.5 text-2xl font-bold text-neutral-900">{topic.title}</h3>
            <p className="guide-rise mt-2 text-[15px] leading-relaxed text-neutral-600">{topic.intro}</p>

            <ol className="mt-6 space-y-3.5">
              {topic.steps.map((step, i) => (
                <li
                  key={i}
                  className="guide-rise flex gap-2.5 text-[15px] leading-relaxed text-neutral-800"
                  style={{ animationDelay: `${80 + i * 50}ms` }}
                >
                  <span className="flex-shrink-0 font-bold text-emerald-600">{i + 1}.</span>
                  <span>
                    <GuideText text={step} />
                  </span>
                </li>
              ))}
            </ol>

            {topic.kinds && (
              <div
                className="guide-rise mt-6 rounded-xl border border-blue-100 bg-blue-50 px-4 py-3"
                style={{ animationDelay: `${80 + topic.steps.length * 50}ms` }}
                data-testid="guide-kinds"
              >
                <p className="mb-1 text-sm font-semibold text-blue-900">{topic.kindsTitle}</p>
                {topic.kinds.map((kind) => (
                  <div key={kind.what} className="border-t border-blue-100 py-2 text-sm">
                    <p className="text-slate-800">
                      <span className="font-semibold">{kind.what}</span> →{' '}
                      <span className="font-semibold text-emerald-700">
                        <GuideText text={kind.where} />
                      </span>
                    </p>
                    <p className="mt-0.5 text-[13px] text-slate-600">
                      <GuideText text={kind.how} />
                    </p>
                  </div>
                ))}
              </div>
            )}

            <div
              className="guide-rise mt-6 flex gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-relaxed text-amber-900"
              style={{ animationDelay: `${130 + topic.steps.length * 50}ms` }}
            >
              <Lightbulb className="mt-0.5 size-4 flex-shrink-0 text-amber-700" aria-hidden="true" />
              <p>
                <span className="font-semibold">{t('guideTipLabel')}</span> <GuideText text={topic.tip} />
              </p>
            </div>
          </main>
        </div>
      </div>
    </div>
  )
}
