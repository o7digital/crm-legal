'use client';

import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { AppShell } from '../../components/AppShell';
import { Guard } from '../../components/Guard';
import { useApi, useAuth } from '../../contexts/AuthContext';
import { getClientDisplayName } from '@/lib/clients';
import { useI18n } from '../../contexts/I18nContext';
import { CalendarSyncCard } from '@/components/CalendarSyncCard';
import { TaskCalendarActions } from '@/components/TaskCalendarActions';
import {
  LEGAL_DEADLINE_TYPES,
  LEGAL_LAWYERS,
  LEGAL_PRIORITY_OPTIONS,
  getLegalDeadlineTypeLabel,
  getLegalPriorityLabel,
  getPriorityTone,
} from '@/lib/legalDemo';
import { formatDateForLanguage } from '@/lib/locale';

type Task = {
  id: string;
  title: string;
  status: string;
  deadlineType?: string | null;
  priority?: string | null;
  responsibleLawyer?: string | null;
  matterLabel?: string | null;
  calendarSyncEnabled?: boolean;
  dueDate?: string;
  amount?: number | string | null;
  currency?: string;
  timeSpentHours?: number | string | null;
  client?: { id: string; firstName?: string | null; name: string; email?: string | null };
};

type Client = { id: string; firstName?: string | null; name: string };
type TaskInput = {
  title: string;
  clientId: string;
  matterLabel?: string;
  deadlineType?: string;
  dueDate?: string;
  priority?: string;
  responsibleLawyer?: string;
  calendarSyncEnabled?: boolean;
};

