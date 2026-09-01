import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, ChevronLeft, ChevronRight, Filter, Lightbulb, PiggyBank, X } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { sowApi } from '../../lib/api/sows'
import { breedingApi } from '../../lib/api/breedings'
import { taskApi } from '../../lib/api/tasks'
import { gestationDay, gestationProgress } from '../../lib/gestation'
import { formatDate, getManilaNow, toISODate } from '../../lib/dates'
import {
  CALENDAR_FILTER_TABS,
  CALENDAR_LEGEND,
  categoryConfig,
  tabClasses,
  type CalendarFilterKey,
} from '../../lib/taskCategories'
import type { Breeding, Sow, Task } from '../../lib/types'

interface CalEvent {
  id: string
  type: 'farrowing' | 'task'
  date: string
  primary: string
  secondary: string
  category: string
  sourceId: string
  sowId?: string | null
}

function buildGrid(year: number, month: number): { date: Date; isCurrentMonth: boolean }[] {
  const firstDay = new Date(year, month, 1)
  const lastDay = new Date(year, month + 1, 0)
  const startDow = firstDay.getDay()
  const daysInMonth = lastDay.getDate()
  const prevLast = new Date(year, month, 0).getDate()
  const cells: { date: Date; isCurrentMonth: boolean }[] = []

  for (let i = startDow - 1; i >= 0; i--) {
    cells.push({ date: new Date(year, month - 1, prevLast - i), isCurrentMonth: false })
  }
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({ date: new Date(year, month, d), isCurrentMonth: true })
  }
  const rem = cells.length % 7 === 0 ? 0 : 7 - (cells.length % 7)
  for (let d = 1; d <= rem; d++) {
    cells.push({ date: new Date(year, month + 1, d), isCurrentMonth: false })
  }
  return cells
}

