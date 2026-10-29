import { useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { taskApi } from '../../lib/api/tasks'
import { useLanguage } from '../../hooks/useLanguage'
import { VACCINATION_CATEGORY, VACCINATION_RECORD_ACTION } from '../../lib/vaccinationRecordTasks'
import type { Breeding, Caretaker, VaccinationRecord } from '../../lib/types'
import { Button } from '../ui/Button'
import { Modal, ModalFooter } from '../ui/Modal'
import { WhoBox, type WhoView } from '../ui/WhoBox'
import { WhoPicker } from '../tasks/WhoPicker'

interface Props {
  breeding: Breeding
  sowTag: string
  /** Her litter's Weaning plan (made at farrowing). */
  plan: VaccinationRecord | null
  caretakers: Caretaker[]
  /** The plan's task changed: reload the plans. */
  onChanged: () => void
  /** A different look for who weans her (the Sow page's Now card). */
  renderWho?: (who: WhoView) => ReactNode
}

/** "Who will wean her?" — You (default), unless you give her Weaning to a
 *  caretaker (any active one of the farm): then it's their task — they get
 *  its reminder and can record the weaning. The same line and window as
 *  "Farrows her"; underneath it's the Weaning plan's task, the same as
 *  "Assign to caretaker" in Vaccination & Care (either shows in the other). */
export function WeaningHandlerLine({ breeding, sowTag, plan, caretakers, onChanged, renderWho }: Props) {
  const { t } = useLanguage()
  const [open, setOpen] = useState(false)
  const [who, setWho] = useState('')
  const [saving, setSaving] = useState(false)
  const active = caretakers.filter((c) => c.status === 'active')
  const task = plan?.task && !plan.task.completed ? plan.task : null
  const weaner = task ? (active.find((c) => c.id === task.assignedTo) ?? null) : null
  const weanerName = task ? (weaner?.name ?? task.assigneeName ?? t('caretakerRoleWord')) : null
  // No plan to give (nothing to wean, or already done): nothing to show.
  if (!plan || plan.completed || !plan.scheduledDate) return null

  function start() {
    setWho(task?.assignedTo ?? '')
    setOpen(true)
  }

  async function save() {
    if (!plan) return
    const picked = active.find((c) => c.id === who) ?? null
    // Nothing changed: just close.
    if ((picked?.id ?? null) === (task?.assignedTo ?? null)) {
      setOpen(false)
      return
    }
    setSaving(true)
    try {
      if (task) await taskApi.remove(task.id)
      if (picked) {
        await taskApi.create({
          title: t('weanTaskTitle', { sow: sowTag }),
          description: '',
          category: VACCINATION_CATEGORY,
          sowId: breeding.sowId,
          dueDate: plan.scheduledDate!,
          dueTime: '09:00',
          assignedTo: picked.id,
          action: VACCINATION_RECORD_ACTION,
          vaccinationRecordId: plan.id,
        })
      }
      toast.success(
        picked ? t('weaningHandedToast', { name: picked.name, sow: sowTag }) : t('weaningTakenToast', { sow: sowTag }),
      )
      setOpen(false)
      onChanged()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotCreateTask'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div data-testid={`weaning-handler-${breeding.id}`}>
      {renderWho ? (
        renderWho({
          name: weanerName ?? t('heatWhoNobody'),
          given: Boolean(task),
          action:
            task || active.length > 0
              ? { label: task ? t('changeLink') : t('heatWhoChoose'), onClick: start, testId: `weaning-switch-${breeding.id}` }
              : null,
        })
      ) : (
      <WhoBox
        compact
        testId={`weaning-who-${breeding.id}`}
        title={t('weansHerLabel')}
        given={Boolean(task)}
        valueTestId={`weaning-who-value-${breeding.id}`}
        value={weanerName ?? t('heatWhoNobody')}
        button={
          task || active.length > 0
            ? {
                kind: task ? 'change' : 'give',
                label: task ? t('changeLink') : t('heatWhoChoose'),
                onClick: start,
                testId: `weaning-switch-${breeding.id}`,
              }
            : null
        }
      />
      )}

      {open && (
        <Modal open onClose={() => setOpen(false)} title={t('weaningWhoTitle')} description={sowTag}>
          <div className="space-y-3 p-6" data-testid={`weaning-give-${breeding.id}`}>
            <WhoPicker
              caretakers={active.map((c) => ({ id: c.id, name: c.name }))}
              value={who}
              onChange={setWho}
              disabled={saving}
            />
            <p className="text-xs text-neutral-500">{t('weaningGiveHelp')}</p>
            <ModalFooter>
              <div className="flex gap-2">
                <Button
                  type="button"
                  className="flex-1"
                  loading={saving}
                  disabled={saving}
                  onClick={() => void save()}
                  data-testid={`weaning-save-${breeding.id}`}
                >
                  {t('save')}
                </Button>
                <Button type="button" variant="ghost" className="flex-1" onClick={() => setOpen(false)}>
                  {t('cancel')}
                </Button>
              </div>
            </ModalFooter>
          </div>
        </Modal>
      )}
    </div>
  )
}
