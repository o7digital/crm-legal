'use client';

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AppShell } from '../../components/AppShell';
import { Guard } from '../../components/Guard';
import { useApi, useAuth } from '../../contexts/AuthContext';
import { useI18n } from '../../contexts/I18nContext';
import { getClientDisplayName } from '@/lib/clients';
import { CalendarSyncCard } from '@/components/CalendarSyncCard';
import { TaskCalendarActions } from '@/components/TaskCalendarActions';
import { LEGAL_DEADLINE_TYPES, LEGAL_LAWYERS, getLegalDeadlineTypeLabel } from '@/lib/legalDemo';
import { getLanguageLocale } from '@/lib/locale';

type Pipeline = {
  id: string;
  name: string;
};

export default function PostSalesPage() {
  const { token, user } = useAuth();
  const api = useApi(token);
  const router = useRouter();
  const { language, t } = useI18n();

  const [tasks, setTasks] = useState<Task[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [postSalesPipelineId, setPostSalesPipelineId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hoursDraftByTask, setHoursDraftByTask] = useState<Record<string, string>>({});
  const [savingHoursTaskId, setSavingHoursTaskId] = useState<string | null>(null);

  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [selectedDate, setSelectedDate] = useState('');
  const [periodViewMode, setPeriodViewMode] = useState<PeriodViewMode>('MONTH');
  const [periodAnchorDate, setPeriodAnchorDate] = useState('');

  useEffect(() => {
    // Initialize the agenda to the current month using UTC dates to avoid timezone shift issues.
    const today = todayIsoUtc();
    const monthRange = getRangeForPeriod(today, 'MONTH');
    setPeriodViewMode('MONTH');
    setPeriodAnchorDate(today);
    setStartDate(monthRange.startIso);
    setEndDate(monthRange.endIso);
    setSelectedDate(todayIsoUtcClamped(monthRange.startIso, monthRange.endIso));
  }, []);

  const loadClients = useCallback(async () => {
    const clientsData = await api<Client[]>('/clients');
    setClients(clientsData);
  }, [api]);

  const loadTasks = useCallback(async () => {
    const tasksData = await api<Task[]>('/tasks');
    setTasks(tasksData);
  }, [api]);

  const loadData = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      await Promise.all([loadTasks(), loadClients()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('legal.postSales.loadError'));
    } finally {
      setLoading(false);
    }
  }, [loadClients, loadTasks, t]);

  useEffect(() => {
    if (!token) return;
    loadData();
  }, [token, loadData]);

  useEffect(() => {
    if (!token) return;
    api<Pipeline[]>('/pipelines')
      .then((data) => {
        setPostSalesPipelineId(
          data.find((pipeline) =>
            ['Progression du dossier', 'Matter Progression', 'Post Sales'].includes(pipeline.name),
          )?.id || '',
        );
      })
      .catch(() => {
        setPostSalesPipelineId('');
      });
  }, [api, token]);

  const locale = getLanguageLocale(language);
  const weekdayLabels = useMemo(() => getWeekdayLabels(locale), [locale]);
  const rangeValid = Boolean(startDate && endDate && startDate <= endDate);
  const rangeLabel = useMemo(() => {
    if (!rangeValid) return '';
    return formatActivePeriodLabel(periodViewMode, startDate, endDate, locale, t);
  }, [endDate, locale, periodViewMode, rangeValid, startDate, t]);

  useEffect(() => {
    if (!rangeValid) return;
    setSelectedDate((prev) => {
      if (prev && prev >= startDate && prev <= endDate) return prev;
      return todayIsoUtcClamped(startDate, endDate);
    });
  }, [rangeValid, startDate, endDate]);

  const tasksInRange = useMemo(() => {
    if (!rangeValid) return [];
    return tasks
      .map((t) => ({ task: t, due: getTaskIsoDueDate(t) }))
      .filter((x) => x.due && x.due >= startDate && x.due <= endDate)
      .map((x) => x.task);
  }, [endDate, rangeValid, startDate, tasks]);

  const tasksByDate = useMemo(() => {
    const map: Record<string, Task[]> = {};
    for (const task of tasksInRange) {
      const due = getTaskIsoDueDate(task);
      if (!due) continue;
      (map[due] ||= []).push(task);
    }
    for (const [k, list] of Object.entries(map)) {
      map[k] = [...list].sort((a, b) => {
        const aKey = `${a.status}-${(a.title || '').toLowerCase()}`;
        const bKey = `${b.status}-${(b.title || '').toLowerCase()}`;
        return aKey.localeCompare(bKey);
      });
    }
    return map;
  }, [tasksInRange]);

  const calendarDays = useMemo(() => {
    if (!rangeValid) return [];
    const gridStart = startOfWeekIso(startDate);
    const gridEnd = endOfWeekIso(endDate);
    return listIsoDays(gridStart, gridEnd);
  }, [endDate, rangeValid, startDate]);

  const selectedDayTasks = useMemo(() => {
    if (!rangeValid || !selectedDate) return [];
    return tasksByDate[selectedDate] ?? [];
  }, [rangeValid, selectedDate, tasksByDate]);

  const inProgressTasks = useMemo(() => {
    return tasksInRange
      .filter((t) => t.status === 'IN_PROGRESS')
      .map((t) => ({ task: t, due: getTaskIsoDueDate(t) || '9999-12-31' }))
      .sort((a, b) => a.due.localeCompare(b.due) || (a.task.title || '').localeCompare(b.task.title || ''))
      .map((x) => x.task);
  }, [tasksInRange]);

  const tasksWithoutDueDate = useMemo(() => {
    return tasks.filter((t) => !getTaskIsoDueDate(t));
  }, [tasks]);

  const refresh = useCallback(async () => {
    setError(null);
    try {
      await Promise.all([loadTasks(), loadClients()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('legal.postSales.refreshError'));
    }
  }, [loadClients, loadTasks, t]);

  const handleCreateTask = useCallback(
    async (payload: TaskCreateInput) => {
      await api('/tasks', { method: 'POST', body: JSON.stringify(payload) });
      await loadTasks();
      if (payload.dueDate && rangeValid && payload.dueDate >= startDate && payload.dueDate <= endDate) {
        setSelectedDate(payload.dueDate);
      }
    },
    [api, endDate, loadTasks, rangeValid, startDate],
  );

  const handleStatusChange = useCallback(
    async (taskId: string, status: TaskStatus) => {
      await api(`/tasks/${taskId}`, { method: 'PATCH', body: JSON.stringify({ status }) });
      setTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, status } : t)));
    },
    [api],
  );

  const handleDelete = useCallback(
    async (taskId: string) => {
      await api(`/tasks/${taskId}`, { method: 'DELETE' });
      setTasks((prev) => prev.filter((t) => t.id !== taskId));
    },
    [api],
  );

  const readHoursDraft = useCallback(
    (task: Task) => {
      const draft = hoursDraftByTask[task.id];
      if (draft !== undefined) return draft;
      const hours = toTaskHours(task.timeSpentHours);
      return hours === null ? '' : String(hours);
    },
    [hoursDraftByTask],
  );

  const handleSaveHours = useCallback(
    async (task: Task) => {
      const raw = readHoursDraft(task).trim();
      const parsed = raw ? Number(raw) : 0;
      if (!Number.isFinite(parsed) || parsed < 0) {
        setError(t('legal.postSales.invalidHours'));
        return;
      }
      setSavingHoursTaskId(task.id);
      setError(null);
      try {
        await api(`/tasks/${task.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ timeSpentHours: parsed }),
        });
        setTasks((prev) =>
          prev.map((t) => (t.id === task.id ? { ...t, timeSpentHours: parsed } : t)),
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : t('legal.postSales.saveHoursError'));
      } finally {
        setSavingHoursTaskId(null);
      }
    },
    [api, readHoursDraft, t],
  );

  const setThisMonth = useCallback(() => {
    const today = todayIsoUtc();
    const monthRange = getRangeForPeriod(today, 'MONTH');
    setPeriodViewMode('MONTH');
    setPeriodAnchorDate(today);
    setStartDate(monthRange.startIso);
    setEndDate(monthRange.endIso);
    setSelectedDate(todayIsoUtcClamped(monthRange.startIso, monthRange.endIso));
  }, []);

  const setPeriodPreset = useCallback(
    (mode: Exclude<PeriodViewMode, 'CUSTOM'>) => {
      const anchor = selectedDate || periodAnchorDate || todayIsoUtc();
      const next = getRangeForPeriod(anchor, mode);
      setPeriodViewMode(mode);
      setPeriodAnchorDate(anchor);
      setStartDate(next.startIso);
      setEndDate(next.endIso);
      setSelectedDate(clampIsoToRange(anchor, next.startIso, next.endIso));
    },
    [periodAnchorDate, selectedDate],
  );

  const shiftPeriod = useCallback(
    (direction: -1 | 1) => {
      if (periodViewMode === 'CUSTOM') return;
      const baseAnchor = periodAnchorDate || selectedDate || todayIsoUtc();
      const shiftedAnchor = shiftPeriodAnchor(baseAnchor, periodViewMode, direction);
      const next = getRangeForPeriod(shiftedAnchor, periodViewMode);
      setPeriodAnchorDate(shiftedAnchor);
      setStartDate(next.startIso);
      setEndDate(next.endIso);
      setSelectedDate(clampIsoToRange(shiftedAnchor, next.startIso, next.endIso));
    },
    [periodAnchorDate, periodViewMode, selectedDate],
  );

  const canShiftPeriod = periodViewMode !== 'CUSTOM';
  const hearingsCount = useMemo(
    () =>
      tasks.filter(
        (task) =>
          task.status !== 'DONE' &&
          ['audience', 'hearing'].some((token) => String(task.deadlineType || task.title || '').toLowerCase().includes(token)),
      ).length,
    [tasks],
  );
  const proceduralDeadlinesCount = useMemo(
    () =>
      tasks.filter(
        (task) =>
          task.status !== 'DONE' &&
          ['depot', 'filing', 'signature', 'deadline'].some((token) =>
            String(task.deadlineType || task.title || '').toLowerCase().includes(token),
          ),
      ).length,
    [tasks],
  );
  const missingDocumentsCount = useMemo(
    () =>
      tasks.filter(
        (task) =>
          task.status !== 'DONE' &&
          ['piece', 'document', 'review', 'revue'].some((token) =>
            String(task.deadlineType || task.title || '').toLowerCase().includes(token),
          ),
      ).length,
    [tasks],
  );
  const assignedTasksCount = tasks.filter((task) => task.status !== 'DONE').length;

  return (
    <Guard>
      <AppShell>
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm uppercase tracking-[0.15em] text-slate-400">{t('legal.postSales.section')}</p>
            <h1 className="text-3xl font-semibold">{t('legal.postSales.title')}</h1>
            <p className="mt-1 text-sm text-slate-400">{t('legal.postSales.subtitle')}</p>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-white/5 p-1">
              <button
                className="rounded-lg px-2 py-1.5 text-sm text-slate-200 hover:bg-white/10 disabled:opacity-40"
                onClick={() => shiftPeriod(-1)}
                type="button"
                disabled={!canShiftPeriod}
                aria-label={t('legal.postSales.period.previous')}
              >
                ←
              </button>
              <button
                className={[
                  'rounded-lg px-3 py-1.5 text-sm font-semibold',
                  periodViewMode === 'WEEK' ? 'bg-cyan-500/20 text-cyan-100' : 'text-slate-300 hover:bg-white/10',
                ].join(' ')}
                onClick={() => setPeriodPreset('WEEK')}
                type="button"
              >
                {t('legal.postSales.period.week')}
              </button>
              <button
                className={[
                  'rounded-lg px-3 py-1.5 text-sm font-semibold',
                  periodViewMode === 'MONTH' ? 'bg-cyan-500/20 text-cyan-100' : 'text-slate-300 hover:bg-white/10',
                ].join(' ')}
                onClick={() => setPeriodPreset('MONTH')}
                type="button"
              >
                {t('legal.postSales.period.month')}
              </button>
              <button
                className={[
                  'rounded-lg px-3 py-1.5 text-sm font-semibold',
                  periodViewMode === 'YEAR' ? 'bg-cyan-500/20 text-cyan-100' : 'text-slate-300 hover:bg-white/10',
                ].join(' ')}
                onClick={() => setPeriodPreset('YEAR')}
                type="button"
              >
                {t('legal.postSales.period.year')}
              </button>
              <button
                className="rounded-lg px-2 py-1.5 text-sm text-slate-200 hover:bg-white/10 disabled:opacity-40"
                onClick={() => shiftPeriod(1)}
                type="button"
                disabled={!canShiftPeriod}
                aria-label={t('legal.postSales.period.next')}
              >
                →
              </button>
            </div>
            <button className="btn-secondary" onClick={setThisMonth} type="button">
              {t('legal.postSales.period.thisMonth')}
            </button>
            {postSalesPipelineId ? (
              <button
                className="btn-secondary"
                onClick={() => router.push(`/crm?pipelineId=${encodeURIComponent(postSalesPipelineId)}`)}
                type="button"
              >
                {t('legal.postSales.period.openPipeline')}
              </button>
            ) : null}
            <button className="btn-secondary" onClick={refresh} type="button">
              {t('legal.postSales.period.refresh')}
            </button>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-4">
          <SummaryCard title={t('legal.postSales.summary.hearings')} value={hearingsCount} />
          <SummaryCard title={t('legal.postSales.summary.deadlines')} value={proceduralDeadlinesCount} />
          <SummaryCard title={t('legal.postSales.summary.missingDocuments')} value={missingDocumentsCount} />
          <SummaryCard title={t('legal.postSales.summary.assignedTasks')} value={assignedTasksCount} />
        </div>

        <CalendarSyncCard />

        <div className="mt-4 card p-4">
          <div className="grid gap-3 md:grid-cols-12 md:items-end">
            <div className="md:col-span-4">
              <label className="text-sm text-slate-300">{t('legal.postSales.filters.startDate')}</label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => {
                  const next = e.target.value;
                  setStartDate(next);
                  setPeriodViewMode('CUSTOM');
                  if (next) setPeriodAnchorDate(next);
                }}
                className="mt-1 w-full rounded-lg bg-white/5 px-3 py-2 text-sm outline-none ring-1 ring-white/10 focus:ring-2 focus:ring-cyan-400"
              />
            </div>
            <div className="md:col-span-4">
              <label className="text-sm text-slate-300">{t('legal.postSales.filters.endDate')}</label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => {
                  const next = e.target.value;
                  setEndDate(next);
                  setPeriodViewMode('CUSTOM');
                  if (startDate) setPeriodAnchorDate(startDate);
                }}
                className="mt-1 w-full rounded-lg bg-white/5 px-3 py-2 text-sm outline-none ring-1 ring-white/10 focus:ring-2 focus:ring-cyan-400"
              />
            </div>
            <div className="md:col-span-4">
              <div className="text-sm text-slate-300">
                {t('legal.postSales.filters.period')}{' '}
                {periodViewMode === 'CUSTOM'
                  ? `(${t('legal.postSales.filters.custom')})`
                  : periodViewMode === 'WEEK'
                    ? `(${t('legal.postSales.period.week')})`
                    : periodViewMode === 'MONTH'
                      ? `(${t('legal.postSales.period.month')})`
                      : `(${t('legal.postSales.period.year')})`}
              </div>
              <div className="mt-1 rounded-lg bg-white/5 px-3 py-2 text-sm text-slate-200 ring-1 ring-white/10">
                {rangeValid ? rangeLabel : t('legal.postSales.validRange')}
              </div>
            </div>
          </div>
          {!rangeValid && startDate && endDate && startDate > endDate ? (
            <p className="mt-3 text-sm text-red-200">{t('legal.postSales.invalidRange')}</p>
          ) : null}
        </div>

        {error ? (
          <div className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-100">
            {t('legal.postSales.errorLabel')}: {error}
          </div>
        ) : null}

        {loading ? <div className="mt-6 text-slate-300">{t('legal.postSales.loading')}</div> : null}

        {!loading && rangeValid ? (
          <div className="mt-6 grid gap-4 lg:grid-cols-12">
            <div className="lg:col-span-8">
              <div className="card p-4">
                <div className="mb-3 flex items-center justify-between">
                  <div>
                    <p className="text-sm uppercase tracking-[0.15em] text-slate-400">{t('legal.postSales.timeline')}</p>
                    <p className="text-lg font-semibold">{rangeLabel}</p>
                  </div>
                  <div className="text-sm text-slate-400">
                    {t('legal.postSales.timelineCount', { count: tasksInRange.length })}
                  </div>
                </div>

                <div className="grid grid-cols-7 gap-2 text-xs text-slate-400">
                  {weekdayLabels.map((d) => (
                    <div key={d} className="px-2 py-1 text-center uppercase tracking-[0.12em]">
                      {d}
                    </div>
                  ))}
                </div>

                <div className="mt-2 grid grid-cols-7 gap-2">
                  {calendarDays.map((iso) => {
                    const inRange = iso >= startDate && iso <= endDate;
                    const isSelected = iso === selectedDate;
                    const isToday = iso === todayIsoUtc();
                    const dayTasks = tasksByDate[iso] ?? [];
                    const dayNumber = String(Number(iso.slice(8, 10)));
                    const monthShort = iso.endsWith('-01') ? formatIsoMonthShort(iso, locale) : '';
                    const topRight = dayTasks.length ? String(dayTasks.length) : '';

                    return (
                      <button
                        key={iso}
                        type="button"
                        onClick={() => {
                          if (!inRange) return;
                          setSelectedDate(iso);
                          setPeriodAnchorDate(iso);
                        }}
                        disabled={!inRange}
                        className={[
                          'min-h-[92px] rounded-xl border px-2 py-2 text-left transition',
                          inRange ? 'border-white/10 bg-white/5 hover:bg-white/10' : 'border-white/5 bg-white/3 opacity-40',
                          isSelected ? 'ring-2 ring-cyan-400' : '',
                          isToday ? 'border-cyan-400/30' : '',
                        ]
                          .filter(Boolean)
                          .join(' ')}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-baseline gap-2">
                            <span className="text-sm font-semibold text-slate-200">{dayNumber}</span>
                            {monthShort ? <span className="text-xs text-slate-400">{monthShort}</span> : null}
                          </div>
                          {topRight ? (
                            <span className="rounded-md bg-white/5 px-2 py-0.5 text-xs text-slate-300 ring-1 ring-white/10">
                              {topRight}
                            </span>
                          ) : null}
                        </div>

                        <div className="mt-2 space-y-1">
                          {dayTasks.slice(0, 3).map((t) => (
                            <div
                              key={t.id}
                              className={[
                                'truncate rounded-md px-2 py-1 text-xs ring-1',
                                t.status === 'DONE'
                                  ? 'bg-emerald-500/10 text-emerald-100 ring-emerald-500/20'
                                  : t.status === 'IN_PROGRESS'
                                    ? 'bg-cyan-500/10 text-cyan-100 ring-cyan-400/20'
                                    : 'bg-white/5 text-slate-200 ring-white/10',
                              ].join(' ')}
                              title={`${t.title}${t.client ? ` · ${getClientDisplayName(t.client)}` : ''}`}
                            >
                              {t.title}
                            </div>
                          ))}
                          {dayTasks.length > 3 ? (
                            <div className="px-1 text-xs text-slate-400">
                              {t('legal.postSales.moreItems', { count: dayTasks.length - 3 })}
                            </div>
                          ) : null}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="lg:col-span-4 space-y-4">
              <TaskCreateCard
                clients={clients}
                defaultDueDate={selectedDate || startDate}
                disabled={!rangeValid}
                onSubmit={handleCreateTask}
              />

              <div className="card p-4">
                <div className="mb-3">
                  <p className="text-sm uppercase tracking-[0.15em] text-slate-400">{t('legal.postSales.selectedDay')}</p>
                  <p className="text-lg font-semibold">{selectedDate ? formatIsoDatePretty(selectedDate, locale) : '—'}</p>
                </div>

                <div className="space-y-2">
                  {selectedDayTasks.map((task) => (
                    <div key={task.id} className="rounded-xl bg-white/5 p-3 ring-1 ring-white/10">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold">{task.title}</p>
                          <p className="mt-1 text-xs text-slate-400">
                            {task.client ? getClientDisplayName(task.client) : t('tasks.noClient')}
                          </p>
                          <TaskMeta task={task} />
                          {(() => {
                            const hours = formatTaskHours(task.timeSpentHours, locale);
                            return hours ? <p className="mt-1 text-xs text-cyan-200">{hours}</p> : null;
                          })()}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDelete(task.id)}
                          className="rounded-lg border border-red-500/30 px-2 py-1 text-xs text-red-200 hover:bg-red-500/10"
                        >
                          {t('common.delete')}
                        </button>
                      </div>
                      <div className="mt-2">
                        <TaskCalendarActions task={task} ownerEmail={user?.email} />
                      </div>
                      <div className="mt-3 flex items-center gap-2">
                        <select
                          value={task.status}
                          onChange={(e) => handleStatusChange(task.id, e.target.value as TaskStatus)}
                          className="w-full rounded-lg bg-white/5 px-3 py-2 text-sm outline-none ring-1 ring-white/10 focus:ring-2 focus:ring-cyan-400"
                        >
                          <option value="PENDING">{t('taskStatus.PENDING')}</option>
                          <option value="IN_PROGRESS">{t('taskStatus.IN_PROGRESS')}</option>
                          <option value="DONE">{t('taskStatus.DONE')}</option>
                        </select>
                      </div>
                      <div className="mt-2 flex items-center gap-2">
                        <input
                          type="number"
                          min="0"
                          step="0.25"
                          value={readHoursDraft(task)}
                          onChange={(e) =>
                            setHoursDraftByTask((prev) => ({ ...prev, [task.id]: e.target.value }))
                          }
                          className="w-full rounded-lg bg-white/5 px-3 py-2 text-sm outline-none ring-1 ring-white/10 focus:ring-2 focus:ring-cyan-400"
                          placeholder={t('legal.postSales.form.loggedHours')}
                        />
                        <button
                          type="button"
                          className="btn-secondary text-xs"
                          onClick={() => void handleSaveHours(task)}
                          disabled={savingHoursTaskId === task.id}
                        >
                          {savingHoursTaskId === task.id ? t('legal.postSales.form.savingHours') : t('legal.postSales.form.saveHours')}
                        </button>
                      </div>
                    </div>
                  ))}
                  {selectedDayTasks.length === 0 ? (
                    <p className="text-sm text-slate-400">{t('legal.postSales.empty.day')}</p>
                  ) : null}
                </div>
              </div>

              <div className="card p-4">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm uppercase tracking-[0.15em] text-slate-400">{t('legal.postSales.inProgress')}</p>
                    <p className="text-lg font-semibold">
                      {t('legal.postSales.timelineCount', { count: inProgressTasks.length })}
                    </p>
                  </div>
                  <div className="text-xs text-slate-400">{t('legal.postSales.inPeriod')}</div>
                </div>

                <div className="space-y-2">
                  {inProgressTasks.slice(0, 12).map((task) => (
                    <div key={task.id} className="rounded-xl bg-white/5 px-3 py-2 ring-1 ring-white/10">
                      <p className="truncate text-sm font-semibold">{task.title}</p>
                      <p className="mt-1 text-xs text-slate-400">
                        {task.client ? getClientDisplayName(task.client) : t('tasks.noClient')}
                        {getTaskIsoDueDate(task) ? ` · ${formatIsoDateShort(getTaskIsoDueDate(task)!, locale)}` : ''}
                      </p>
                      <TaskMeta task={task} />
                      <div className="mt-2">
                        <TaskCalendarActions task={task} ownerEmail={user?.email} />
                      </div>
                      {(() => {
                        const hours = formatTaskHours(task.timeSpentHours, locale);
                        return hours ? <p className="mt-1 text-xs text-cyan-200">{hours}</p> : null;
                      })()}
                      <div className="mt-2 flex items-center gap-2">
                        <select
                          value={task.status}
                          onChange={(e) => handleStatusChange(task.id, e.target.value as TaskStatus)}
                          className="w-full rounded-lg bg-white/5 px-3 py-1.5 text-sm outline-none ring-1 ring-white/10 focus:ring-2 focus:ring-cyan-400"
                        >
                          <option value="PENDING">{t('taskStatus.PENDING')}</option>
                          <option value="IN_PROGRESS">{t('taskStatus.IN_PROGRESS')}</option>
                          <option value="DONE">{t('taskStatus.DONE')}</option>
                        </select>
                      </div>
                    </div>
                  ))}
                  {inProgressTasks.length > 12 ? (
                    <p className="text-xs text-slate-400">{t('legal.postSales.itemsShown', { shown: 12, total: inProgressTasks.length })}</p>
                  ) : null}
                  {inProgressTasks.length === 0 ? (
                    <p className="text-sm text-slate-400">{t('legal.postSales.empty.inProgress')}</p>
                  ) : null}
                </div>
              </div>

              {tasksWithoutDueDate.length ? (
                <div className="card p-4">
                  <div className="mb-3">
                    <p className="text-sm uppercase tracking-[0.15em] text-slate-400">{t('legal.postSales.withoutDate')}</p>
                    <p className="text-lg font-semibold">
                      {t('legal.postSales.itemsCount', { count: tasksWithoutDueDate.length })}
                    </p>
                  </div>
                  <div className="space-y-2">
                    {tasksWithoutDueDate.slice(0, 8).map((task) => (
                      <div key={task.id} className="rounded-xl bg-white/5 px-3 py-2 ring-1 ring-white/10">
                        <p className="truncate text-sm font-semibold">{task.title}</p>
                        <p className="mt-1 text-xs text-slate-400">
                          {task.client ? getClientDisplayName(task.client) : t('tasks.noClient')}
                        </p>
                        <TaskMeta task={task} />
                        {(() => {
                          const hours = formatTaskHours(task.timeSpentHours, locale);
                          return hours ? <p className="mt-1 text-xs text-cyan-200">{hours}</p> : null;
                        })()}
                      </div>
                    ))}
                    {tasksWithoutDueDate.length > 8 ? (
                      <p className="text-xs text-slate-400">{t('legal.postSales.itemsShown', { shown: 8, total: tasksWithoutDueDate.length })}</p>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
      </AppShell>
    </Guard>
  );
}

type Client = {
  id: string;
  firstName?: string | null;
  name: string;
  email?: string | null;
};

type TaskStatus = 'PENDING' | 'IN_PROGRESS' | 'DONE';
type PeriodViewMode = 'WEEK' | 'MONTH' | 'YEAR' | 'CUSTOM';

type Task = {
  id: string;
  title: string;
  status: TaskStatus;
  deadlineType?: string | null;
  priority?: string | null;
  matterLabel?: string | null;
  responsibleLawyer?: string | null;
  dueDate?: string | null;
  timeSpentHours?: number | string | null;
  clientId?: string;
  client?: Client | null;
};

type TaskCreateInput = {
  title: string;
  clientId: string;
  dueDate: string;
  deadlineType?: string;
  matterLabel?: string;
  responsibleLawyer?: string;
  timeSpentHours?: number;
  status?: TaskStatus;
};

function SummaryCard({ title, value }: { title: string; value: number }) {
  return (
    <div className="card p-4">
      <p className="text-sm text-slate-400">{title}</p>
      <p className="mt-2 text-3xl font-semibold">{value}</p>
    </div>
  );
}

function TaskMeta({ task }: { task: Task }) {
  const { t } = useI18n();
  const chips = [
    task.deadlineType ? getLegalDeadlineTypeLabel(t, task.deadlineType) : '',
    task.matterLabel,
    task.responsibleLawyer,
  ].filter(Boolean);
  if (chips.length === 0) return null;

  return (
    <div className="mt-2 flex flex-wrap gap-2">
      {chips.map((chip) => (
        <span
          key={chip}
          className="rounded-full border border-white/10 bg-slate-950/40 px-2 py-0.5 text-[11px] text-slate-300"
        >
          {chip}
        </span>
      ))}
    </div>
  );
}

function getTaskIsoDueDate(task: Task): string | null {
  if (!task.dueDate) return null;
  if (typeof task.dueDate !== 'string') return null;
  const trimmed = task.dueDate.trim();
  if (!trimmed) return null;
  return trimmed.length >= 10 ? trimmed.slice(0, 10) : trimmed;
}

function toTaskHours(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') {
    return Number.isFinite(value) && value >= 0 ? value : null;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
  }
  return null;
}

function formatTaskHours(value: unknown, locale: string): string {
  const hours = toTaskHours(value);
  if (hours === null || hours <= 0) return '';
  return `${hours.toLocaleString(locale, { maximumFractionDigits: 2 })}h`;
}

function isoToUtcDate(iso: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split('-').map((v) => Number(v));
  if (!y || !m || !d) return null;
  return new Date(Date.UTC(y, m - 1, d));
}

function addDaysIso(iso: string, days: number): string {
  const date = isoToUtcDate(iso);
  if (!date) return iso;
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function addMonthsIso(iso: string, months: number): string {
  const date = isoToUtcDate(iso);
  if (!date) return iso;
  const y = date.getUTCFullYear();
  const m = date.getUTCMonth();
  const d = date.getUTCDate();

  const targetMonthDate = new Date(Date.UTC(y, m + months, 1));
  const maxDay = new Date(Date.UTC(targetMonthDate.getUTCFullYear(), targetMonthDate.getUTCMonth() + 1, 0)).getUTCDate();
  targetMonthDate.setUTCDate(Math.min(d, maxDay));
  return targetMonthDate.toISOString().slice(0, 10);
}

function addYearsIso(iso: string, years: number): string {
  return addMonthsIso(iso, years * 12);
}

function isoWeekdayMon1(iso: string): number {
  const date = isoToUtcDate(iso);
  if (!date) return 1;
  const day = date.getUTCDay(); // 0=Sun..6=Sat
  return day === 0 ? 7 : day;
}

function startOfWeekIso(iso: string): string {
  const w = isoWeekdayMon1(iso);
  return addDaysIso(iso, -(w - 1));
}

function endOfWeekIso(iso: string): string {
  const w = isoWeekdayMon1(iso);
  return addDaysIso(iso, 7 - w);
}

function listIsoDays(startIso: string, endIso: string): string[] {
  if (!startIso || !endIso) return [];
  if (startIso > endIso) return [];
  const days: string[] = [];
  let cur = startIso;
  let safety = 0;
  while (cur <= endIso && safety < 500) {
    days.push(cur);
    cur = addDaysIso(cur, 1);
    safety += 1;
  }
  return days;
}

function todayIsoUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

function todayIsoUtcClamped(startIso: string, endIso: string): string {
  const today = todayIsoUtc();
  if (today < startIso) return startIso;
  if (today > endIso) return endIso;
  return today;
}

function clampIsoToRange(iso: string, startIso: string, endIso: string): string {
  if (!iso) return startIso;
  if (iso < startIso) return startIso;
  if (iso > endIso) return endIso;
  return iso;
}

function getRangeForPeriod(anchorIso: string, mode: Exclude<PeriodViewMode, 'CUSTOM'>): { startIso: string; endIso: string } {
  const anchor = isoToUtcDate(anchorIso) ? anchorIso : todayIsoUtc();

  if (mode === 'WEEK') {
    return {
      startIso: startOfWeekIso(anchor),
      endIso: endOfWeekIso(anchor),
    };
  }

  if (mode === 'MONTH') {
    const anchorDate = isoToUtcDate(anchor)!;
    const y = anchorDate.getUTCFullYear();
    const m = anchorDate.getUTCMonth();
    return {
      startIso: new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10),
      endIso: new Date(Date.UTC(y, m + 1, 0)).toISOString().slice(0, 10),
    };
  }

  const anchorDate = isoToUtcDate(anchor)!;
  const y = anchorDate.getUTCFullYear();
  return {
    startIso: `${y}-01-01`,
    endIso: `${y}-12-31`,
  };
}

function shiftPeriodAnchor(anchorIso: string, mode: Exclude<PeriodViewMode, 'CUSTOM'>, direction: -1 | 1): string {
  if (mode === 'WEEK') return addDaysIso(anchorIso, direction * 7);
  if (mode === 'MONTH') return addMonthsIso(anchorIso, direction);
  return addYearsIso(anchorIso, direction);
}

function formatIsoDatePretty(iso: string, locale: string): string {
  const date = isoToUtcDate(iso);
  if (!date) return iso;
  return new Intl.DateTimeFormat(locale, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

function formatIsoDateShort(iso: string, locale: string): string {
  const date = isoToUtcDate(iso);
  if (!date) return iso;
  return new Intl.DateTimeFormat(locale, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

function formatIsoMonthShort(iso: string, locale: string): string {
  const date = isoToUtcDate(iso);
  if (!date) return '';
  return new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' }).format(date);
}

function formatDateRangeLabel(startIso: string, endIso: string, locale: string): string {
  const start = isoToUtcDate(startIso);
  const end = isoToUtcDate(endIso);
  if (!start || !end) return `${startIso} - ${endIso}`;
  const sameMonth = start.getUTCFullYear() === end.getUTCFullYear() && start.getUTCMonth() === end.getUTCMonth();
  const fmtMonth = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const fmtLong = new Intl.DateTimeFormat(locale, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
  if (sameMonth) return fmtMonth.format(start);
  return `${fmtLong.format(start)} - ${fmtLong.format(end)}`;
}

function formatActivePeriodLabel(
  mode: PeriodViewMode,
  startIso: string,
  endIso: string,
  locale: string,
  t: (key: string, params?: Record<string, string | number>) => string,
): string {
  if (mode === 'WEEK') {
    const start = isoToUtcDate(startIso);
    const end = isoToUtcDate(endIso);
    if (!start || !end) return formatDateRangeLabel(startIso, endIso, locale);
    const fmt = new Intl.DateTimeFormat(locale, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'UTC',
    });
    return `${t('legal.postSales.period.week')}: ${fmt.format(start)} - ${fmt.format(end)}`;
  }

  if (mode === 'YEAR') {
    const start = isoToUtcDate(startIso);
    if (!start) return formatDateRangeLabel(startIso, endIso, locale);
    return String(start.getUTCFullYear());
  }

  return formatDateRangeLabel(startIso, endIso, locale);
}

function getWeekdayLabels(locale: string) {
  const baseMonday = isoToUtcDate('2026-03-09')!;
  return Array.from({ length: 7 }, (_, index) =>
    new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' }).format(
      new Date(baseMonday.getTime() + index * 86_400_000),
    ),
  );
}

function TaskCreateCard({
  clients,
  defaultDueDate,
  disabled,
  onSubmit,
}: {
  clients: Client[];
  defaultDueDate: string;
  disabled: boolean;
  onSubmit: (payload: TaskCreateInput) => Promise<void>;
}) {
  const { t } = useI18n();
  const [title, setTitle] = useState('');
  const [clientId, setClientId] = useState('');
  const [dueDate, setDueDate] = useState(defaultDueDate);
  const [status, setStatus] = useState<TaskStatus>('PENDING');
  const [deadlineType, setDeadlineType] = useState('');
  const [matterLabel, setMatterLabel] = useState('');
  const [responsibleLawyer, setResponsibleLawyer] = useState('');
  const [timeSpentHours, setTimeSpentHours] = useState('');
  const [saving, setSaving] = useState(false);
  const lastDefaultRef = useRef(defaultDueDate);

  useEffect(() => {
    // Keep due date in sync with the selected day unless the user manually changed it.
    if (dueDate === lastDefaultRef.current) {
      setDueDate(defaultDueDate);
    }
    lastDefaultRef.current = defaultDueDate;
  }, [defaultDueDate, dueDate]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (disabled) return;
    setSaving(true);
    try {
      const parsedHours = timeSpentHours.trim() ? Number(timeSpentHours) : undefined;
      await onSubmit({
        title,
        clientId,
        dueDate,
        status,
        deadlineType: deadlineType || undefined,
        matterLabel: matterLabel.trim() || undefined,
        responsibleLawyer: responsibleLawyer || undefined,
        timeSpentHours:
          parsedHours !== undefined && Number.isFinite(parsedHours) && parsedHours >= 0 ? parsedHours : undefined,
      });
      setTitle('');
      setClientId('');
      setStatus('PENDING');
      setDeadlineType('');
      setMatterLabel('');
      setResponsibleLawyer('');
      setTimeSpentHours('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="card p-4">
      <div className="mb-3">
        <p className="text-sm uppercase tracking-[0.15em] text-slate-400">{t('legal.postSales.form.eyebrow')}</p>
        <p className="text-lg font-semibold">{t('legal.postSales.form.title')}</p>
      </div>

      <div className="grid gap-3">
        <div>
          <label className="text-sm text-slate-300">{t('legal.postSales.form.taskTitle')}</label>
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="mt-1 w-full rounded-lg bg-white/5 px-3 py-2 text-sm outline-none ring-1 ring-white/10 focus:ring-2 focus:ring-cyan-400"
            placeholder={t('legal.postSales.form.taskPlaceholder')}
            disabled={disabled || saving}
          />
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <div>
            <label className="text-sm text-slate-300">{t('tasks.client')}</label>
            <select
              required
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              className="mt-1 w-full rounded-lg bg-white/5 px-3 py-2 text-sm outline-none ring-1 ring-white/10 focus:ring-2 focus:ring-cyan-400"
              disabled={disabled || saving}
            >
              <option value="">{t('legal.postSales.form.selectClient')}</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {getClientDisplayName(c)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-sm text-slate-300">{t('legal.postSales.form.deadlineType')}</label>
            <select
              value={deadlineType}
              onChange={(e) => setDeadlineType(e.target.value)}
              className="mt-1 w-full rounded-lg bg-white/5 px-3 py-2 text-sm outline-none ring-1 ring-white/10 focus:ring-2 focus:ring-cyan-400"
              disabled={disabled || saving}
            >
              <option value="">{t('legal.postSales.form.selectDeadlineType')}</option>
              {LEGAL_DEADLINE_TYPES.map((option) => (
                <option key={option} value={option}>
                  {getLegalDeadlineTypeLabel(t, option)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <div>
            <label className="text-sm text-slate-300">{t('legal.postSales.form.matter')}</label>
            <input
              value={matterLabel}
              onChange={(e) => setMatterLabel(e.target.value)}
              className="mt-1 w-full rounded-lg bg-white/5 px-3 py-2 text-sm outline-none ring-1 ring-white/10 focus:ring-2 focus:ring-cyan-400"
              placeholder="INT-2026-021 · Nova Retail c. Baltic Supply"
              disabled={disabled || saving}
            />
          </div>
          <div>
            <label className="text-sm text-slate-300">{t('legal.postSales.form.responsibleLawyer')}</label>
            <select
              value={responsibleLawyer}
              onChange={(e) => setResponsibleLawyer(e.target.value)}
              className="mt-1 w-full rounded-lg bg-white/5 px-3 py-2 text-sm outline-none ring-1 ring-white/10 focus:ring-2 focus:ring-cyan-400"
              disabled={disabled || saving}
            >
              <option value="">{t('legal.postSales.form.selectLawyer')}</option>
              {LEGAL_LAWYERS.map((lawyer) => (
                <option key={lawyer} value={lawyer}>
                  {lawyer}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          <div>
            <label className="text-sm text-slate-300">{t('field.dueDate')}</label>
            <input
              type="date"
              required
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="mt-1 w-full rounded-lg bg-white/5 px-3 py-2 text-sm outline-none ring-1 ring-white/10 focus:ring-2 focus:ring-cyan-400"
              disabled={disabled || saving}
            />
          </div>
          <div>
            <label className="text-sm text-slate-300">{t('legal.orders.table.status')}</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as TaskStatus)}
              className="mt-1 w-full rounded-lg bg-white/5 px-3 py-2 text-sm outline-none ring-1 ring-white/10 focus:ring-2 focus:ring-cyan-400"
              disabled={disabled || saving}
            >
              <option value="PENDING">{t('taskStatus.PENDING')}</option>
              <option value="IN_PROGRESS">{t('taskStatus.IN_PROGRESS')}</option>
              <option value="DONE">{t('taskStatus.DONE')}</option>
            </select>
          </div>
          <div>
            <label className="text-sm text-slate-300">{t('legal.postSales.form.loggedHours')}</label>
            <input
              type="number"
              min="0"
              step="0.25"
              value={timeSpentHours}
              onChange={(e) => setTimeSpentHours(e.target.value)}
              className="mt-1 w-full rounded-lg bg-white/5 px-3 py-2 text-sm outline-none ring-1 ring-white/10 focus:ring-2 focus:ring-cyan-400"
              placeholder={t('legal.postSales.form.hoursPlaceholder')}
              disabled={disabled || saving}
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button type="submit" className="btn-primary" disabled={disabled || saving}>
            {saving ? t('legal.postSales.form.adding') : t('legal.postSales.form.add')}
          </button>
        </div>
      </div>
    </form>
  );
}
