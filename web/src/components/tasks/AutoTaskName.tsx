import { useState } from 'react'
import { TextField } from '../ui/TextField'
import { useLanguage } from '../../hooks/useLanguage'

interface AutoTaskNameProps {
  /** The name used when nothing is typed, e.g. "Heat check - BELLA". */
  autoName: string
  value: string
  onChange: (value: string) => void
}

/** A task's name for Heat Check / Health Assessment tasks: shown as plain
 *  text ("Task name: Heat check - BELLA") with a small Change link — never an
 *  empty box asking the farmer to type a name. */
export function AutoTaskName({ autoName, value, onChange }: AutoTaskNameProps) {
  const { t } = useLanguage()
  const [editing, setEditing] = useState(value.trim() !== '' && value.trim() !== autoName)

  if (editing) {
    return (
      <TextField
        label={t('heatTaskName')}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={autoName}
        data-testid="auto-task-name-input"
      />
    )
  }
  return (
    <p data-testid="auto-task-name" className="flex flex-wrap items-center gap-2 text-sm text-neutral-600">
      <span>{t('autoTaskName', { name: autoName })}</span>
      <button
        type="button"
        onClick={() => {
          if (!value.trim()) onChange(autoName)
          setEditing(true)
        }}
        className="text-sm font-medium text-emerald-700 hover:underline"
      >
        {t('changeLink')}
      </button>
    </p>
  )
}
