import { useState } from 'react'
import { Modal, ModalFooter } from '../../ui/Modal'
import { DateField } from '../../ui/DateField'
import { Button } from '../../ui/Button'
import { useLanguage } from '../../../hooks/useLanguage'
import { getTodayString } from '../../../lib/dates'
import type { VaccinationRecord } from '../../../lib/types'

/** "Record as done" for an ended cycle's open plan: asks the day it was done
 *  (starts on its planned day, never in the future). */
export function RecordDoneModal({
  record,
  busy,
  minDate,
  onClose,
  onSave,
}: {
  record: VaccinationRecord
  busy: boolean
  minDate?: string
  onClose: () => void
  onSave: (completedDate: string) => void
}) {
  const { t } = useLanguage()
  const today = getTodayString()
  const [date, setDate] = useState(
    record.scheduledDate && record.scheduledDate <= today ? record.scheduledDate : today,
  )
  // Pressed with no date: red under it.
  const [tried, setTried] = useState(false)
  return (
    <Modal open onClose={onClose} title={t('vaxRecordAsDoneTitle', { name: record.name })}>
      <div className="space-y-4 p-6">
        <p className="text-sm text-neutral-600">{t('vaxRecordAsDoneHint')}</p>
        <DateField
          label={t('vaxRecordAsDoneDate')}
          required
          value={date}
          onChange={setDate}
          minDate={minDate}
          maxDate={today}
          error={tried && !date ? t('pickDate') : undefined}
        />
        <ModalFooter>
          <Button fullWidth size="lg" loading={busy} onClick={() => (date ? onSave(date) : setTried(true))}>
            {t('vaxRecordAsDone')}
          </Button>
        </ModalFooter>
      </div>
    </Modal>
  )
}
