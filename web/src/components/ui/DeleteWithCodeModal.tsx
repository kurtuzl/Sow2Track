import { useState } from 'react'
import { AlertTriangle, Archive, Trash2, type LucideIcon } from 'lucide-react'
import { useLanguage } from '../../hooks/useLanguage'
import { generateConfirmationCode } from '../../lib/confirmationCode'

/**
 * A permanent delete of something with records (a sow, a boar, a cycle):
 * says exactly what will be erased, offers Archive instead, and asks the
 * Owner to type a code before Delete works — same as Delete Farm.
 */
export function DeleteWithCodeModal({
  title,
  summary = [],
  intro,
  items = [],
  notes = [],
  hint,
  busy,
  onConfirm,
  onClose,
  onArchiveInstead,
  insteadLabel,
  insteadIcon: InsteadIcon = Archive,
  passwordLabel,
  confirmLabel,
  error,
}: {
  title: string
  /** Which one this is, under the title (e.g. sow · breed / bred on / where
   *  she is now) — the first line is bold. */
  summary?: string[]
  /** e.g. "These will be erased forever:" — above the list. */
  intro?: string
  /** What will be erased, one line each. */
  items?: string[]
  /** Extra warnings (e.g. she's pregnant), shown in amber. */
  notes?: string[]
  /** "This can't be undone…" */
  hint: string
  busy: boolean
  onConfirm: (password: string) => void
  onClose: () => void
  /** Shown as "Archive instead" (when archiving is possible). */
  onArchiveInstead?: () => void
  /** Another "instead" (e.g. "Pregnancy lost instead") — same amber button. */
  insteadLabel?: string
  insteadIcon?: LucideIcon
  /** Also ask for the password (e.g. deleting the account): Delete works
   *  once both the code and a password are in; onConfirm gets it. */
  passwordLabel?: string
  /** The red button (default "Delete forever"). */
  confirmLabel?: string
  /** Shown in red above the buttons (e.g. a wrong password). */
  error?: string | null
}) {
  const { t } = useLanguage()
  const [code] = useState(() => generateConfirmationCode())
  const [input, setInput] = useState('')
  const [password, setPassword] = useState('')
  const matches = input.trim().toUpperCase() === code && (!passwordLabel || password.length > 0)

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4 anim-fade">
      {/* Title on top and the buttons at the bottom always stay in view;
          only the middle scrolls (thin scrollbar) on a short screen. */}
      <div
        role="dialog"
        aria-modal="true"
        data-testid="delete-with-code"
        className="flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-2xl bg-white shadow-xl anim-pop"
      >
        <div
          data-testid="delete-with-code-body"
          className="min-h-0 flex-1 overflow-y-auto px-6 pb-2 pt-6 [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-neutral-200 [&::-webkit-scrollbar-track]:bg-transparent"
          style={{ scrollbarWidth: 'thin', scrollbarColor: '#e5e5e5 transparent' }}
        >
          <div className="mb-4 flex items-start gap-3">
            <div className="flex size-10 flex-shrink-0 items-center justify-center rounded-full bg-red-100">
              <Trash2 className="size-5 text-red-600" />
            </div>
            <div className="min-w-0">
              <h3 className="mb-1 font-semibold text-neutral-900">{title}</h3>
            {summary.length > 0 && <DeleteSummary lines={summary} />}
              {intro && <p className="text-sm text-neutral-600">{intro}</p>}
              {items.length > 0 && (
                <ul data-testid="delete-items" className="mt-2 list-disc space-y-0.5 pl-5 text-sm font-medium text-neutral-800">
                  {items.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {notes.map((note) => (
            <p
              key={note}
              data-testid="delete-note"
              className="mb-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800"
            >
              <AlertTriangle className="mt-0.5 size-4 flex-shrink-0" />
              {note}
            </p>
          ))}

          <p className="mb-4 text-sm leading-relaxed text-neutral-500">{hint}</p>

          <div className="mb-2 rounded-xl bg-neutral-50 p-4">
            <p className="mb-2 text-sm font-medium text-neutral-700">{t('deleteTypeCodePrompt')}</p>
            <div
              aria-hidden="true"
              data-testid="delete-code"
              className="mb-3 select-none rounded-lg border border-dashed border-neutral-300 bg-white py-2 text-center font-mono text-xl font-bold tracking-[0.3em] text-neutral-900"
            >
              {code}
            </div>
            <label htmlFor="delete-code-input" className="sr-only">
              {t('confirmationCodeLabel')}
            </label>
            <input
              id="delete-code-input"
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t('enterCodePlaceholder')}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-center font-mono uppercase tracking-widest text-neutral-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
            />
            {passwordLabel && (
              <>
                <label htmlFor="delete-password-input" className="mb-1 mt-3 block text-sm font-medium text-neutral-700">
                  {passwordLabel}
                </label>
                <input
                  id="delete-password-input"
                  data-testid="delete-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-neutral-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                />
              </>
            )}
          </div>
          {error && (
            <p role="alert" data-testid="delete-error" className="mb-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          )}
        </div>

        <div data-testid="delete-with-code-footer" className="flex flex-shrink-0 flex-col gap-2 border-t border-neutral-100 px-6 pb-6 pt-4">
          <div className="flex gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-xl border border-neutral-300 py-3 font-semibold text-neutral-700 transition-colors hover:bg-neutral-50"
            >
              {t('cancel')}
            </button>
            <button
              type="button"
              data-testid="delete-with-code-confirm"
              onClick={() => onConfirm(password)}
              disabled={busy || !matches}
              className="flex-1 rounded-xl bg-red-600 py-3 font-semibold text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {confirmLabel ?? t('deleteForever')}
            </button>
          </div>
          {onArchiveInstead && (
            <button
              type="button"
              data-testid="archive-instead"
              onClick={onArchiveInstead}
              className="flex items-center justify-center gap-2 rounded-xl border border-amber-200 bg-amber-50 py-2.5 text-sm font-semibold text-amber-700 transition-colors hover:bg-amber-100"
            >
              <InsteadIcon className="size-4" />
              {insteadLabel ?? t('archiveInstead')}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

/** Which one is being deleted — the same top lines on the quick "Delete?"
 *  and the warning + code popups, so the farmer always sees it first. */
export function DeleteSummary({ lines }: { lines: string[] }) {
  return (
    <div data-testid="delete-summary" className="mb-3 mt-1 space-y-0.5 text-sm text-neutral-600">
      {lines.map((line, i) => (
        <p key={line} className={i === 0 ? 'font-semibold text-neutral-900' : undefined}>
          {line}
        </p>
      ))}
    </div>
  )
}