export default function TasksPage() {
  const { token, user } = useAuth();
  const api = useApi(token);
  const { language, t } = useI18n();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(() => {
    Promise.all([api<Task[]>('/tasks'), api<Client[]>('/clients')]).then(([tasksData, clientsData]) => {
      setTasks(tasksData);
      setClients(clientsData);
      setLoading(false);
    });
  }, [api]);

  useEffect(() => {
    if (!token) return;
    loadData();
  }, [token, loadData]);

  const handleCreate = async (payload: TaskInput) => {
    await api('/tasks', { method: 'POST', body: JSON.stringify(payload) });
    loadData();
  };

  const handleStatusChange = async (taskId: string, status: string) => {
    await api(`/tasks/${taskId}`, { method: 'PATCH', body: JSON.stringify({ status }) });
    setTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, status } : t)));
  };

  const handleDelete = async (taskId: string) => {
    await api(`/tasks/${taskId}`, { method: 'DELETE' });
    setTasks((prev) => prev.filter((t) => t.id !== taskId));
  };

  const upcomingHearings = useMemo(
    () =>
      tasks.filter((task) => {
        if (!task.dueDate || task.status === 'DONE') return false;
        const due = new Date(task.dueDate);
        if (Number.isNaN(due.getTime())) return false;
        const diffDays = Math.ceil((due.getTime() - Date.now()) / 86_400_000);
        return diffDays >= 0 && diffDays <= 14 && String(task.deadlineType || '').toLowerCase().includes('aud');
      }).length,
    [tasks],
  );

  const deadlinesThisWeek = useMemo(
    () =>
      tasks.filter((task) => {
        if (!task.dueDate || task.status === 'DONE') return false;
        const due = new Date(task.dueDate);
        if (Number.isNaN(due.getTime())) return false;
        const diffDays = Math.ceil((due.getTime() - Date.now()) / 86_400_000);
        return diffDays >= 0 && diffDays <= 7;
      }).length,
    [tasks],
  );

  const pendingReviews = useMemo(
    () =>
      tasks.filter(
        (task) =>
          task.status !== 'DONE' &&
          ['review', 'document', 'revue'].some((token) => String(task.deadlineType || '').toLowerCase().includes(token)),
      ).length,
    [tasks],
  );

  const syncedDeadlines = useMemo(
    () => tasks.filter((task) => task.calendarSyncEnabled !== false && task.dueDate).length,
    [tasks],
  );

  return (
    <Guard>
      <AppShell>
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm uppercase tracking-[0.15em] text-slate-400">{t('tasks.section')}</p>
            <h1 className="text-3xl font-semibold">{t('nav.tasks')}</h1>
            <p className="mt-1 text-sm text-slate-400">{t('legal.tasks.subtitle')}</p>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-4">
          <MetricCard title={t('legal.tasks.kpi.upcomingHearings')} value={upcomingHearings} />
          <MetricCard title={t('legal.tasks.kpi.weekDeadlines')} value={deadlinesThisWeek} />
          <MetricCard title={t('legal.tasks.kpi.pendingReviews')} value={pendingReviews} />
          <MetricCard title={t('legal.tasks.kpi.calendarSync')} value={syncedDeadlines} />
        </div>

        <CalendarSyncCard />

        <div className="mt-6">
          <TaskForm clients={clients} onSubmit={handleCreate} />
        </div>

        {loading && <div className="mt-6 text-slate-300">{t('tasks.loading')}</div>}

        <div className="mt-6 space-y-3">
          {tasks.map((task) => (
            <div key={task.id} className="card flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-lg font-semibold">{task.title}</p>
                  {task.deadlineType ? (
                    <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[11px] text-slate-200">
                      {getLegalDeadlineTypeLabel(t, task.deadlineType)}
                    </span>
                  ) : null}
                  {task.priority ? (
                    <span className={`rounded-full border px-2 py-0.5 text-[11px] ${getPriorityTone(task.priority)}`}>
                      {getLegalPriorityLabel(t, task.priority)}
                    </span>
                  ) : null}
                </div>
                <p className="text-sm text-slate-400">
                  {task.matterLabel ? `${task.matterLabel} · ` : ''}
                  {task.client ? `${t('tasks.client')}: ${getClientDisplayName(task.client)}` : t('tasks.noClient')} ·{' '}
                  {task.dueDate ? `${t('tasks.due')} ${formatDateForLanguage(language, task.dueDate)}` : t('tasks.noDueDate')}
                </p>
                <p className="text-xs text-slate-500">
                  {task.responsibleLawyer ? `${task.responsibleLawyer}` : t('legal.shared.unassignedLawyer')}
                  {task.timeSpentHours !== null && task.timeSpentHours !== undefined && task.timeSpentHours !== ''
                    ? ` · ${task.timeSpentHours}h`
                    : ''}
                  {task.calendarSyncEnabled === false ? ` · ${t('legal.tasks.syncOff')}` : ` · ${t('legal.tasks.syncOn')}`}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2">
                {task.calendarSyncEnabled === false ? null : <TaskCalendarActions task={task} ownerEmail={user?.email} />}
                <select
                  value={task.status}
                  onChange={(e) => handleStatusChange(task.id, e.target.value)}
                  className="rounded-lg bg-white/5 px-3 py-2 text-sm outline-none ring-1 ring-white/10 focus:ring-2 focus:ring-cyan-400"
                >
                  <option value="PENDING">{t('taskStatus.PENDING')}</option>
                  <option value="IN_PROGRESS">{t('taskStatus.IN_PROGRESS')}</option>
                  <option value="DONE">{t('taskStatus.DONE')}</option>
                </select>
                <button
                  type="button"
                  className="rounded-lg border border-red-500/30 px-3 py-2 text-sm text-red-200 hover:bg-red-500/10"
                  onClick={() => handleDelete(task.id)}
                >
                  {t('common.delete')}
                </button>
              </div>
            </div>
          ))}
          {tasks.length === 0 && !loading && <p className="text-sm text-slate-400">{t('tasks.empty')}</p>}
        </div>
      </AppShell>
    </Guard>
  );
}

