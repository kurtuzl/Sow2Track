import { useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { useLanguage } from '../../hooks/useLanguage'
import { breedingApi } from '../../lib/api/breedings'
import { Modal, ModalFooter } from '../ui/Modal'
import { Button } from '../ui/Button'
import { WhoPicker } from '../tasks/WhoPicker'
import { WhoBox, type WhoView } from '../ui/WhoBox'
import type { Breeding, Caretaker } from '../../lib/types'

interface FarrowingSwitchProps {
  breeding: Breeding
  /** Kept for callers (no sow assignment any more — any caretaker can farrow her). */
  assignedTo?: string | null
  caretakers: Caretaker[]
  /** Kept for callers. */
  breedings?: Breeding[]
  onChanged: () => void
  /** A different look for who farrows her (the Sow page's Now card); the
   *  pick window and saving stay the same. */
  renderWho?: (who: WhoView) => ReactNode
}

/** "Who will farrow her?" — You (default), unless you give it to a caretaker
 *  (any active one of the farm): then they get the farrowing reminders and
 *  can record it. One button ("Give to caretaker ›" / "Change ›") opens the
 *  same "Who will do it?" window as everywhere else; picking Me takes it
 *  back. With no caretakers it's just yours. */
export function FarrowingSwitch({ breeding, caretakers, onChanged, renderWho }: FarrowingSwitchProps) {
  const { t } = useLanguage()
  const [open, setOpen] = useState(false)
  const [who, setWho] = useState('')
  const [saving, setSaving] = useState(false)
  const active = caretakers.filter((c) => c.status === 'active')
  const farrower = active.find((c) => c.id === breeding.farrowingCaretakerId) ?? null

  function start() {
    setWho(farrower?.id ?? '')
    setOpen(true)
  }

  async function save() {
    const picked = active.find((c) => c.id === who) ?? null
    // Nothing changed: just close.
    if ((picked?.id ?? null) === (farrower?.id ?? null)) {
      setOpen(false)
      return
    }
    setSaving(true)
    try {
      await breedingApi.setFarrowingHandler(breeding.id, picked ? picked.id : null)
      toast.success(
        picked
          ? t('farrowingHandedToast', { name: picked.name, sow: breeding.sowNumber })
          : t('farrowingTakenToast', { sow: breeding.sowNumber }),
      )
      setOpen(false)
      onChanged()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotUpdateSow'))
    } finally {
      setSaving(false)
    }
  }

  return (
    // The shared "who" box: white = yours, green = given to a caretaker.
    // Green "Give to caretaker" (something to do); calm grey "Change" once
    // given — like the heat check and Next check.
    <div>
      {renderWho ? (
        renderWho({
          name: farrower ? farrower.name : t('heatWhoNobody'),
          given: Boolean(farrower),
          action:
            farrower || active.length > 0
              ? { label: farrower ? t('changeLink') : t('heatWhoChoose'), onClick: start, testId: `farrowing-switch-${breeding.id}` }
              : null,
        })
      ) : (
      <WhoBox
        compact
        testId={`farrowing-who-${breeding.id}`}
        title={t('farrowingWhoLabel')}
        given={Boolean(farrower)}
        valueTestId={`farrowing-who-value-${breeding.id}`}
        value={
          <>
            {farrower ? farrower.name : t('heatWhoNobody')}
            {active.length === 0 && (
              <span className="font-normal text-neutral-500">
                {' · '}
                {t('heatNoCaretakerNote')}
              </span>
            )}
          </>
        }
        note={farrower ? t('farrowGivenNote', { name: farrower.name }) : t('farrowMineNote')}
        button={
          farrower || active.length > 0
            ? {
                kind: farrower ? 'change' : 'give',
                label: farrower ? t('changeLink') : t('heatWhoChoose'),
                onClick: start,
                testId: `farrowing-switch-${breeding.id}`,
              }
            : null
        }
      />
      )}

      {open && (
        <Modal open onClose={() => setOpen(false)} title={t('farrowingWhoTitle')} description={breeding.sowNumber}>
          <div className="space-y-3 p-6" data-testid={`farrowing-give-${breeding.id}`}>
            <WhoPicker
              caretakers={active.map((c) => ({ id: c.id, name: c.name }))}
              value={who}
              onChange={setWho}
              disabled={saving}
            />
            <p className="text-xs text-neutral-500">{t('farrowingGiveHelp')}</p>
            <ModalFooter>
              <div className="flex gap-2">
                <Button
                  type="button"
                  className="flex-1"
                  loading={saving}
                  disabled={saving}
                  onClick={() => void save()}
                  data-testid={`farrowing-save-${breeding.id}`}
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

/** On a gestation card: who will farrow THIS sow. */
export function FarrowingHandlerLine(props: FarrowingSwitchProps) {
  return (
    <div data-testid={`farrowing-handler-${props.breeding.id}`}>
      <FarrowingSwitch {...props} />
    </div>
  )
}
