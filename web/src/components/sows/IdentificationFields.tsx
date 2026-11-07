import type { ReactNode } from 'react'
import { Scissors, Tag } from 'lucide-react'
import { TextField } from '../ui/TextField'
import { FieldError } from '../ui/FormNotes'
import { REQUIRED_MARK } from '../../lib/formStyles'
import { BoarHeadIcon, SowHeadIcon } from '../icons/PigIcons'
import { useLanguage } from '../../hooks/useLanguage'
import { ID_TYPES, ID_TYPE_TEXT, type IdType } from '../../lib/identification'
import { useFarmPens } from '../../hooks/useFarmPens'
import { PenSuggestions } from '../pens/PenControls'
import { penToSave } from '../../lib/pens'

type Kind = 'sow' | 'boar'

/** The icon for each way of identifying (a sow / boar head for a name). */
export function IdTypeIcon({ type, kind, className }: { type: IdType; kind: Kind; className?: string }) {
  if (type === 'ear_tag') return <Tag className={className} aria-hidden="true" />
  if (type === 'ear_notch') return <Scissors className={className} aria-hidden="true" />
  return kind === 'boar' ? <BoarHeadIcon className={className} aria-hidden="true" /> : <SowHeadIcon className={className} aria-hidden="true" />
}

/** "🏷 Ear tag · Pen 3" — how she's identified and where she is, shown
 *  beside her ID on her card and details. Nothing when neither is set. */
export function IdTypeBadge({ type, pen, kind }: { type?: IdType | null; pen?: string; kind: Kind }) {
  const { t } = useLanguage()
  if (!type && !pen?.trim()) return null
  return (
    <span data-testid="id-type-badge" className="inline-flex items-center gap-1 text-xs text-neutral-500">
      {type && (
        <>
          <IdTypeIcon type={type} kind={kind} className="size-3.5 text-neutral-400" />
          {t(ID_TYPE_TEXT[type].short)}
        </>
      )}
      {type && pen?.trim() && <span aria-hidden="true">·</span>}
      {pen?.trim() && <span>{t('penShort', { pen: pen.trim() })}</span>}
    </span>
  )
}

interface IdentificationFieldsProps {
  kind: Kind
  /** Null: not chosen yet (a new one), or not set yet (registered before). */
  idType: IdType | null
  onIdType: (type: IdType) => void
  idValue: string
  onIdValue: (value: string) => void
  idError?: string
  /** Instead of the usual hint under the ID box (Register Multiple: "Next
   *  number after S-040 …"). */
  idHint?: ReactNode
  /** "Choose how you identify them" — red, after Save was pressed. */
  idTypeError?: string
  looks: string
  onLooks: (value: string) => void
  pen: string
  onPen: (value: string) => void
  /** Editing one registered before this was asked: the ID box stays open
   *  while the way is still "not set yet". */
  editing?: boolean
}

/**
 * Add / Edit Sow and Boar: how the farm identifies her (ear tag, ear notch,
 * or name and looks), her ID — the box asks for the right thing — and where
 * she is now (pen / cage, optional: not an ID, it changes when she moves).
 */
export function IdentificationFields({
  kind,
  idType,
  onIdType,
  idValue,
  onIdValue,
  idError,
  idHint,
  idTypeError,
  looks,
  onLooks,
  pen,
  onPen,
  editing = false,
}: IdentificationFieldsProps) {
  const { t } = useLanguage()
  // The farm's pens, to tap — so "pen2" and "Pen 2" stay one pen.
  const pens = useFarmPens()
  const text = idType ? ID_TYPE_TEXT[idType] : null
  const example = idType === 'name' ? (kind === 'boar' ? 'Big Boy' : 'Bebang') : (text?.example ?? '')
  const optional = <span className="font-normal text-neutral-500">({t('optional')})</span>

  return (
    <>
      <div data-invalid={idTypeError ? true : undefined}>
        <p className={`mb-1.5 block text-sm font-medium text-neutral-700 ${editing ? '' : REQUIRED_MARK}`}>
          {t(kind === 'boar' ? 'idHowBoar' : 'idHowSow')}
        </p>
        <div role="radiogroup" aria-invalid={idTypeError ? true : undefined} className="grid grid-cols-3 gap-2">
          {ID_TYPES.map((type) => {
            const on = idType === type
            return (
              <button
                key={type}
                type="button"
                role="radio"
                aria-checked={on}
                data-testid={`id-type-${type}`}
                onClick={() => onIdType(type)}
                className={`flex items-center justify-center gap-1.5 rounded-xl border px-2 py-2.5 text-sm font-medium transition-colors ${
                  on
                    ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                    : idTypeError
                      ? 'border-red-400 bg-white text-neutral-600 hover:bg-neutral-50'
                      : 'border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50'
                }`}
              >
                <IdTypeIcon type={type} kind={kind} className="size-4 flex-shrink-0" />
                {t(ID_TYPE_TEXT[type].choice)}
              </button>
            )
          })}
        </div>
        <FieldError error={idTypeError} testId="id-type-error" />
        {editing && !idType && !idTypeError && (
          <p data-testid="id-type-not-set" className="mt-1.5 text-xs text-amber-700">
            {t('idTypeNotSetHint')}
          </p>
        )}
      </div>

      <TextField
        label={text ? t(text.label) : t(kind === 'boar' ? 'boarIdLabel' : 'sowIdLabel')}
        required
        value={idValue}
        onChange={(e) => onIdValue(e.target.value)}
        disabled={!idType && !editing}
        placeholder={idType ? (example ? t('exampleShort', { example }) : '') : editing ? '' : t('idPickFirst')}
        hint={idHint ?? (text ? t(text.hint) : undefined)}
        error={idError}
      />

      {idType === 'name' && (
        <TextField
          label={
            <>
              {t(kind === 'boar' ? 'idLooksBoar' : 'idLooksSow')} {optional}
            </>
          }
          value={looks}
          onChange={(e) => onLooks(e.target.value)}
          placeholder={t('idLooksPlaceholder')}
        />
      )}

      <TextField
        label={
          <>
            {t('penLabel')} {optional}
          </>
        }
        value={pen}
        onChange={(e) => onPen(e.target.value)}
        // Typed like one of the farm's pens: saved in its spelling.
        onBlur={() => pen.trim() && onPen(penToSave(pen, pens))}
        placeholder={t('penPlaceholder')}
        hint={t('penHint')}
      />
      <PenSuggestions typed={pen} pens={pens} onPick={onPen} />
    </>
  )
}
