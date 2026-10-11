import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Check, ChevronDown, Search, X } from 'lucide-react'
import { toast } from 'sonner'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import { TextField } from '../ui/TextField'
import { TextArea } from '../ui/TextArea'
import { DateField } from '../ui/DateField'
import { TASK_CATEGORY_OPTIONS } from '../../lib/taskCategories'
import { taskApi } from '../../lib/api/tasks'
import { getTodayString } from '../../lib/dates'
import { taskSowIneligibility } from '../../lib/taskSowEligibility'
import { useLanguage } from '../../hooks/useLanguage'
import { useSowStages } from '../../hooks/useSowStages'
import { SowStageChip } from '../sows/SowStageChip'
import { HealthAssessmentTaskToggle } from './HealthAssessmentTaskToggle'
import {
  HEALTH_MONITORING_CATEGORY,
  healthAssessmentTaskError,
} from '../../lib/healthAssessmentTasks'
import type { Caretaker, Sow, Task, TaskCategory } from '../../lib/types'

interface CreateTaskModalProps {
  sows: Sow[]
  /** For the "Assign to" dropdown — the Owner's full caretaker list; this
   *  component filters it down to active-only itself (see `assignable`
   *  below). Issue 11 — only an active caretaker may receive a task; a
   *  pending or declined relationship's id already exists from the moment
   *  of invitation, but is not assignable. */
  caretakers: Caretaker[]
  onClose: () => void
  /** Fires once per created task — one task per selected sow, none selected → one unassigned task. */
  onCreated: (tasks: Task[]) => void
}

