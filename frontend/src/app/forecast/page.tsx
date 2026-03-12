'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { AppShell } from '../../components/AppShell';
import { Guard } from '../../components/Guard';
import { useApi, useAuth } from '../../contexts/AuthContext';
import { useI18n } from '../../contexts/I18nContext';
import { getInvoiceDemoStatusKey, getLegalPipelineLabel, getLegalPracticeAreaLabel } from '@/lib/legalDemo';
import { getLanguageLocale } from '@/lib/locale';

type Pipeline = {
  id: string;
  name: string;
  isDefault?: boolean;
};

type ForecastPayload = {
  pipeline: Pipeline | null;
  total: number;
  weightedTotal: number;
  byStage: Array<{
    stageId: string;
    stageName: string;
    status: string;
    probability: number;
    total: number;
    weightedTotal: number;
    count: number;
  }>;
};

type Deal = {
  id: string;
  title: string;
  matterType?: string | null;
  responsibleLawyer?: string | null;
  riskLevel?: string | null;
  value: number | string;
  stage?: { status: 'OPEN' | 'WON' | 'LOST' } | null;
};

type Task = {
  id: string;
  status: string;
  responsibleLawyer?: string | null;
};

type Invoice = {
  id: string;
  amount: number | string;
  dueDate?: string | null;
  extractedRaw?: unknown;
};