// Figma Make `Calendar` page: a monthly grid + an "Upcoming Events" sidebar,
// both built from live breedings (farrowing-due events) and tasks (due-date
// events) — no separate calendar-events collection.
export function CalendarPage() {
  const [sows, setSows] = useState<Sow[]>([])
  const [breedings, setBreedings] = useState<Breeding[]>([])
  const [tasks, setTasks] = useState<Task[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [errorMessage, setErrorMessage] = useState('')

  const [currentDate, setCurrentDate] = useState(getManilaNow())
  const [activeFilter, setActiveFilter] = useState<CalendarFilterKey>('all')
  const [selectedEvent, setSelectedEvent] = useState<CalEvent | null>(null)
  const [showAllSidebar, setShowAllSidebar] = useState(false)
  const [showSidebarFilter, setShowSidebarFilter] = useState(false)
  const filterRef = useRef<HTMLDivElement>(null)

  const loadData = useCallback(async () => {
    try {
      const [sowList, breedingList, taskList] = await Promise.all([
        sowApi.list(),
        breedingApi.list(),
        taskApi.list(),
      ])
      setSows(sowList)
      setBreedings(breedingList)
      setTasks(taskList)
      setStatus('ready')
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not load calendar data.')
      setStatus('error')
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadData()
  }, [loadData])

  useEffect(() => {
    if (!showSidebarFilter) return
    function handler(event: MouseEvent) {
      if (filterRef.current && !filterRef.current.contains(event.target as Node)) {
        setShowSidebarFilter(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [showSidebarFilter])

  function retry() {
    setStatus('loading')
    void loadData()
  }

  const todayStr = useMemo(() => toISODate(getManilaNow()), [])
  const year = currentDate.getFullYear()
  const month = currentDate.getMonth()
  const cells = useMemo(() => buildGrid(year, month), [year, month])

  function navigateMonth(dir: 'prev' | 'next') {
    setCurrentDate(new Date(year, month + (dir === 'next' ? 1 : -1), 1))
  }
  function goToToday() {
    setCurrentDate(getManilaNow())
  }

  const breedingToEvent = useCallback(
    (b: Breeding): CalEvent => ({
      id: `f-${b.id}`,
      type: 'farrowing',
      date: b.expectedFarrowingDate,
      primary: b.sowNumber,
      secondary: 'Farrowing Due',
      category: 'farrowing',
      sourceId: b.id,
    }),
    [],
  )

  const taskToEvent = useCallback(
    (t: Task): CalEvent => {
      const relatedSow = t.sowId ? sows.find((s) => s.id === t.sowId) : null
      return {
        id: `t-${t.id}`,
        type: 'task',
        date: t.dueDate,
        primary: relatedSow ? relatedSow.tagId : t.title,
        secondary: relatedSow ? t.title : categoryConfig(t.category).label,
        category: t.category || 'general',
        sourceId: t.id,
        sowId: t.sowId,
      }
    },
    [sows],
  )

  const matchesFilter = useCallback(
    (event: CalEvent) => activeFilter === 'all' || event.category === activeFilter,
    [activeFilter],
  )

  const getEventsForDate = useCallback(
    (dateStr: string): CalEvent[] => {
      const events: CalEvent[] = []
      breedings.forEach((b) => {
        if (!b.completed && b.expectedFarrowingDate === dateStr) events.push(breedingToEvent(b))
      })
      tasks.forEach((t) => {
        if (!t.completed && t.dueDate === dateStr) events.push(taskToEvent(t))
      })
      return events.filter(matchesFilter)
    },
    [breedings, tasks, breedingToEvent, taskToEvent, matchesFilter],
  )

  const allEvents = useMemo(() => {
    const events: CalEvent[] = []
    breedings.forEach((b) => {
      if (!b.completed) events.push(breedingToEvent(b))
    })
    tasks.forEach((t) => {
      if (!t.completed) events.push(taskToEvent(t))
    })
    return events.filter(matchesFilter).sort((a, b) => a.date.localeCompare(b.date))
  }, [breedings, tasks, breedingToEvent, taskToEvent, matchesFilter])

  const groupedSidebar = useMemo(() => {
    const groups: Record<string, CalEvent[]> = {}
    allEvents.forEach((e) => {
      if (!groups[e.date]) groups[e.date] = []
      groups[e.date].push(e)
    })
    return groups
  }, [allEvents])

  const sortedSidebarDates = Object.keys(groupedSidebar).sort()
  const visibleSidebarDates = showAllSidebar ? sortedSidebarDates : sortedSidebarDates.slice(0, 5)

  const monthName = currentDate.toLocaleString('default', { month: 'long', year: 'numeric' })

  const formatSidebarDate = (dateStr: string) =>
    new Date(`${dateStr}T00:00:00`).toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    })

  const selBreeding =
    selectedEvent?.type === 'farrowing'
      ? (breedings.find((b) => b.id === selectedEvent.sourceId) ?? null)
      : null
  const selTask =
    selectedEvent?.type === 'task' ? (tasks.find((t) => t.id === selectedEvent.sourceId) ?? null) : null
  const selSow = selTask?.sowId ? (sows.find((s) => s.id === selTask.sowId) ?? null) : null

  return (
    <div className="min-h-full bg-neutral-50">
      <div className="flex items-start justify-between gap-6 px-8 py-5">
        <div>
          <h1 className="text-2xl font-bold text-neutral-900">Gestation Calendar</h1>
          <p className="mt-0.5 text-sm text-neutral-500">
            Track upcoming farrowings and task schedules.
          </p>
        </div>
        <div className="mt-1 grid flex-shrink-0 grid-cols-3 gap-x-6 gap-y-1.5">
          {CALENDAR_LEGEND.map((l) => (
            <div key={l.label} className="flex items-center gap-2">
              <div className={`size-2.5 flex-shrink-0 rounded-full ${l.dotClass}`} />
              <span className="text-xs text-neutral-600">{l.label}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="px-8 pb-8">
        {status === 'loading' && (
          <div className="flex items-center justify-center gap-3 py-12 text-sm text-neutral-500">
            <span
              aria-hidden="true"
              className="h-5 w-5 animate-spin rounded-full border-2 border-emerald-500 border-r-transparent"
            />
            Loading calendar…
          </div>
        )}

        {status === 'error' && (
          <div className="py-12 text-center">
            <p className="text-sm text-neutral-600">{errorMessage}</p>
            <Button variant="outline" size="sm" className="mt-4" onClick={retry}>
              Try again
            </Button>
          </div>
        )}

        {status === 'ready' && (
          <>
            <div className="flex items-start gap-4">
              {/* Calendar card */}
              <div className="min-w-0 flex-1 rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
                <div className="mb-4 flex items-center gap-3">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={goToToday}
                      className="rounded-lg border border-emerald-500 px-4 py-1.5 text-sm font-medium text-emerald-700 transition-colors hover:bg-emerald-50"
                    >
                      Today
                    </button>
                    <button
                      type="button"
                      onClick={() => navigateMonth('prev')}
                      className="rounded-lg p-1.5 transition-colors hover:bg-neutral-100"
                    >
                      <ChevronLeft className="size-4 text-neutral-600" />
                    </button>
                    <button
                      type="button"
                      onClick={() => navigateMonth('next')}
                      className="rounded-lg p-1.5 transition-colors hover:bg-neutral-100"
                    >
                      <ChevronRight className="size-4 text-neutral-600" />
                    </button>
                  </div>
                  <div className="flex flex-1 justify-center">
                    <span className="flex items-center gap-1.5 rounded-lg px-3 py-1 text-lg font-semibold text-neutral-900">
                      {monthName}
                      <ChevronDown className="size-4 text-neutral-500" />
                    </span>
                  </div>
                </div>

                <div className="mb-4 flex flex-wrap items-center gap-2">
                  {CALENDAR_FILTER_TABS.map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setActiveFilter(tab.key)}
                      className={`whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${tabClasses(
                        tab.key,
                        activeFilter === tab.key,
                      )}`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="mb-0.5 grid grid-cols-7 border-b border-neutral-100">
                  {['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'].map((d) => (
                    <div
                      key={d}
                      className="pb-2.5 text-center text-[11px] font-semibold tracking-wide text-neutral-400"
                    >
                      {d}
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-7">
                  {cells.map((cell, i) => {
                    const dateStr = toISODate(cell.date)
                    const events = getEventsForDate(dateStr)
                    const isToday = dateStr === todayStr
                    const rightBorder = (i + 1) % 7 !== 0
                    const rowIndex = Math.floor(i / 7)
                    const totalRows = Math.ceil(cells.length / 7)
                    const bottomBorder = rowIndex < totalRows - 1

                    return (
                      <div
                        key={dateStr}
                        className={`min-h-[110px] p-2 ${rightBorder ? 'border-r' : ''} ${
                          bottomBorder ? 'border-b' : ''
                        } border-neutral-100 ${!cell.isCurrentMonth ? 'bg-neutral-50/50' : ''}`}
                      >
                        <div className="mb-1.5">
                          <span
                            className={`inline-flex size-7 items-center justify-center rounded-full text-sm font-semibold ${
                              isToday
                                ? 'bg-emerald-500 text-white'
                                : cell.isCurrentMonth
                                  ? 'text-neutral-800'
                                  : 'text-neutral-300'
                            }`}
                          >
                            {cell.date.getDate()}
                          </span>
                        </div>

                        <div className="space-y-0.5">
                          {events.slice(0, 3).map((event) => {
                            const cfg = categoryConfig(event.category)
                            const Icon = cfg.Icon
                            return (
                              <button
                                key={event.id}
                                type="button"
                                onClick={() => setSelectedEvent(event)}
                                className={`flex w-full items-start gap-1 rounded-lg px-1.5 py-1 text-left ${cfg.bgClass} transition-opacity hover:opacity-80`}
                              >
                                <Icon className={`mt-0.5 size-3 flex-shrink-0 ${cfg.textClass}`} />
                                <div className="min-w-0 flex-1">
                                  <p className={`truncate text-[11px] font-bold leading-tight ${cfg.textClass}`}>
                                    {event.primary}
                                  </p>
                                  <p className={`truncate text-[10px] leading-tight opacity-75 ${cfg.textClass}`}>
                                    {event.secondary}
                                  </p>
                                </div>
                              </button>
                            )
                          })}
                          {events.length > 3 && (
                            <p className="px-1.5 text-[10px] text-neutral-400">
                              +{events.length - 3} more
                            </p>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* Upcoming Events sidebar */}
              <div
                className="flex w-72 flex-shrink-0 flex-col rounded-2xl border border-neutral-200 bg-white shadow-sm"
                style={{ maxHeight: 'calc(100vh - 200px)' }}
              >
                <div className="flex flex-shrink-0 items-center justify-between border-b border-neutral-100 px-5 py-4">
                  <h3 className="text-base font-semibold text-neutral-900">Upcoming Events</h3>
                  <div ref={filterRef} className="relative">
                    <button
                      type="button"
                      onClick={() => setShowSidebarFilter((v) => !v)}
                      className={`rounded-lg p-1.5 transition-colors ${
                        showSidebarFilter
                          ? 'bg-emerald-50 text-emerald-600'
                          : 'text-neutral-400 hover:bg-neutral-100'
                      }`}
                      title="Filter events"
                    >
                      <Filter className="size-4" />
                    </button>

                    {showSidebarFilter && (
                      <div className="absolute right-0 top-full z-20 mt-1 w-52 overflow-hidden rounded-xl border border-neutral-200 bg-white py-1 shadow-lg">
                        {CALENDAR_FILTER_TABS.map((tab) => {
                          const isActive = activeFilter === tab.key
                          return (
                            <button
                              key={tab.key}
                              type="button"
                              onClick={() => {
                                setActiveFilter(tab.key)
                                setShowSidebarFilter(false)
                              }}
                              className={`flex w-full items-center justify-between px-4 py-2.5 text-left text-sm transition-colors ${
                                isActive
                                  ? 'bg-emerald-50 font-semibold text-emerald-700'
                                  : 'text-neutral-700 hover:bg-neutral-50'
                              }`}
                            >
                              {tab.label}
                              {isActive && (
                                <span className="size-1.5 flex-shrink-0 rounded-full bg-emerald-500" />
                              )}
                            </button>
                          )
                        })}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto">
                  {sortedSidebarDates.length === 0 ? (
                    <div className="flex h-40 flex-col items-center justify-center px-6 text-center">
                      <p className="text-sm font-medium text-neutral-500">No events to show</p>
                      <p className="mt-1 text-xs text-neutral-400">Try changing the filter.</p>
                    </div>
                  ) : (
                    <div className="space-y-4 px-4 py-4">
                      {visibleSidebarDates.map((dateStr) => {
                        const events = groupedSidebar[dateStr]
                        return (
                          <div key={dateStr}>
                            <p className="mb-2 text-sm font-bold text-neutral-900">
                              {formatSidebarDate(dateStr)}
                            </p>
                            <div className="space-y-2">
                              {events.map((event) => {
                                const cfg = categoryConfig(event.category)
                                const Icon = cfg.Icon
                                return (
                                  <button
                                    key={event.id}
                                    type="button"
                                    onClick={() => setSelectedEvent(event)}
                                    className={`flex w-full items-center gap-3 rounded-xl p-3 text-left ${cfg.bgClass} transition-opacity hover:opacity-80`}
                                  >
                                    <div className="flex size-8 flex-shrink-0 items-center justify-center rounded-lg bg-white/70">
                                      <Icon className={`size-4 ${cfg.textClass}`} />
                                    </div>
                                    <div className="min-w-0 flex-1">
                                      <p className="truncate text-sm font-bold text-neutral-900">
                                        {event.primary}
                                      </p>
                                      <p className="truncate text-xs text-neutral-500">{event.secondary}</p>
                                    </div>
                                    <span className="flex-shrink-0 text-xs text-neutral-400">All Day</span>
                                  </button>
                                )
                              })}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>

                {sortedSidebarDates.length > 5 && (
                  <div className="flex-shrink-0 border-t border-neutral-100 px-4 pb-4 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowAllSidebar((v) => !v)}
                      className="flex w-full items-center justify-center gap-1 rounded-xl border border-emerald-500 py-2.5 text-sm font-medium text-emerald-600 transition-colors hover:bg-emerald-50"
                    >
                      {showAllSidebar ? 'Show Less' : 'View All Events'}
                      {!showAllSidebar && <ChevronRight className="size-4" />}
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="mt-3 flex items-center gap-2">
              <Lightbulb className="size-4 flex-shrink-0 text-neutral-400" />
              <p className="text-sm text-neutral-400">Tip: Click any event to view details.</p>
            </div>
          </>
        )}
      </div>

      {selectedEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl">
            {(() => {
              const cfg = categoryConfig(selectedEvent.category)
              const Icon = cfg.Icon
              return (
                <>
                  <div className="flex items-center justify-between border-b border-neutral-100 px-6 py-4">
                    <div className="flex items-center gap-3">
                      <div className={`flex size-10 items-center justify-center rounded-xl ${cfg.bgClass}`}>
                        <Icon className={`size-5 ${cfg.textClass}`} />
                      </div>
                      <div>
                        <h3 className="text-base font-semibold text-neutral-900">
                          {selectedEvent.primary}
                        </h3>
                        <p className={`text-xs font-medium ${cfg.textClass}`}>{selectedEvent.secondary}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedEvent(null)}
                      className="rounded-full p-2 transition-colors hover:bg-neutral-100"
                    >
                      <X className="size-5 text-neutral-500" />
                    </button>
                  </div>

                  <div className="space-y-4 px-6 py-5">
                    {selectedEvent.type === 'farrowing' && selBreeding && (
                      <>
                        <div className={`flex items-center gap-4 rounded-xl p-4 ${cfg.bgClass}`}>
                          <div className="flex size-12 items-center justify-center rounded-full bg-emerald-100">
                            <PiggyBank className="size-6 text-emerald-600" />
                          </div>
                          <div>
                            <p className="text-lg font-bold text-neutral-900">{selBreeding.sowNumber}</p>
                            <p className="text-sm text-neutral-600">{selBreeding.breed}</p>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div className="rounded-xl bg-neutral-50 p-3.5">
                            <p className="mb-1 text-xs text-neutral-500">Expected Date</p>
                            <p className="text-sm font-semibold text-neutral-900">
                              {formatDate(selBreeding.expectedFarrowingDate)}
                            </p>
                          </div>
                          <div className="rounded-xl bg-neutral-50 p-3.5">
                            <p className="mb-1 text-xs text-neutral-500">Gestation Day</p>
                            <p className="text-sm font-semibold text-neutral-900">
                              Day {gestationDay(selBreeding.breedingDate)} of{' '}
                              {selBreeding.gestationDays ?? 114}
                            </p>
                          </div>
                          <div className="col-span-2 rounded-xl bg-neutral-50 p-3.5">
                            <div className="mb-2 flex items-center justify-between text-xs text-neutral-500">
                              <span>Gestation Progress</span>
                              <span className="font-semibold text-emerald-600">
                                {gestationProgress(
                                  gestationDay(selBreeding.breedingDate),
                                  selBreeding.gestationDays,
                                )}
                                %
                              </span>
                            </div>
                            <div className="h-2 w-full overflow-hidden rounded-full bg-neutral-200">
                              <div
                                className="h-full rounded-full bg-emerald-500"
                                style={{
                                  width: `${gestationProgress(
                                    gestationDay(selBreeding.breedingDate),
                                    selBreeding.gestationDays,
                                  )}%`,
                                }}
                              />
                            </div>
                          </div>
                        </div>
                      </>
                    )}

                    {selectedEvent.type === 'task' && selTask && (
                      <>
                        <div className={`rounded-xl p-4 ${cfg.bgClass}`}>
                          <p className="mb-1 text-base font-bold text-neutral-900">{selTask.title}</p>
                          {selTask.description && (
                            <p className="text-sm text-neutral-600">{selTask.description}</p>
                          )}
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div className="rounded-xl bg-neutral-50 p-3.5">
                            <p className="mb-1 text-xs text-neutral-500">Due Date</p>
                            <p className="text-sm font-semibold text-neutral-900">
                              {formatDate(selTask.dueDate)}
                            </p>
                          </div>
                          <div className="rounded-xl bg-neutral-50 p-3.5">
                            <p className="mb-1 text-xs text-neutral-500">Category</p>
                            <p className={`text-sm font-semibold capitalize ${cfg.textClass}`}>{cfg.label}</p>
                          </div>
                          {selTask.dueTime && (
                            <div className="rounded-xl bg-neutral-50 p-3.5">
                              <p className="mb-1 text-xs text-neutral-500">Time</p>
                              <p className="text-sm font-semibold text-neutral-900">{selTask.dueTime}</p>
                            </div>
                          )}
                          {selSow && (
                            <div className="rounded-xl bg-neutral-50 p-3.5">
                              <p className="mb-1 text-xs text-neutral-500">Related Sow</p>
                              <p className="text-sm font-semibold text-neutral-900">
                                {selSow.tagId} · {selSow.breed}
                              </p>
                            </div>
                          )}
                        </div>
                      </>
                    )}
                  </div>

                  <div className="px-6 pb-5">
                    <button
                      type="button"
                      onClick={() => setSelectedEvent(null)}
                      className="w-full rounded-xl border border-neutral-300 py-2.5 text-sm font-semibold text-neutral-700 transition-colors hover:bg-neutral-50"
                    >
                      Close
                    </button>
                  </div>
                </>
              )
            })()}
          </div>
        </div>
      )}
    </div>
  )
}