// Figma Make `CreateTaskModal`: title, category, a searchable multi-select of
// active sows (creates one task per selected sow), description, due date + time.
export function CreateTaskModal({ sows, caretakers, onClose, onCreated }: CreateTaskModalProps) {
  const { t } = useLanguage()
  const activeSows = sows.filter((s) => !s.archived)
  const assignable = caretakers.filter((c) => c.status === 'active')

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [dueDate, setDueDate] = useState(getTodayString())
  const [dueTime, setDueTime] = useState('09:00')
  const [category, setCategory] = useState<TaskCategory>('general')
  const [assignedTo, setAssignedTo] = useState('')
  const [selectedSowIds, setSelectedSowIds] = useState<string[]>([])
  const [sowSearch, setSowSearch] = useState('')
  const [showSowDropdown, setShowSowDropdown] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [errors, setErrors] = useState<{ title?: string; dueDate?: string; sow?: string }>({})
  // Health Assessment task(s) — one per selected sow, each completed by the
  // assigned caretaker submitting that sow's Health Risk Assessment.
  const [isHealthAssessment, setIsHealthAssessment] = useState(false)
  const healthAssessment = isHealthAssessment && category === HEALTH_MONITORING_CATEGORY
  const dropdownRef = useRef<HTMLDivElement>(null)
  // Each sow's stage tag (In Gestation / Lactating / Open).
  const stageOf = useSowStages()

  const filteredSows = activeSows.filter(
    (s) =>
      s.tagId.toLowerCase().includes(sowSearch.toLowerCase()) ||
      s.breed.toLowerCase().includes(sowSearch.toLowerCase()),
  )
  // Related Sows are listed in sections by caretaker assignment; for Health
  // Monitoring the Assigned section is split into In Gestation / Open.
  const assignedSows = filteredSows.filter((s) => s.assignedTo)
  const notAssignedSows = filteredSows.filter((s) => !s.assignedTo)
  const isHealthMonitoring = category === HEALTH_MONITORING_CATEGORY
  const sowSections: { key: string; heading: string; sows: Sow[] }[] = isHealthMonitoring
    ? [
        {
          key: 'assigned-in-gestation',
          heading: `${t('assignedSowsLabel')} · ${t('inGestation')}`,
          sows: assignedSows.filter((s) => s.status === 'In Gestation'),
        },
        {
          key: 'assigned-open',
          heading: `${t('assignedSowsLabel')} · ${t('openStatus')}`,
          sows: assignedSows.filter((s) => s.status !== 'In Gestation'),
        },
        { key: 'not-assigned', heading: t('notAssignedSowsLabel'), sows: notAssignedSows },
      ]
    : [
        { key: 'assigned', heading: t('assignedSowsLabel'), sows: assignedSows },
        { key: 'not-assigned', heading: t('notAssignedSowsLabel'), sows: notAssignedSows },
      ]
  const selectedCaretaker = assignable.find((c) => c.id === assignedTo)
  const caretakerName = (id: string | null | undefined) =>
    caretakers.find((c) => c.id === id)?.name ?? ''

  // Health Monitoring: only the selected caretaker's sows (caretakers can
  // only assess their own assigned sows), and only In Gestation (Health
  // Assessment needs an active gestation). Other categories: any sow.
  const isSelectable = (sow: Sow) => taskSowIneligibility(sow, category, assignedTo) === null

  /** Drops selections a new category/caretaker no longer allows. */
  function pruneSelection(cat: TaskCategory, caretakerId: string) {
    setSelectedSowIds((prev) =>
      prev.filter((id) => {
        const sow = activeSows.find((s) => s.id === id)
        return sow ? taskSowIneligibility(sow, cat, caretakerId) === null : false
      }),
    )
  }

  useEffect(() => {
    function handler(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setShowSowDropdown(false)
        setSowSearch('')
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  function toggleSow(sowId: string) {
    const sow = activeSows.find((s) => s.id === sowId)
    if (sow && !isSelectable(sow) && !selectedSowIds.includes(sowId)) return
    setSelectedSowIds((prev) =>
      prev.includes(sowId) ? prev.filter((id) => id !== sowId) : [...prev, sowId],
    )
  }

  const selectAll = () => setSelectedSowIds(filteredSows.filter((s) => isSelectable(s)).map((s) => s.id))
  const clearAll = () => setSelectedSowIds([])

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const nextErrors: { title?: string; dueDate?: string; sow?: string } = {}
    // A Health Assessment task may leave the title blank — each task then
    // defaults to "Health Assessment - <its sow's tag>".
    if (!title.trim() && !healthAssessment) nextErrors.title = t('taskTitleRequired')
    if (!dueDate) nextErrors.dueDate = t('dueDateRequired')
    if (healthAssessment) {
      const invalid = healthAssessmentTaskError(activeSows, selectedSowIds, assignedTo || null)
      if (invalid) nextErrors.sow = t(invalid.key, { sow: invalid.sow ?? '' })
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      return
    }
    setErrors({})

    const base = {
      title: title.trim(),
      description: description.trim(),
      category,
      dueDate,
      dueTime,
      assignedTo: assignedTo || null,
      ...(healthAssessment ? { action: 'health_assessment' as const } : {}),
    }
    const titleFor = (sowId: string) =>
      base.title ||
      t('healthAssessmentTaskDefaultTitle', {
        sow: activeSows.find((s) => s.id === sowId)?.tagId ?? '',
      })

    setSubmitting(true)
    try {
      const created =
        selectedSowIds.length === 0
          ? [await taskApi.create(base)]
          : await Promise.all(
              selectedSowIds.map((sowId) => taskApi.create({ ...base, title: titleFor(sowId), sowId })),
            )
      toast.success(
        created.length > 1
          ? t('tasksCreatedSuccess', { n: created.length })
          : t('taskCreatedSuccess'),
      )
      onCreated(created)
      onClose()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotCreateTask'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal open onClose={onClose} title={t('createTask')}>
      {/* The fields scroll inside the Modal panel's single scroll
       *  container (see `../ui/Modal`); the submit button sits in its own
       *  sticky footer below them — the same `sticky` technique the
       *  panel's own header already uses — so it's always visible without
       *  scrolling past a long field list (e.g. several selected sows). */}
      <form onSubmit={handleSubmit} noValidate>
        <div className="space-y-5 p-6">
          <TextField
            label={
              <>
                {t('taskTitleLabel')} <span className="text-red-500">*</span>
              </>
            }
            required
            error={errors.title}
            value={title}
            onChange={(e) => {
              setTitle(e.target.value)
              setErrors((p) => ({ ...p, title: undefined }))
            }}
            placeholder={t('taskTitlePlaceholder')}
          />

          <div>
            <label
              htmlFor="task-category"
              className="mb-1.5 block text-sm font-medium text-neutral-700"
            >
              {t('categoryLabel')}
            </label>
            <select
              id="task-category"
              value={category}
              onChange={(e) => {
                const next = e.target.value as TaskCategory
                setCategory(next)
                pruneSelection(next, assignedTo)
              }}
              className="block w-full rounded-xl border border-neutral-300 bg-white px-4 py-3 text-sm text-neutral-900 transition focus:border-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              {TASK_CATEGORY_OPTIONS.filter((option) => option.value !== 'vaccination').map((option) => (
                <option key={option.value} value={option.value}>
                  {t(option.labelKey)}
                </option>
              ))}
            </select>
          </div>

          <HealthAssessmentTaskToggle
            category={category}
            checked={isHealthAssessment}
            onChange={(checked) => {
              setIsHealthAssessment(checked)
              setErrors((p) => ({ ...p, sow: undefined }))
            }}
          />

          <div>
            <label
              htmlFor="task-assigned-to"
              className="mb-1.5 block text-sm font-medium text-neutral-700"
            >
              {t('assignTo')} <span className="font-normal text-neutral-400">({t('optional')})</span>
            </label>
            <select
              id="task-assigned-to"
              value={assignedTo}
              onChange={(e) => {
                setAssignedTo(e.target.value)
                pruneSelection(category, e.target.value)
              }}
              className="block w-full rounded-xl border border-neutral-300 bg-white px-4 py-3 text-sm text-neutral-900 transition focus:border-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="">{t('unassignedLabel')}</option>
              {assignable.map((caretaker) => (
                <option key={caretaker.id} value={caretaker.id}>
                  {caretaker.name}
                </option>
              ))}
            </select>
          </div>

          {/* Related Sows — multi-select */}
          <div ref={dropdownRef} className="relative">
            <label className="mb-1.5 block text-sm font-medium text-neutral-700">
              {t('relatedSowsLabel')} <span className="font-normal text-neutral-400">({t('optional')})</span>
            </label>

            <button
              type="button"
              onClick={() => setShowSowDropdown((v) => !v)}
              className={`flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left text-sm transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent ${
                showSowDropdown
                  ? 'border-emerald-500 ring-2 ring-emerald-500'
                  : 'border-neutral-300 hover:border-neutral-400'
              }`}
            >
              <span className={selectedSowIds.length === 0 ? 'text-neutral-400' : 'text-neutral-900'}>
                {selectedSowIds.length === 0
                  ? t('selectSowsPlaceholder')
                  : t(
                      selectedSowIds.length === 1 ? 'sowsSelectedCountOne' : 'sowsSelectedCountMany',
                      { n: selectedSowIds.length },
                    )}
              </span>
              <ChevronDown
                className={`size-4 flex-shrink-0 text-neutral-400 transition-transform ${
                  showSowDropdown ? 'rotate-180' : ''
                }`}
              />
            </button>

            {selectedSowIds.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {selectedSowIds.map((id) => {
                  const sow = activeSows.find((s) => s.id === id)
                  if (!sow) return null
                  return (
                    <span
                      key={id}
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 py-1 pl-2.5 pr-1 text-xs font-medium text-emerald-700"
                    >
                      {sow.tagId}
                      <button
                        type="button"
                        onClick={() => toggleSow(id)}
                        className="rounded p-0.5 transition-colors hover:bg-emerald-100"
                        aria-label={t('removeSowAria', { tag: sow.tagId })}
                      >
                        <X className="size-3" />
                      </button>
                    </span>
                  )
                })}
              </div>
            )}

            {errors.sow && <p role="alert" className="mt-1.5 text-xs text-red-600">{errors.sow}</p>}

            {showSowDropdown && (
              <div className="absolute left-0 right-0 z-20 mt-1 overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-lg">
                <div className="space-y-2 border-b border-neutral-100 p-2.5">
                  <div className="relative">
                    <Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-neutral-400" />
                    <input
                      type="text"
                      value={sowSearch}
                      onChange={(e) => setSowSearch(e.target.value)}
                      placeholder={t('searchSowsPlaceholder')}
                      className="w-full rounded-lg border border-neutral-200 py-1.5 pl-8 pr-3 text-xs focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:border-transparent"
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={selectAll}
                      className="flex-1 rounded-lg bg-emerald-50 py-1.5 text-xs font-medium text-emerald-700 transition-colors hover:bg-emerald-100"
                    >
                      {t('selectAll')}
                    </button>
                    <button
                      type="button"
                      onClick={clearAll}
                      className="flex-1 rounded-lg bg-neutral-50 py-1.5 text-xs font-medium text-neutral-600 transition-colors hover:bg-neutral-100"
                    >
                      {t('clearAll')}
                    </button>
                  </div>
                </div>

                {isHealthMonitoring && (
                  <p
                    data-testid="health-sow-restriction"
                    className="space-y-0.5 border-b border-amber-100 bg-amber-50 px-4 py-2 text-xs text-amber-800"
                  >
                    {selectedCaretaker && (
                      <span className="block">{t('healthSowRestrictionNote', { name: selectedCaretaker.name })}</span>
                    )}
                    <span className="block">{t('healthSowNotInGestation')}</span>
                  </p>
                )}

                <ul className="max-h-60 overflow-y-auto">
                  {filteredSows.length === 0 ? (
                    <li className="px-4 py-4 text-center text-xs text-neutral-400">{t('noSowsFoundShort')}</li>
                  ) : (
                    sowSections.flatMap(({ key, heading, sows: group }) => [
                      <li
                        key={`heading-${key}`}
                        data-testid={`sow-section-${key}`}
                        className="sticky top-0 z-10 bg-neutral-50 px-4 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-neutral-500"
                      >
                        {heading} ({group.length})
                      </li>,
                      ...group.map((sow) => {
                        const selected = selectedSowIds.includes(sow.id)
                        const reason = taskSowIneligibility(sow, category, assignedTo)
                        const selectable = reason === null
                        const owner = caretakerName(sow.assignedTo)
                        const status = reason
                          ? t(reason, { name: selectedCaretaker?.name ?? '' })
                          : sow.assignedTo
                            ? t('assignedToBadge', { name: owner || '—' })
                            : t('sowNotAssignedBadge')
                        return (
                          <li key={sow.id}>
                            <button
                              type="button"
                              onClick={() => toggleSow(sow.id)}
                              disabled={!selectable}
                              aria-disabled={!selectable}
                              title={selectable ? undefined : status}
                              data-testid={`sow-option-${sow.id}`}
                              className={`flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors ${
                                selectable ? 'hover:bg-neutral-50' : 'cursor-not-allowed opacity-50'
                              }`}
                            >
                              <div
                                className={`flex size-4 flex-shrink-0 items-center justify-center rounded border transition-colors ${
                                  selected ? 'border-emerald-600 bg-emerald-600' : 'border-neutral-300 bg-white'
                                }`}
                              >
                                {selected && <Check className="size-2.5 text-white" />}
                              </div>
                              <div className="min-w-0 flex-1">
                                <span className="text-sm font-medium text-neutral-900">{sow.tagId}</span>
                                <span className="ml-1.5 text-xs text-neutral-400">· {sow.breed || '—'}</span>
                                <div
                                  className={`text-[11px] ${selectable ? 'text-neutral-500' : 'font-medium text-amber-700'}`}
                                >
                                  {status}
                                </div>
                              </div>
                              {stageOf(sow.id) ? (
                                <SowStageChip stage={stageOf(sow.id)!} size="sm" />
                              ) : (
                                <span
                                  className={`flex-shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                                    sow.status === 'In Gestation'
                                      ? 'bg-emerald-50 text-emerald-700'
                                      : 'bg-blue-50 text-blue-700'
                                  }`}
                                >
                                  {t(sow.status === 'In Gestation' ? 'inGestation' : 'openStatus')}
                                </span>
                              )}
                            </button>
                          </li>
                        )
                      }),
                    ])
                  )}
                </ul>
              </div>
            )}
          </div>

          <TextArea
            label={t('descriptionOptional')}
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t('addMoreDetailsPlaceholder')}
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <DateField
              label={t('dueDateStar')}
              required
              error={errors.dueDate}
              value={dueDate}
              onChange={(value) => {
                setDueDate(value)
                setErrors((p) => ({ ...p, dueDate: undefined }))
              }}
            />
            <div>
              <label
                htmlFor="task-due-time"
                className="mb-1.5 block text-sm font-medium text-neutral-700"
              >
                {t('timeLabel')}
              </label>
              <input
                id="task-due-time"
                type="time"
                required
                value={dueTime}
                onChange={(e) => setDueTime(e.target.value)}
                className="block w-full rounded-xl border border-neutral-300 bg-white px-4 py-3 text-sm text-neutral-900 transition focus:border-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>
        </div>

        {/* Sticky footer — mirrors the Modal header's own `sticky top-0`
         *  treatment, so Save/Create stays reachable without scrolling
         *  even when the field list above grows tall. */}
        <div className="sticky bottom-0 z-10 border-t border-neutral-200 bg-white px-6 py-4">
          <Button type="submit" fullWidth size="lg" loading={submitting}>
            {selectedSowIds.length > 1
              ? t('createTasksCount', { n: selectedSowIds.length })
              : t('createTask')}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