function TaskForm({ clients, onSubmit }: { clients: Client[]; onSubmit: (payload: TaskInput) => Promise<void> }) {
  const { t } = useI18n();
  const [title, setTitle] = useState('');
  const [clientId, setClientId] = useState('');
  const [matterLabel, setMatterLabel] = useState('');
  const [deadlineType, setDeadlineType] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [priority, setPriority] = useState<(typeof LEGAL_PRIORITY_OPTIONS)[number]>('Moyenne');
  const [responsibleLawyer, setResponsibleLawyer] = useState('');
  const [calendarSyncEnabled, setCalendarSyncEnabled] = useState(true);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    await onSubmit({
      title,
      clientId,
      matterLabel: matterLabel || undefined,
      deadlineType: deadlineType || undefined,
      dueDate: dueDate || undefined,
      priority,
      responsibleLawyer: responsibleLawyer || undefined,
      calendarSyncEnabled,
    });
    setSaving(false);
    setTitle('');
    setClientId('');
    setMatterLabel('');
    setDeadlineType('');
    setDueDate('');
    setPriority('Moyenne');
    setResponsibleLawyer('');
    setCalendarSyncEnabled(true);
  };

  return (
    <form onSubmit={handleSubmit} className="card grid gap-3 p-4 md:grid-cols-6">
      <div className="md:col-span-3">
        <label className="text-sm text-slate-300">{t('tasks.taskTitle')}</label>
        <input
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="mt-1 w-full rounded-lg bg-white/5 px-3 py-2 text-sm outline-none ring-1 ring-white/10 focus:ring-2 focus:ring-cyan-400"
        />
      </div>
      <div className="md:col-span-3">
        <label className="text-sm text-slate-300">{t('legal.tasks.form.matter')}</label>
        <input
          value={matterLabel}
          onChange={(e) => setMatterLabel(e.target.value)}
          className="mt-1 w-full rounded-lg bg-white/5 px-3 py-2 text-sm outline-none ring-1 ring-white/10 focus:ring-2 focus:ring-cyan-400"
          placeholder={t('legal.tasks.form.matterPlaceholder')}
        />
      </div>
      <div className="md:col-span-3">
        <label className="text-sm text-slate-300">{t('tasks.client')}</label>
        <select
          required
          value={clientId}
          onChange={(e) => setClientId(e.target.value)}
          className="mt-1 w-full rounded-lg bg-white/5 px-3 py-2 text-sm outline-none ring-1 ring-white/10 focus:ring-2 focus:ring-cyan-400"
        >
          <option value="">{t('tasks.selectClient')}</option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {getClientDisplayName(c)}
            </option>
          ))}
        </select>
      </div>
      <div className="md:col-span-3">
        <label className="text-sm text-slate-300">{t('legal.tasks.form.deadlineType')}</label>
        <select
          value={deadlineType}
          onChange={(e) => setDeadlineType(e.target.value)}
          className="mt-1 w-full rounded-lg bg-white/5 px-3 py-2 text-sm outline-none ring-1 ring-white/10 focus:ring-2 focus:ring-cyan-400"
        >
          <option value="">{t('legal.tasks.form.selectDeadlineType')}</option>
          {LEGAL_DEADLINE_TYPES.map((type) => (
            <option key={type} value={type}>
              {getLegalDeadlineTypeLabel(t, type)}
            </option>
          ))}
        </select>
      </div>
      <div className="md:col-span-2">
        <label className="text-sm text-slate-300">{t('field.dueDate')}</label>
        <input
          type="date"
          value={dueDate}
          onChange={(e) => setDueDate(e.target.value)}
          className="mt-1 w-full rounded-lg bg-white/5 px-3 py-2 text-sm outline-none ring-1 ring-white/10 focus:ring-2 focus:ring-cyan-400"
        />
      </div>
      <div className="md:col-span-2">
        <label className="text-sm text-slate-300">{t('legal.tasks.form.priority')}</label>
        <select
          value={priority}
          onChange={(e) => setPriority(e.target.value as (typeof LEGAL_PRIORITY_OPTIONS)[number])}
          className="mt-1 w-full rounded-lg bg-white/5 px-3 py-2 text-sm outline-none ring-1 ring-white/10 focus:ring-2 focus:ring-cyan-400"
        >
          {LEGAL_PRIORITY_OPTIONS.map((option) => (
            <option key={option} value={option}>
              {getLegalPriorityLabel(t, option)}
            </option>
          ))}
        </select>
      </div>
      <div className="md:col-span-2">
        <label className="text-sm text-slate-300">{t('legal.tasks.form.responsibleLawyer')}</label>
        <select
          value={responsibleLawyer}
          onChange={(e) => setResponsibleLawyer(e.target.value)}
          className="mt-1 w-full rounded-lg bg-white/5 px-3 py-2 text-sm outline-none ring-1 ring-white/10 focus:ring-2 focus:ring-cyan-400"
        >
          <option value="">{t('legal.tasks.form.selectLawyer')}</option>
          {LEGAL_LAWYERS.map((lawyer) => (
            <option key={lawyer} value={lawyer}>
              {lawyer}
            </option>
          ))}
        </select>
      </div>
      <label className="md:col-span-6 flex items-center gap-3 rounded-lg border border-white/10 bg-white/5 px-4 py-3 text-sm text-slate-300">
        <input
          type="checkbox"
          checked={calendarSyncEnabled}
          onChange={(e) => setCalendarSyncEnabled(e.target.checked)}
          className="h-4 w-4 rounded border-white/20 bg-slate-900"
        />
        {t('legal.tasks.form.calendarSync')}
      </label>
      <div className="md:col-span-6 flex justify-end">
        <button type="submit" className="btn-primary" disabled={saving}>
          {saving ? t('tasks.adding') : t('tasks.add')}
        </button>
      </div>
    </form>
  );
}

function MetricCard({ title, value }: { title: string; value: number }) {
  return (
    <div className="card p-4">
      <p className="text-sm text-slate-400">{title}</p>
      <p className="mt-2 text-3xl font-semibold">{value}</p>
    </div>
  );
}
