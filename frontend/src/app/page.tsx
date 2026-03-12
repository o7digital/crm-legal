'use client';

import Link from 'next/link';
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { AppShell } from '../components/AppShell';
import { Guard } from '../components/Guard';
import { useApi, useAuth } from '../contexts/AuthContext';
import { useI18n } from '../contexts/I18nContext';
import { getClientDisplayName } from '@/lib/clients';
import {
  getInvoiceDemoStatusKey,
  getInvoiceDemoStatusLabel,
  getLegalPracticeAreaLabel,
  getLegalPriorityLabel,
  getLegalRiskLevelLabel,
  getPriorityTone,
  getRiskTone,
} from '@/lib/legalDemo';
import { formatDateForLanguage, getLanguageLocale } from '@/lib/locale';

type Client = {
  id: string;
  firstName?: string | null;
  name: string;
  company?: string | null;
};

type Task = {
  id: string;
  title: string;
  status: string;
  dueDate?: string | null;
  deadlineType?: string | null;
  priority?: string | null;
  matterLabel?: string | null;
  responsibleLawyer?: string | null;
  client?: Client | null;
};

type Deal = {
  id: string;
  title: string;
  matterType?: string | null;
  riskLevel?: string | null;
  responsibleLawyer?: string | null;
  expectedCloseDate?: string | null;
  stage?: {
    id: string;
    name: string;
    status: 'OPEN' | 'WON' | 'LOST';
  } | null;
  client?: Client | null;
};

type Invoice = {
  id: string;
  amount: number | string;
  currency: string;
  createdAt: string;
  dueDate?: string | null;
  matterLabel?: string | null;
  responsibleLawyer?: string | null;
  client?: Client | null;
  extractedRaw?: unknown;
};

