import { useId, useState } from 'react'
import { toast } from 'sonner'
import { MapPin, Plus, X } from 'lucide-react'
import { Button } from '../ui/Button'
import { TextField } from '../ui/TextField'
import { ModalFooter } from '../ui/Modal'
import { PenSuggestions } from '../pens/PenControls'
import { useLanguage } from '../../hooks/useLanguage'
import { useFarmPens } from '../../hooks/useFarmPens'
import { useTakenAnimals, type TakenAnimal } from '../../hooks/useTakenAnimals'
import { sowApi } from '../../lib/api/sows'
import { boarApi } from '../../lib/api/boars'
import { farmPens, penToSave } from '../../lib/pens'
import { formatDisplayDate, getTodayString } from '../../lib/dates'
import { archiveLine } from '../../lib/archiveReason'
import { MAX_IN_A_ROW, nextFreeNumbers, numbersInRow } from '../../lib/nextId'
import type { Boar, Sow } from '../../lib/types'
import { MenuSelect } from '../../components/ui/MenuSelect'

interface Row {
  tag: string
  /** Already used on the farm: skipped (never registered twice). */
  used: TakenAnimal | null
  breed: string
  pen: string
  weight: string
  /** ✕ — left out (Undo brings it back). */
  removed: boolean
  /** The server refused it (shown under the row; it stays in the list). */
  error?: string
}

const ROW_GRID = 'grid grid-cols-[44px_minmax(0,1.5fr)_minmax(0,1fr)_72px_32px] items-center gap-2'

/**
 * Register Multiple → "Numbers in a row": ear tags From … To with one breed
 * and pen for all, then the list — every row's breed, pen and weight can be
 * changed right there, ✕ leaves one out (Undo), numbers already used are
 * skipped with why, and Register saves them one after another (the same
 * save as one by one). Sows and boars. Same as Mobile.
 */
