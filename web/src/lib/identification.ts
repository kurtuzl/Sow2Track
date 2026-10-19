import type { TranslationKey } from './i18n/translations'

/** How the farm tells a sow / boar apart: an ear tag (tag number), ear
 *  notches (notch number) or a name (and how she looks). Same as the server
 *  and the phone. The ID itself is `Sow.tagId` / `Boar.boarNumber`. */
export type IdType = 'ear_tag' | 'ear_notch' | 'name'

export const ID_TYPES: IdType[] = ['ear_tag', 'ear_notch', 'name']

/** Words for each way: the choice, the short badge, the ID box's label,
 *  hint and example. No fixed format — farms write numbers their own way. */
export const ID_TYPE_TEXT: Record<
  IdType,
  { choice: TranslationKey; short: TranslationKey; label: TranslationKey; hint: TranslationKey; example: string }
> = {
  ear_tag: { choice: 'idTypeEarTag', short: 'idTypeEarTag', label: 'idLabelEarTag', hint: 'idHintEarTag', example: '105' },
  ear_notch: { choice: 'idTypeEarNotch', short: 'idTypeEarNotch', label: 'idLabelEarNotch', hint: 'idHintEarNotch', example: '23-4' },
  name: { choice: 'idTypeName', short: 'idTypeNameShort', label: 'idLabelName', hint: 'idHintName', example: '' },
}

/** "Check her ear tag: 105" / "…ear notches: 23-4" / "Check that it's Bella —
 *  black spot on left ear" — what to look at on the pig, the farm's own way.
 *  Unknown way (registered before it was asked): "Check that it's really her". */
export function idCheckOf(sow: { tagId: string; idType?: IdType | null; looks?: string } | null | undefined): {
  key: TranslationKey
  values: Record<string, string>
} {
  if (!sow) return { key: 'idCheckUnknown', values: {} }
  const id = sow.tagId
  if (sow.idType === 'ear_tag') return { key: 'idCheckEarTag', values: { id } }
  if (sow.idType === 'ear_notch') return { key: 'idCheckEarNotch', values: { id } }
  if (sow.idType === 'name') {
    return sow.looks?.trim()
      ? { key: 'idCheckNameLooks', values: { id, looks: sow.looks.trim() } }
      : { key: 'idCheckName', values: { id } }
  }
  return { key: 'idCheckUnknown', values: {} }
}
