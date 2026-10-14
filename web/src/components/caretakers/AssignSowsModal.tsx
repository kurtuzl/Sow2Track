import { useState } from 'react'
import { Check, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { Modal, ModalFooter } from '../ui/Modal'
import { Button } from '../ui/Button'
import { sowApi } from '../../lib/api/sows'
import { useLanguage } from '../../hooks/useLanguage'
import { useSowStages } from '../../hooks/useSowStages'
import { sowStageGroupOf, type SowStage } from '../../lib/vaccinationTimeline'
import { SowStageChip } from '../sows/SowStageChip'
import type { TranslationKey } from '../../lib/i18n/translations'
import type { Caretaker, Sow } from '../../lib/types'

interface Props {
  caretaker: Caretaker
  sows: Sow[]
  /** Every caretaker on the farm — used only to resolve the email shown next
   *  to a sow that's assigned to someone else. */
  caretakers: Caretaker[]
  onClose: () => void
  onAssigned: (sows: Sow[]) => void
}

// Owner-side "Assign Sows" shortcut from an active caretaker's card — lists
// the farm's non-archived sows, pre-checking ones already assigned to this
// caretaker, disabling ones assigned to a *different* caretaker (mirroring
// the Figma prototype's own disabling logic), and diffs the selection
// against the current assignment on save (PATCH /api/sows/:id per changed
// sow — same "one request per selected item" pattern as AssignTaskModal).
export function AssignSowsModal({ caretaker, sows, caretakers, onClose, onAssigned }: Props) {
  const { t } = useLanguage()
  const assignable = sows.filter((s) => !s.archived)
  // In Gestation / Lactating / Open — from each sow's breeding records, the
  // same stages as Sow & Boar Management.
  const stageOf = useSowStages()
  const groupOf = (s: Sow) => {
    const stage = stageOf(s.id)
    return stage ? sowStageGroupOf(stage) : s.status === 'In Gestation' ? 'gestation' : 'open'
  }
  const inGestation = assignable.filter((s) => groupOf(s) === 'gestation')
  const lactating = assignable.filter((s) => groupOf(s) === 'lactating')
  const open = assignable.filter((s) => groupOf(s) === 'open')
  const [selectedIds, setSelectedIds] = useState<string[]>(
    assignable.filter((s) => s.assignedTo === caretaker.id).map((s) => s.id),
  )
  const [submitting, setSubmitting] = useState(false)

  function assignedElsewhereEmail(sow: Sow): string | null {
    if (!sow.assignedTo || sow.assignedTo === caretaker.id) return null
    return caretakers.find((c) => c.id === sow.assignedTo)?.email ?? null
  }

  function toggle(sow: Sow) {
    if (assignedElsewhereEmail(sow)) return
    setSelectedIds((prev) =>
      prev.includes(sow.id) ? prev.filter((x) => x !== sow.id) : [...prev, sow.id],
    )
  }

  async function handleSave() {
    const currentlyMine = assignable
      .filter((s) => s.assignedTo === caretaker.id)
      .map((s) => s.id)
    const toAssign = selectedIds.filter((id) => !currentlyMine.includes(id))
    const toUnassign = currentlyMine.filter((id) => !selectedIds.includes(id))
    if (toAssign.length === 0 && toUnassign.length === 0) {
      onClose()
      return
    }

    setSubmitting(true)
    try {
      const updated = await Promise.all([
        ...toAssign.map((id) => sowApi.update(id, { assignedTo: caretaker.id })),
        ...toUnassign.map((id) => sowApi.update(id, { assignedTo: null })),
      ])
      toast.success(t('sowsAssignedMessage'))
      onAssigned(updated)
      onClose()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotAssignSows'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal open onClose={onClose} title={t('assignSows')} description={caretaker.email}>
      <div className="space-y-4 p-6">
        <p className="text-sm text-neutral-500">{t('selectSowsToAssignHint')}</p>
        {/* What assignment means — Sow Assignment is the single
            responsibility rule (no separate Farrowing Permission). */}
        <div className="flex items-start gap-2 rounded-xl border border-emerald-100 bg-emerald-50/60 px-3.5 py-2.5">
          <ShieldCheck className="mt-0.5 size-4 flex-shrink-0 text-emerald-600" />
          <p className="text-xs leading-relaxed text-emerald-800">{t('assignSowsResponsibilityNote')}</p>
        </div>

        {assignable.length === 0 ? (
          <p className="rounded-xl bg-neutral-50 py-8 text-center text-sm text-neutral-400">
            {t('noAssignableSows')}
          </p>
        ) : (
          <div className="max-h-72 space-y-4 overflow-y-auto">
            <SowSection
              title={t('inGestationSectionTitle')}
              dotClass="bg-emerald-500"
              sows={inGestation}
              selectedIds={selectedIds}
              onToggle={toggle}
              assignedElsewhereEmail={assignedElsewhereEmail}
              stageOf={stageOf}
              t={t}
            />
            <SowSection
              title={t('lactatingSectionTitle')}
              dotClass="bg-pink-500"
              sows={lactating}
              selectedIds={selectedIds}
              onToggle={toggle}
              assignedElsewhereEmail={assignedElsewhereEmail}
              stageOf={stageOf}
              t={t}
            />
            <SowSection
              title={t('openStatus')}
              dotClass="bg-blue-500"
              sows={open}
              selectedIds={selectedIds}
              onToggle={toggle}
              assignedElsewhereEmail={assignedElsewhereEmail}
              stageOf={stageOf}
              t={t}
            />
          </div>
        )}

        <ModalFooter>
          <Button
            type="button"
            fullWidth
            size="lg"
            loading={submitting}
            onClick={() => void handleSave()}
          >
            {t('saveAssignedSows')}
          </Button>
        </ModalFooter>
      </div>
    </Modal>
  )
}

interface SowSectionProps {
  title: string
  /** Tailwind background class for the small section-header status dot. */
  dotClass: string
  sows: Sow[]
  selectedIds: string[]
  onToggle: (sow: Sow) => void
  assignedElsewhereEmail: (sow: Sow) => string | null
  stageOf: (sowId: string) => SowStage | null
  t: (key: TranslationKey, values?: Record<string, string | number>) => string
}

// One "In Gestation" / "Not in Gestation" group — same checkbox-list item as
// before, just partitioned under a compact header so the Owner can tell at a
// glance which sows are currently pregnant. Reads `Sow.status`, the same
// field the Calendar and sow detail views already use — never a separate
// notion of gestation computed here.
function SowSection({
  title,
  dotClass,
  sows,
  selectedIds,
  onToggle,
  assignedElsewhereEmail,
  stageOf,
  t,
}: SowSectionProps) {
  if (sows.length === 0) return null

  return (
    <div>
      <div className="mb-2 flex items-center gap-1.5 px-0.5">
        <span className={`size-2 flex-shrink-0 rounded-full ${dotClass}`} />
        <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">{title}</p>
        <span className="text-xs text-neutral-400">({sows.length})</span>
      </div>
      <ul className="space-y-2">
        {sows.map((sow) => {
          const selected = selectedIds.includes(sow.id)
          const elsewhereEmail = assignedElsewhereEmail(sow)
          return (
            <li key={sow.id}>
              <button
                type="button"
                onClick={() => onToggle(sow)}
                disabled={Boolean(elsewhereEmail)}
                className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left transition-colors ${
                  elsewhereEmail
                    ? 'cursor-not-allowed border-neutral-100 bg-neutral-50 opacity-60'
                    : selected
                      ? 'border-emerald-500 bg-emerald-50'
                      : 'border-neutral-200 hover:bg-neutral-50'
                }`}
              >
                <div
                  className={`mt-0.5 flex size-4 flex-shrink-0 items-center justify-center rounded border transition-colors ${
                    selected ? 'border-emerald-600 bg-emerald-600' : 'border-neutral-300 bg-white'
                  }`}
                >
                  {selected && <Check className="size-2.5 text-white" />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-neutral-900">{sow.tagId}</div>
                  <div className="text-xs text-neutral-500">
                    {sow.breed}
                    {elsewhereEmail && ` · ${t('assignedToOtherCaretaker', { email: elsewhereEmail })}`}
                  </div>
                </div>
                {stageOf(sow.id) && <SowStageChip stage={stageOf(sow.id)!} size="sm" />}
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