export function RegisterInARow({
  kind,
  breeds,
  otherBreed,
  onSaved,
  onDone,
}: {
  kind: 'sow' | 'boar'
  /** The form's breed list (its last one is "Other"). */
  breeds: string[]
  otherBreed: string
  onSaved: (animal: Sow | Boar) => void
  /** All saved: the window closes. */
  onDone: () => void
}) {
  const { t, language } = useLanguage()
  const pens = useFarmPens()
  const { taken, reload } = useTakenAnimals(kind)
  const breedId = useId()
  const one = t(kind === 'sow' ? 'regOneSow' : 'regOneBoar')
  const many = t(kind === 'sow' ? 'regManySows' : 'regManyBoars')

  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [breed, setBreed] = useState(breeds[0])
  const [otherText, setOtherText] = useState('')
  const [pen, setPen] = useState('')
  const [rows, setRows] = useState<Row[] | null>(null)
  /** How many she asked for (001–100 → 100) — "Need all … new?" fills up to it. */
  const [target, setTarget] = useState(0)
  /** Left out at the end: the list just got shorter (Undo puts them back). */
  const [trimmed, setTrimmed] = useState<Row[]>([])
  const [progress, setProgress] = useState<{ done: number; n: number } | null>(null)
  /** The row whose Pen is being typed ("+ New pen…"). */
  const [typingPen, setTypingPen] = useState<string | null>(null)

  const sharedBreed = breed === otherBreed ? otherText.trim() : breed
  const sharedPen = pen.trim() ? penToSave(pen, pens) : ''
  const { numbers, problem } = numbersInRow(from, to)
  const usedOf = (tag: string) => taken.get(tag.toLowerCase()) ?? null
  const isUsed = (lower: string) => taken.has(lower)
  const newRow = (tag: string): Row => ({ tag, used: usedOf(tag), breed: sharedBreed, pen: sharedPen, weight: '', removed: false })

  // ── Step 1: From … To, one breed and pen for all ──
  if (!rows) {
    const canSee = numbers.length > 0 && Boolean(sharedBreed)
    const preview =
      numbers.length > 2
        ? `${numbers[0]}, ${numbers[1]} … ${numbers[numbers.length - 1]}`
        : numbers.join(', ')
    return (
      <div className="space-y-4 p-6" data-testid="register-in-a-row">
        <div className="grid grid-cols-2 gap-3">
          <TextField label={t('regFrom')} required inputMode="numeric" value={from} onChange={(e) => setFrom(e.target.value)} placeholder="001" data-testid="row-from" />
          <TextField label={t('regTo')} required inputMode="numeric" value={to} onChange={(e) => setTo(e.target.value)} placeholder="100" data-testid="row-to" />
        </div>
        <p data-testid="row-preview" className={`-mt-2 text-sm ${problem ? 'text-red-600' : 'text-neutral-500'}`}>
          {problem === 'notNumbers'
            ? t('regRowNotNumbers')
            : problem === 'backwards'
              ? t('regRowBackwards')
              : problem === 'tooMany'
                ? t('regRowTooMany', { max: MAX_IN_A_ROW })
                : numbers.length
                  ? `${t('idLabelEarTag')}: ${t('regRowPreview', { list: preview, n: numbers.length })}`
                  : ' '}
        </p>
        <p className="text-[11px] font-semibold uppercase tracking-wide text-neutral-400">{t('regSameForAll')}</p>
        <div>
          <label htmlFor={breedId} className="mb-1.5 block text-sm font-medium text-neutral-700">
            {t('breed')}
          </label>
          <MenuSelect id={breedId} size="field" value={breed} onChange={setBreed} options={breeds.map((b) => ({ value: b, label: b }))} />
        </div>
        {breed === otherBreed && (
          <TextField label={t('otherBreed')} required value={otherText} onChange={(e) => setOtherText(e.target.value)} placeholder={t('enterBreedName')} />
        )}
        <div>
          <TextField
            label={
              <>
                {t('penLabel')} <span className="font-normal text-neutral-500">({t('optional')})</span>
              </>
            }
            value={pen}
            onChange={(e) => setPen(e.target.value)}
            onBlur={() => pen.trim() && setPen(penToSave(pen, pens))}
            placeholder={t('penPlaceholder')}
            hint={t('penHint')}
          />
          <PenSuggestions typed={pen} pens={pens} onPick={setPen} />
        </div>
        <ModalFooter>
          <Button
            type="button"
            fullWidth
            size="lg"
            disabled={!canSee}
            data-testid="row-see-list"
            onClick={() => {
              setRows(numbers.map(newRow))
              setTarget(numbers.length)
              setTrimmed([])
            }}
          >
            {t('regSeeList', { n: numbers.length })}
          </Button>
        </ModalFooter>
      </div>
    )
  }

  // ── Step 2: the list ──
  const fresh = rows.filter((r) => !r.used)
  const kept = fresh.filter((r) => !r.removed)
  const used = rows.filter((r) => r.used)
  const leftOut = fresh.length - kept.length
  const last = rows[rows.length - 1].tag
  // Short because numbers were SKIPPED (they already have one): offer the
  // next free ones. Left out is her choice — never replaced.
  const missing = Math.max(0, target - fresh.length - trimmed.length)
  const extra = missing ? nextFreeNumbers(last, missing, isUsed) : []
  const badWeight = kept.some((r) => r.weight !== '' && !(Number(r.weight) > 0))

  const setRow = (tag: string, patch: Partial<Row>) =>
    setRows((prev) => prev!.map((r) => (r.tag === tag ? { ...r, ...patch } : r)))
  const leaveOut = (tag: string) => {
    const next = rows.map((r) => (r.tag === tag ? { ...r, removed: true } : r))
    // Left out at the END: the list gets shorter (Undo below).
    const cut: Row[] = []
    while (next.length > 1 && next[next.length - 1].removed) cut.unshift(next.pop()!)
    setRows(next)
    if (cut.length) setTrimmed((prev) => [...cut, ...prev])
  }
  const undoTrim = () => {
    setRows((prev) => [...prev!, ...trimmed.map((r) => ({ ...r, removed: false }))])
    setTrimmed([])
  }
  const addMore = () => setRows((prev) => [...prev!, ...extra.map(newRow)])

  // Rows' breed choices: the list (no "Other") + any typed breed in use.
  // Rows' pen choices: the farm's pens and any new one typed in this list.
  const rowPens = farmPens([...pens, sharedPen, ...rows.map((r) => r.pen)])
  const NEW_PEN = '__new__'
  const rowBreeds = [...new Set([...breeds.filter((b) => b !== otherBreed), sharedBreed, ...rows.map((r) => r.breed)].filter(Boolean))]
  const box = (changed: boolean, bad = false) =>
    `w-full min-w-0 rounded-lg border px-2 py-1.5 text-[13px] text-neutral-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 ${
      bad ? 'border-red-400 bg-red-50' : changed ? 'border-emerald-400 bg-emerald-50 font-semibold' : 'border-neutral-200 bg-white hover:border-neutral-300'
    }`
  const why = (a: TakenAnimal) =>
    !a.archived
      ? t('regInFarm')
      : a.sow
        ? t('regArchived', { one, line: archiveLine(a.sow, t, (d) => formatDisplayDate(d, language)) })
        : t('regArchivedNoLine', { one })

  async function registerAll() {
    const todo = kept
    setProgress({ done: 0, n: todo.length })
    const failed = new Map<string, string>()
    let saved = 0
    for (const r of todo) {
      try {
        const common = { idType: 'ear_tag' as const, looks: '', pen: r.pen.trim() ? penToSave(r.pen, pens) : '', breed: r.breed, weight: r.weight, notes: '' }
        const animal =
          kind === 'sow'
            ? await sowApi.create({ ...common, tagId: r.tag })
            : await boarApi.create({ ...common, boarNumber: r.tag, registrationDate: getTodayString() })
        onSaved(animal)
        saved += 1
      } catch (error) {
        failed.set(r.tag, error instanceof Error ? error.message : t(kind === 'sow' ? 'couldNotRegisterSow' : 'couldNotRegisterBoar'))
      }
      setProgress({ done: saved + failed.size, n: todo.length })
    }
    setProgress(null)
    reload()
    if (saved) toast.success(t('multipleRegisteredSuccess', { count: saved, type: many }))
    if (!failed.size) {
      onDone()
      return
    }
    // Only the ones not saved stay, each with why.
    setRows((prev) => prev!.filter((r) => failed.has(r.tag)).map((r) => ({ ...r, error: failed.get(r.tag) })))
    setTarget(failed.size)
    setTrimmed([])
    toast.error(t('regSomeFailed', { n: failed.size }))
  }

  const first = kept[0]?.tag ?? rows[0].tag
  const lastKept = kept[kept.length - 1]?.tag ?? last
  return (
    <div className="space-y-4 p-6" data-testid="register-in-a-row-list">
      {/* What's being registered, in one look. */}
      <div className="rounded-xl border border-neutral-200 bg-white p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-neutral-400">{t('idLabelEarTag')}</p>
            <p data-testid="row-range" className="text-2xl font-bold tabular-nums text-neutral-900">
              {first} – {lastKept}
            </p>
            <p className="truncate text-sm text-neutral-600">
              {sharedBreed} · {sharedPen || t('penNone')}
            </p>
          </div>
          <button
            type="button"
            data-testid="row-change"
            disabled={Boolean(progress)}
            onClick={() => setRows(null)}
            className="flex-shrink-0 rounded-lg border border-neutral-200 px-3 py-1.5 text-sm font-semibold text-neutral-700 hover:bg-neutral-50"
          >
            {t('regChange')}
          </button>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">{t('regNNew', { n: kept.length })}</span>
          {used.length > 0 && (
            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">{t('regNSkipped', { n: used.length })}</span>
          )}
          {leftOut + trimmed.length > 0 && (
            <span className="rounded-full bg-neutral-100 px-2.5 py-0.5 text-xs font-semibold text-neutral-600">{t('regNLeftOut', { n: leftOut + trimmed.length })}</span>
          )}
        </div>
      </div>

      {/* Skipped: why, in one box — and the offer to make up for them. */}
      {(used.length > 0 || extra.length > 0) && (
        <div data-testid="row-skipped" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-[13px] text-amber-900">
          {used.length > 0 && (
            <>
              <p className="font-semibold">⚠ {t('regSkippedTitle', { one })}</p>
              <ul className="mt-1.5 space-y-1">
                {used.map((r) => (
                  <li key={r.tag} className="flex flex-wrap items-baseline gap-x-2">
                    <b className="tabular-nums">{r.tag}</b>
                    <span>{why(r.used!)}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
          {extra.length > 0 && (
            <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-amber-200 pt-2.5">
              <span>{t('regWantAll', { n: target })}</span>
              <button
                type="button"
                data-testid="row-add-more"
                onClick={addMore}
                className="rounded-lg border-2 border-emerald-600 bg-white px-2.5 py-0.5 text-[13px] font-semibold text-emerald-700 hover:bg-emerald-50"
              >
                + {t('regAddThese', { list: extra.join(t('regAnd')) })}
              </button>
              <span className="basis-full text-xs text-amber-800">{t('regOnlyIf')}</span>
            </div>
          )}
        </div>
      )}

      {/* The new ones: every row editable right there. */}
      <div>
        <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-2">
          <p className="text-sm font-semibold text-neutral-900">{t('regNewOnes', { many, n: kept.length })}</p>
          <p className="text-xs text-neutral-500">{t('regRowHelp')}</p>
        </div>
        <div className="rounded-xl border border-neutral-200 p-1">
          <div className={`${ROW_GRID} border-b border-neutral-100 bg-white px-2 pb-1.5 pt-1 text-[10.5px] font-semibold uppercase tracking-wider text-neutral-400`}>
            <span>{t('regColTag')}</span>
            <span>{t('regColBreed')}</span>
            <span>{t('regColPen')}</span>
            <span>{t('regColWeight')}</span>
            <span />
          </div>
          {fresh.map((r) =>
            r.removed ? (
              <div key={r.tag} data-testid={`row-${r.tag}`} className="flex items-center gap-3 rounded-xl px-3 py-2 text-[13px] text-neutral-400">
                <b className="w-10 tabular-nums line-through">{r.tag}</b>
                <span className="flex-1">{t('regLeftOut')}</span>
                <button type="button" data-testid={`row-undo-${r.tag}`} onClick={() => setRow(r.tag, { removed: false })} className="font-semibold text-emerald-700 hover:underline">
                  {t('regUndo')}
                </button>
              </div>
            ) : (
              <div key={r.tag} data-testid={`row-${r.tag}`} className="rounded-xl px-2 py-1 hover:bg-neutral-50">
                <div className={ROW_GRID}>
                  <b className="text-sm tabular-nums text-neutral-900">{r.tag}</b>
                  <MenuSelect
                    ariaLabel={`${t('regColBreed')} ${r.tag}`}
                    testId={`row-breed-${r.tag}`}
                    size="sm"
                    changed={r.breed !== sharedBreed}
                    value={r.breed}
                    onChange={(v) => setRow(r.tag, { breed: v })}
                    options={rowBreeds.map((b) => ({ value: b, label: b }))}
                  />
                  {typingPen === r.tag ? (
                    // "+ New pen…": type it (Enter or leaving the box keeps it).
                    <input
                      aria-label={`${t('regColPen')} ${r.tag}`}
                      data-testid={`row-pen-new-${r.tag}`}
                      autoFocus
                      maxLength={100}
                      value={r.pen}
                      placeholder={t('penNewPlaceholder')}
                      onChange={(e) => setRow(r.tag, { pen: e.target.value })}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          e.currentTarget.blur()
                        }
                      }}
                      onBlur={() => {
                        setTypingPen(null)
                        setRow(r.tag, { pen: r.pen.trim() ? penToSave(r.pen, rowPens) : '' })
                      }}
                      className={box(true)}
                    />
                  ) : (
                    <MenuSelect
                      ariaLabel={`${t('regColPen')} ${r.tag}`}
                      testId={`row-pen-${r.tag}`}
                      size="sm"
                      changed={r.pen !== sharedPen}
                      value={r.pen}
                      onChange={(v) => {
                        if (v === NEW_PEN) {
                          setRow(r.tag, { pen: '' })
                          setTypingPen(r.tag)
                        } else setRow(r.tag, { pen: v })
                      }}
                      options={[
                        ...rowPens.map((p) => ({
                          value: p,
                          label: p,
                          icon: <MapPin className="size-4 flex-shrink-0 text-neutral-400" aria-hidden="true" />,
                        })),
                        { value: '', label: t('penNone'), muted: true, dividerBefore: rowPens.length > 0 },
                        {
                          value: NEW_PEN,
                          label: t('penNewOption'),
                          icon: <Plus className="size-4 flex-shrink-0 text-emerald-600" aria-hidden="true" />,
                        },
                      ]}
                    />
                  )}
                  <input
                    aria-label={`${t('regColWeight')} ${r.tag}`}
                    type="number"
                    step="0.1"
                    value={r.weight}
                    placeholder="—"
                    onChange={(e) => setRow(r.tag, { weight: e.target.value })}
                    className={box(r.weight !== '', r.weight !== '' && !(Number(r.weight) > 0))}
                  />
                  <button
                    type="button"
                    data-testid={`row-remove-${r.tag}`}
                    title={t('regLeaveOut')}
                    aria-label={`${t('regLeaveOut')} ${r.tag}`}
                    onClick={() => leaveOut(r.tag)}
                    className="grid size-8 place-items-center rounded-lg text-neutral-400 hover:bg-red-50 hover:text-red-600"
                  >
                    <X className="size-4" aria-hidden="true" />
                  </button>
                </div>
                {r.error && <p className="mt-1 pl-[52px] text-xs text-red-600">{r.error}</p>}
              </div>
            ),
          )}
          {trimmed.length > 0 && (
            <div data-testid="row-trimmed" className="flex items-center gap-3 rounded-xl bg-neutral-50 px-3 py-2 text-[13px] text-neutral-500">
              <span className="flex-1">{t('regTrimmed', { list: trimmed.map((r) => r.tag).join(', '), last })}</span>
              <button type="button" data-testid="row-undo-trim" onClick={undoTrim} className="font-semibold text-emerald-700 hover:underline">
                {t('regUndo')}
              </button>
            </div>
          )}
        </div>
      </div>

      <ModalFooter>
        <p data-testid="row-sum" className="flex flex-wrap items-center justify-center gap-x-1.5 text-center text-[13px] text-neutral-500">
          <span>{t('regSumNumbers', { n: rows.length + trimmed.length })}</span>
          {used.length > 0 && <span>− {t('regSumUsed', { n: used.length, one })}</span>}
          {leftOut + trimmed.length > 0 && <span>− {t('regSumOut', { n: leftOut + trimmed.length })}</span>}
          <span>
            = <b className="text-neutral-900">{t('regNNew', { n: kept.length })}</b>
          </span>
        </p>
        {badWeight && <p className="text-center text-xs text-red-600">{t('weightPositive')}</p>}
        {/* A new number: the button pulses once (keyed), so a change is seen. */}
        <div key={kept.length} className="anim-flash">
          <Button
            type="button"
            fullWidth
            size="lg"
            data-testid="row-register"
            disabled={kept.length === 0 || badWeight}
            loading={Boolean(progress)}
            onClick={() => void registerAll()}
          >
            {progress ? t('regRegistering', { done: progress.done, n: progress.n }) : t('regRegisterNew', { n: kept.length, many })}
          </Button>
        </div>
      </ModalFooter>
    </div>
  )
}