export default function DashboardPage() {
  const { token } = useAuth();
  const api = useApi(token);
  const { language, t } = useI18n();
  const [clients, setClients] = useState<Client[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [deals, setDeals] = useState<Deal[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    let active = true;

    Promise.all([
      api<Client[]>('/clients'),
      api<Task[]>('/tasks'),
      api<Deal[]>('/deals'),
      api<Invoice[]>('/invoices'),
    ])
      .then(([clientData, taskData, dealData, invoiceData]) => {
        if (!active) return;
        setClients(clientData);
        setTasks(taskData);
        setDeals(dealData);
        setInvoices(invoiceData);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : t('legal.dashboard.loadError'));
      })
      .finally(() => {
        if (!active) return;
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [api, token]);

  const openMatters = useMemo(
    () => deals.filter((deal) => deal.stage?.status === 'OPEN').length,
    [deals],
  );

  const upcomingHearings = useMemo(
    () =>
      tasks.filter((task) => {
        if (!task.dueDate || task.status === 'DONE') return false;
        if (!String(task.deadlineType || '').toLowerCase().includes('aud')) return false;
        const due = new Date(task.dueDate);
        if (Number.isNaN(due.getTime())) return false;
        const diffDays = Math.ceil((due.getTime() - Date.now()) / 86_400_000);
        return diffDays >= 0 && diffDays <= 14;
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

  const pendingFees = useMemo(
    () => invoices.filter((invoice) => getInvoiceDemoStatusKey(invoice) !== 'Payee').length,
    [invoices],
  );

  const documentsPendingReview = useMemo(
    () =>
      tasks.filter(
        (task) =>
          task.status !== 'DONE' &&
          ['revue', 'document', 'review'].some((token) =>
            String(task.deadlineType || '').toLowerCase().includes(token),
          ),
      ).length,
    [tasks],
  );

  const urgentMatters = useMemo(() => {
    return [...deals]
      .filter((deal) => deal.stage?.status === 'OPEN')
      .sort((a, b) => {
        const aRisk = /crit|elev/i.test(String(a.riskLevel || '')) ? 2 : /moy/i.test(String(a.riskLevel || '')) ? 1 : 0;
        const bRisk = /crit|elev/i.test(String(b.riskLevel || '')) ? 2 : /moy/i.test(String(b.riskLevel || '')) ? 1 : 0;
        const aDate = a.expectedCloseDate ? +new Date(a.expectedCloseDate) : Number.MAX_SAFE_INTEGER;
        const bDate = b.expectedCloseDate ? +new Date(b.expectedCloseDate) : Number.MAX_SAFE_INTEGER;
        return bRisk - aRisk || aDate - bDate;
      })
      .slice(0, 5);
  }, [deals]);

  const recentInvoices = useMemo(
    () =>
      [...invoices]
        .sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt))
        .slice(0, 5),
    [invoices],
  );

  const tasksByStatus = useMemo(() => {
    return [
      { label: t('legal.dashboard.status.todo'), count: tasks.filter((task) => task.status === 'PENDING').length },
      { label: t('legal.dashboard.status.inProgress'), count: tasks.filter((task) => task.status === 'IN_PROGRESS').length },
      { label: t('legal.dashboard.status.closed'), count: tasks.filter((task) => task.status === 'DONE').length },
    ];
  }, [tasks, t]);

  const upcomingAgenda = useMemo(() => {
    return [...tasks]
      .filter((task) => task.dueDate && task.status !== 'DONE')
      .sort((a, b) => +new Date(a.dueDate || 0) - +new Date(b.dueDate || 0))
      .slice(0, 6);
  }, [tasks]);

  const practiceAreaDistribution = useMemo(() => {
    const totals = deals.reduce<Record<string, number>>((acc, deal) => {
      const area = deal.matterType || t('legal.shared.other');
      acc[area] = (acc[area] || 0) + 1;
      return acc;
    }, {});
    return Object.entries(totals)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
  }, [deals, t]);

  const locale = getLanguageLocale(language);

  return (
    <Guard>
      <AppShell>
        <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm uppercase tracking-[0.15em] text-slate-400">{t('legal.dashboard.section')}</p>
            <h1 className="text-3xl font-semibold">{t('legal.dashboard.title')}</h1>
            <p className="mt-1 text-sm text-slate-400">{t('legal.dashboard.subtitle')}</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="/clients" className="btn-secondary">
              {t('legal.dashboard.newClient')}
            </Link>
            <Link href="/crm" className="btn-secondary">
              {t('legal.dashboard.newMatter')}
            </Link>
            <Link href="/admin/contracts" className="btn-secondary">
              {t('legal.dashboard.addDocument')}
            </Link>
            <Link href="/admin/ocr-scan" className="btn-primary">
              {t('legal.dashboard.scanDocument')}
            </Link>
          </div>
        </div>

        {loading ? <div className="text-slate-300">{t('legal.dashboard.loading')}</div> : null}
        {error ? <div className="rounded-lg bg-red-500/15 px-3 py-2 text-sm text-red-200">{error}</div> : null}

        {!loading ? (
          <>
            <div className="grid gap-4 md:grid-cols-3 xl:grid-cols-6">
              <MetricCard title={t('legal.dashboard.kpi.activeClients')} value={clients.length} hint={t('legal.dashboard.kpi.activeClientsHint')} />
              <MetricCard title={t('legal.dashboard.kpi.openMatters')} value={openMatters} hint={t('legal.dashboard.kpi.openMattersHint')} />
              <MetricCard
                title={t('legal.dashboard.kpi.upcomingHearings')}
                value={upcomingHearings}
                hint={t('legal.dashboard.kpi.upcomingHearingsHint')}
              />
              <MetricCard
                title={t('legal.dashboard.kpi.deadlinesThisWeek')}
                value={deadlinesThisWeek}
                hint={t('legal.dashboard.kpi.deadlinesThisWeekHint')}
              />
              <MetricCard title={t('legal.dashboard.kpi.pendingFees')} value={pendingFees} hint={t('legal.dashboard.kpi.pendingFeesHint')} />
              <MetricCard
                title={t('legal.dashboard.kpi.documentsPendingReview')}
                value={documentsPendingReview}
                hint={t('legal.dashboard.kpi.documentsPendingReviewHint')}
              />
            </div>

            <div className="mt-8 grid gap-6 xl:grid-cols-2">
              <SectionCard title={t('legal.dashboard.urgentMatters')} actionHref="/crm" actionLabel={t('legal.dashboard.viewMatters')}>
                <div className="space-y-3">
                  {urgentMatters.map((deal) => (
                    <div key={deal.id} className="rounded-xl border border-white/10 bg-white/5 px-4 py-3">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="font-semibold text-slate-100">{deal.title}</p>
                          <p className="mt-1 text-xs text-slate-400">
                            {deal.client ? getClientDisplayName(deal.client) : t('legal.shared.unassignedClient')}
                            {deal.matterType ? ` · ${getLegalPracticeAreaLabel(t, deal.matterType)}` : ''}
                            {deal.responsibleLawyer ? ` · ${deal.responsibleLawyer}` : ''}
                          </p>
                        </div>
                        {deal.riskLevel ? (
                          <span className={`rounded-full px-2 py-1 text-[11px] font-semibold ${getRiskTone(deal.riskLevel)}`}>
                            {getLegalRiskLevelLabel(t, deal.riskLevel)}
                          </span>
                        ) : null}
                      </div>
                      {deal.expectedCloseDate ? (
                        <p className="mt-2 text-xs text-slate-500">
                          {t('legal.dashboard.nextEvent', { date: formatDateForLanguage(language, deal.expectedCloseDate) })}
                        </p>
                      ) : null}
                    </div>
                  ))}
                  {urgentMatters.length === 0 ? <EmptyText text={t('legal.dashboard.empty.urgentMatters')} /> : null}
                </div>
              </SectionCard>

              <SectionCard title={t('legal.dashboard.recentInvoices')} actionHref="/orders" actionLabel={t('legal.dashboard.viewFees')}>
                <div className="space-y-3">
                  {recentInvoices.map((invoice) => (
                    <div key={invoice.id} className="rounded-xl border border-white/10 bg-white/5 px-4 py-3">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="font-semibold text-slate-100">
                            {invoice.currency} {Number(invoice.amount || 0).toLocaleString(locale)}
                          </p>
                          <p className="mt-1 text-xs text-slate-400">
                            {invoice.client ? getClientDisplayName(invoice.client) : t('legal.shared.unassignedClient')}
                            {invoice.matterLabel ? ` · ${invoice.matterLabel}` : ''}
                          </p>
                        </div>
                        <span className="rounded-full bg-white/10 px-3 py-1 text-xs text-slate-200">
                          {getInvoiceDemoStatusLabel(t, invoice)}
                        </span>
                      </div>
                    </div>
                  ))}
                  {recentInvoices.length === 0 ? <EmptyText text={t('legal.dashboard.empty.recentInvoices')} /> : null}
                </div>
              </SectionCard>

              <SectionCard title={t('legal.dashboard.tasksByStatus')} actionHref="/tasks" actionLabel={t('legal.dashboard.viewDeadlines')}>
                <div className="space-y-3">
                  {tasksByStatus.map((row) => (
                    <div key={row.label} className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-4 py-3">
                      <span className="text-sm text-slate-300">{row.label}</span>
                      <span className="text-xl font-semibold text-slate-100">{row.count}</span>
                    </div>
                  ))}
                </div>
              </SectionCard>

              <SectionCard title={t('legal.dashboard.upcomingAgenda')} actionHref="/post-sales" actionLabel={t('legal.dashboard.viewFollowUp')}>
                <div className="space-y-3">
                  {upcomingAgenda.map((task) => (
                    <div key={task.id} className="rounded-xl border border-white/10 bg-white/5 px-4 py-3">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="font-semibold text-slate-100">{task.title}</p>
                          <p className="mt-1 text-xs text-slate-400">
                            {task.matterLabel || t('legal.shared.unknownMatter')}
                            {task.client ? ` · ${getClientDisplayName(task.client)}` : ''}
                          </p>
                        </div>
                        {task.priority ? (
                          <span className={`rounded-full border px-2 py-1 text-[11px] ${getPriorityTone(task.priority)}`}>
                            {getLegalPriorityLabel(t, task.priority)}
                          </span>
                        ) : null}
                      </div>
                      {task.dueDate ? (
                        <p className="mt-2 text-xs text-slate-500">
                          {formatDateForLanguage(language, task.dueDate)}
                          {task.deadlineType ? ` · ${task.deadlineType}` : ''}
                        </p>
                      ) : null}
                    </div>
                  ))}
                  {upcomingAgenda.length === 0 ? <EmptyText text={t('legal.dashboard.empty.upcomingAgenda')} /> : null}
                </div>
              </SectionCard>

              <SectionCard
                title={t('legal.dashboard.practiceDistribution')}
                actionHref="/forecast"
                actionLabel={t('legal.dashboard.viewForecast')}
              >
                <div className="space-y-3">
                  {practiceAreaDistribution.map(([area, count]) => (
                    <div key={area} className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-4 py-3">
                      <span className="text-sm text-slate-300">{getLegalPracticeAreaLabel(t, area)}</span>
                      <span className="text-xl font-semibold text-slate-100">{count}</span>
                    </div>
                  ))}
                  {practiceAreaDistribution.length === 0 ? <EmptyText text={t('legal.dashboard.empty.practiceDistribution')} /> : null}
                </div>
              </SectionCard>
            </div>
          </>
        ) : null}
      </AppShell>
    </Guard>
  );
}

function MetricCard({ title, value, hint }: { title: string; value: number; hint: string }) {
  return (
    <div className="card p-5">
      <p className="text-sm text-slate-400">{title}</p>
      <p className="mt-2 text-3xl font-semibold">{value}</p>
      <p className="text-xs text-slate-500">{hint}</p>
    </div>
  );
}

function SectionCard({
  title,
  actionHref,
  actionLabel,
  children,
}: {
  title: string;
  actionHref: string;
  actionLabel: string;
  children: ReactNode;
}) {
  return (
    <div className="card p-5">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-400">{title}</p>
        <Link href={actionHref} className="text-xs text-cyan-300 underline">
          {actionLabel}
        </Link>
      </div>
      <div className="mt-4">{children}</div>
    </div>
  );
}

function EmptyText({ text }: { text: string }) {
  return <p className="text-sm text-slate-500">{text}</p>;
}
