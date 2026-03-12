'use client';

import { buildGoogleCalendarTaskUrl, downloadTaskIcs } from '@/lib/calendar';
import { getLegalDeadlineTypeLabel } from '@/lib/legalDemo';
import { useI18n } from '@/contexts/I18nContext';

type TaskCalendarProps = {
  task: {
    id: string;
    title: string;
    status: string;
    deadlineType?: string | null;
    matterLabel?: string | null;
    responsibleLawyer?: string | null;
    dueDate?: string | null;
    timeSpentHours?: number | string | null;
    client?: {
      firstName?: string | null;
      name?: string | null;
      email?: string | null;
    } | null;
  };
  ownerEmail?: string | null;
};

export function TaskCalendarActions({ task, ownerEmail }: TaskCalendarProps) {
  const { t } = useI18n();
  const labels = {
    defaultTitle: t('tasks.taskTitle'),
    calendarName: 'o7 Pulse Legal',
    exportedFrom: 'o7 Pulse Legal',
    status: t('legal.orders.table.status'),
    statusValue: t(`taskStatus.${task.status}`),
    type: t('legal.tasks.form.deadlineType'),
    matter: t('legal.tasks.form.matter'),
    client: t('tasks.client'),
    clientEmail: t('field.email'),
    responsibleLawyer: t('legal.tasks.form.responsibleLawyer'),
    loggedHours: t('legal.postSales.form.loggedHours'),
    syncOwner: t('legal.calendar.card.eyebrow'),
    fileSlug: t('legal.tasks.form.matter'),
  };
  const googleCalendarUrl = buildGoogleCalendarTaskUrl(
    { ...task, deadlineType: getLegalDeadlineTypeLabel(t, task.deadlineType) },
    { ownerEmail, labels },
  );
  if (!googleCalendarUrl) return null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <a
        href={googleCalendarUrl}
        target="_blank"
        rel="noreferrer"
        className="rounded-lg border border-cyan-400/30 px-2 py-1 text-xs text-cyan-100 hover:bg-cyan-500/10"
      >
        {t('legal.calendar.actions.google')}
      </a>
      <button
        type="button"
        className="rounded-lg border border-white/10 px-2 py-1 text-xs text-slate-200 hover:bg-white/5"
        onClick={() =>
          downloadTaskIcs({ ...task, deadlineType: getLegalDeadlineTypeLabel(t, task.deadlineType) }, { ownerEmail, labels })
        }
      >
        {t('legal.calendar.actions.ics')}
      </button>
    </div>
  );
}