export default function ForecastPage() {
  const { token } = useAuth();
  const api = useApi(token);
  const { language, stageName, t } = useI18n();
  const [pipelines, setPipelines] = useState<Pipeline[]>([]);
  const [pipelineId, setPipelineId] = useState<string>('');
  const [forecast, setForecast] = useState<ForecastPayload | null>(null);
  const [deals, setDeals] = useState<Deal[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    api<Pipeline[]>('/pipelines')
      .then((data) => {
        const filtered = data.filter((pipeline) => pipeline.name !== 'B2C');
        setPipelines(filtered);
        const defaultPipeline = filtered.find((p) => p.isDefault) || filtered[0];
        setPipelineId(defaultPipeline?.id || '');
      })
      .catch((err) => setError(err.message));
  }, [api, token]);

  useEffect(() => {
    if (!token || !pipelineId) return;
    let active = true;
    setLoading(true);

    Promise.all([
      api<ForecastPayload>(`/forecast?pipelineId=${pipelineId}`),
      api<Deal[]>(`/deals?pipelineId=${pipelineId}`),
      api<Task[]>('/tasks'),
      api<Invoice[]>('/invoices'),
    ])
      .then(([forecastData, dealData, taskData, invoiceData]) => {
        if (!active) return;
        setForecast(forecastData);
        setDeals(dealData);
        setTasks(taskData);
        setInvoices(invoiceData);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : t('legal.forecast.loadError'));
      })
      .finally(() => {
        if (!active) return;
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [api, pipelineId, t, token]);

  const forecastFeesThisMonth = useMemo(() => {
    const now = new Date();
    return invoices.reduce((sum, invoice) => {
      const due = invoice.dueDate ? new Date(invoice.dueDate) : null;
      if (!due || Number.isNaN(due.getTime())) return sum;
      if (due.getMonth() !== now.getMonth() || due.getFullYear() !== now.getFullYear()) return sum;
      return sum + Number(invoice.amount || 0);
    }, 0);
  }, [invoices]);

  const highPotentialMatters = useMemo(
    () =>
      deals.filter(
        (deal) =>
          deal.stage?.status === 'OPEN' &&
          Number(deal.value || 0) >= 50000 &&
          !String(deal.riskLevel || '').toLowerCase().includes('crit'),
      ).length,
    [deals],
  );

  const expectedPayments = useMemo(
    () =>
      invoices
        .filter((invoice) => getInvoiceDemoStatusKey(invoice) !== 'Payee')
        .reduce((sum, invoice) => sum + Number(invoice.amount || 0), 0),
    [invoices],
  );

  const workloadByLawyer = useMemo(() => {
    const totals = tasks.reduce<Record<string, number>>((acc, task) => {
      if (task.status === 'DONE') return acc;
      const lawyer = task.responsibleLawyer || t('invoices.unassigned');
      acc[lawyer] = (acc[lawyer] || 0) + 1;
      return acc;
    }, {});
    return Object.entries(totals).sort((a, b) => b[1] - a[1]).slice(0, 5);
  }, [t, tasks]);

  const revenueByPracticeArea = useMemo(() => {
    const totals = deals.reduce<Record<string, number>>((acc, deal) => {
      const area = deal.matterType || t('legal.shared.other');
      acc[area] = (acc[area] || 0) + Number(deal.value || 0);
      return acc;
    }, {});
    return Object.entries(totals).sort((a, b) => b[1] - a[1]).slice(0, 6);
  }, [deals, t]);

  const money = useMemo(
    () =>
      new Intl.NumberFormat(getLanguageLocale(language), {
        style: 'currency',
        currency: 'EUR',
        maximumFractionDigits: 0,
      }),
    [language],
  );

  return (
    <Guard>
      <AppShell>
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm uppercase tracking-[0.15em] text-slate-400">{t('legal.forecast.section')}</p>
            <h1 className="text-3xl font-semibold">{t('legal.forecast.title')}</h1>
            <p className="mt-1 text-sm text-slate-400">{t('legal.forecast.subtitle')}</p>
          </div>
          <select className="btn-secondary text-sm" value={pipelineId} onChange={(e) => setPipelineId(e.target.value)}>
            {pipelines.map((pipeline) => (
              <option key={pipeline.id} value={pipeline.id}>
                {getLegalPipelineLabel(t, pipeline.name)}
              </option>
            ))}
          </select>
        </div>

        {loading ? <p className="text-slate-300">{t('legal.forecast.loading')}</p> : null}
        {error ? <p className="rounded-lg bg-red-500/15 px-3 py-2 text-sm text-red-200">{error}</p> : null}

        {forecast ? (
          <div className="space-y-6">
            <div className="grid gap-4 md:grid-cols-3 xl:grid-cols-5">
              <MetricCard title={t('legal.forecast.kpi.feesThisMonth')} value={money.format(forecastFeesThisMonth)} />
              <MetricCard title={t('legal.forecast.kpi.weightedRevenue')} value={money.format(forecast.weightedTotal)} />
              <MetricCard title={t('legal.forecast.kpi.highPotentialMatters')} value={String(highPotentialMatters)} />
              <MetricCard title={t('legal.forecast.kpi.expectedPayments')} value={money.format(expectedPayments)} />
              <MetricCard title={t('legal.forecast.kpi.pipelineTotal')} value={money.format(forecast.total)} />
            </div>

            <div className="grid gap-6 xl:grid-cols-2">
              <div className="card p-5">
                <div className="flex items-center justify-between">
                  <p className="text-sm text-slate-400">{t('legal.forecast.workloadByLawyer')}</p>
                  <Link href="/tasks" className="text-xs text-cyan-300 underline">
                    {t('legal.forecast.viewDeadlines')}
                  </Link>
                </div>
                <div className="mt-4 space-y-3">
                  {workloadByLawyer.map(([lawyer, count]) => (
                    <div key={lawyer} className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-4 py-3">
                      <span className="text-sm text-slate-300">{lawyer}</span>
                      <span className="text-xl font-semibold">{count}</span>
                    </div>
                  ))}
                  {workloadByLawyer.length === 0 ? <p className="text-sm text-slate-500">{t('legal.forecast.empty.workload')}</p> : null}
                </div>
              </div>

              <div className="card p-5">
                <div className="flex items-center justify-between">
                  <p className="text-sm text-slate-400">{t('legal.forecast.revenueByPracticeArea')}</p>
                  <Link href="/crm" className="text-xs text-cyan-300 underline">
                    {t('legal.forecast.viewMatters')}
                  </Link>
                </div>
                <div className="mt-4 space-y-3">
                  {revenueByPracticeArea.map(([area, total]) => (
                    <div key={area} className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-4 py-3">
                      <span className="text-sm text-slate-300">{getLegalPracticeAreaLabel(t, area)}</span>
                      <span className="text-sm font-semibold text-slate-100">{money.format(total)}</span>
                    </div>
                  ))}
                  {revenueByPracticeArea.length === 0 ? <p className="text-sm text-slate-500">{t('legal.forecast.empty.revenue')}</p> : null}
                </div>
              </div>
            </div>

            <div className="card p-5">
              <div className="flex items-center justify-between">
                <p className="text-sm text-slate-400">{t('legal.forecast.stageProjection')}</p>
                <p className="text-xs text-slate-500">{t('legal.forecast.table.stages', { count: forecast.byStage.length })}</p>
              </div>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-slate-400">
                    <tr>
                      <th className="pb-2 text-left">{t('legal.forecast.table.stage')}</th>
                      <th className="pb-2 text-left">{t('legal.forecast.table.status')}</th>
                      <th className="pb-2 text-right">{t('legal.forecast.table.matters')}</th>
                      <th className="pb-2 text-right">{t('legal.forecast.table.probability')}</th>
                      <th className="pb-2 text-right">{t('legal.forecast.table.total')}</th>
                      <th className="pb-2 text-right">{t('legal.forecast.table.weighted')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {forecast.byStage.map((row) => (
                      <tr key={row.stageId} className="border-t border-white/5">
                        <td className="py-2 text-left font-medium">
                          <Link
                            href={`/crm?pipelineId=${encodeURIComponent(pipelineId)}&stageId=${encodeURIComponent(row.stageId)}`}
                            className="hover:underline"
                          >
                            {stageName(row.stageName)}
                          </Link>
                        </td>
                        <td className="py-2 text-left text-slate-400">{t(`stageStatus.${row.status}`)}</td>
                        <td className="py-2 text-right">{row.count}</td>
                        <td className="py-2 text-right">{Math.round(row.probability * 100)}%</td>
                        <td className="py-2 text-right">{money.format(row.total)}</td>
                        <td className="py-2 text-right">{money.format(row.weightedTotal)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ) : null}
      </AppShell>
    </Guard>
  );
}

function MetricCard({ title, value }: { title: string; value: string }) {
  return (
    <div className="card p-5">
      <p className="text-sm text-slate-400">{title}</p>
      <p className="mt-2 text-3xl font-semibold">{value}</p>
    </div>
  );
}
