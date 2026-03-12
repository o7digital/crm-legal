'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppShell } from '../../components/AppShell';
import { Guard } from '../../components/Guard';
import { useApi, useAuth } from '../../contexts/AuthContext';
import { getClientDisplayName } from '../../lib/clients';
import { useI18n } from '../../contexts/I18nContext';
import { getInvoiceDemoStatusKey, getInvoiceDemoStatusLabel } from '@/lib/legalDemo';
import { formatDateForLanguage, getLanguageLocale } from '@/lib/locale';

type Client = {
  id: string;
  firstName?: string | null;
  name?: string | null;
};

type Invoice = {
  id: string;
  amount: number | string;
  currency: string;
  createdAt: string;
  issuedDate?: string | null;
  dueDate?: string | null;
  matterLabel?: string | null;
  responsibleLawyer?: string | null;
  client?: Client | null;
  extractedRaw?: unknown;
};

type Deal = {
  id: string;
  title: string;
  stage?: { status: 'OPEN' | 'WON' | 'LOST' } | null;
};

export default function OrdersPage() {
  const { token } = useAuth();
  const api = useApi(token);
  const { language, t } = useI18n();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [deals, setDeals] = useState<Deal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [invoicesData, dealsData] = await Promise.all([api<Invoice[]>('/invoices'), api<Deal[]>('/deals')]);
      setInvoices(invoicesData);
      setDeals(dealsData);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('legal.orders.loadError'));
    } finally {
      setLoading(false);
    }
  }, [api, t]);

  useEffect(() => {
    if (!token) return;
    void loadData();
  }, [loadData, token]);

  const feesBilled = useMemo(
    () => invoices.reduce((sum, invoice) => sum + Number(invoice.amount || 0), 0),
    [invoices],
  );
  const paymentsReceived = useMemo(
    () =>
      invoices
        .filter((invoice) => getInvoiceDemoStatusKey(invoice) === 'Payee')
        .reduce((sum, invoice) => sum + Number(invoice.amount || 0), 0),
    [invoices],
  );
  const overdueInvoices = useMemo(
    () => invoices.filter((invoice) => getInvoiceDemoStatusKey(invoice) === 'En retard').length,
    [invoices],
  );
  const outstandingExposure = useMemo(
    () =>
      invoices
        .filter((invoice) => getInvoiceDemoStatusKey(invoice) !== 'Payee')
        .reduce((sum, invoice) => sum + Number(invoice.amount || 0), 0),
    [invoices],
  );
  const unbilledMatters = useMemo(() => {
    const billed = new Set(
      invoices
        .map((invoice) => String(invoice.matterLabel || '').trim())
        .filter(Boolean),
    );
    return deals.filter((deal) => deal.stage?.status === 'OPEN' && !billed.has(String(deal.title || '').trim())).length;
  }, [deals, invoices]);

  const listedInvoices = useMemo(
    () => [...invoices].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)),
    [invoices],
  );

  const locale = getLanguageLocale(language);
  const money = useMemo(
    () =>
      new Intl.NumberFormat(locale, {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
      }),
    [locale],
  );

  const formatDate = (value?: string | null) => {
    return formatDateForLanguage(language, value) || '—';
  };

  const invoiceLabel = (invoice: Invoice) => {
    const raw = invoice.extractedRaw;
    if (raw && typeof raw === 'object' && typeof (raw as { invoiceId?: unknown }).invoiceId === 'string') {
      return String((raw as { invoiceId: string }).invoiceId);
    }
    return invoice.id.slice(0, 8).toUpperCase();
  };

  return (
    <Guard>
      <AppShell>
        <div className="mb-8">
          <p className="text-sm uppercase tracking-[0.15em] text-slate-400">{t('orders.section')}</p>
          <h1 className="text-3xl font-semibold">{t('legal.orders.title')}</h1>
          <p className="text-sm text-slate-400">{t('legal.orders.subtitle')}</p>
        </div>

        {loading ? <p className="text-slate-300">{t('legal.orders.loading')}</p> : null}
        {error ? <p className="mb-4 rounded-lg bg-red-500/15 px-3 py-2 text-sm text-red-200">{error}</p> : null}

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <MetricCard title={t('legal.orders.kpi.feesBilled')} value={`EUR ${money.format(feesBilled)}`} />
          <MetricCard title={t('legal.orders.kpi.paymentsReceived')} value={`EUR ${money.format(paymentsReceived)}`} />
          <MetricCard title={t('legal.orders.kpi.overdueInvoices')} value={String(overdueInvoices)} />
          <MetricCard title={t('legal.orders.kpi.outstandingExposure')} value={`EUR ${money.format(outstandingExposure)}`} />
          <MetricCard title={t('legal.orders.kpi.unbilledMatters')} value={String(unbilledMatters)} />
        </div>

        <div className="mt-6 grid gap-4 md:grid-cols-3">
          <ActionCard
            title={t('legal.orders.card.billableMatters.title')}
            description={t('legal.orders.card.billableMatters.description')}
            action={t('legal.orders.card.billableMatters.action')}
            href="/crm"
          />
          <ActionCard
            title={t('legal.orders.card.scan.title')}
            description={t('legal.orders.card.scan.description')}
            action={t('legal.orders.card.scan.action')}
            href="/admin/ocr-scan"
          />
          <ActionCard
            title={t('legal.orders.card.export.title')}
            description={t('legal.orders.card.export.description')}
            action={t('legal.orders.card.export.action')}
            href="/export"
          />
        </div>

        <div className="card mt-6 p-5">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold">{t('legal.orders.table.title')}</h2>
              <p className="text-xs text-slate-400">{t('legal.orders.table.count', { count: listedInvoices.length })}</p>
            </div>
            <Link href="/export" className="text-xs text-cyan-300 underline">
              {t('legal.orders.table.exportCsv')}
            </Link>
          </div>
          {listedInvoices.length === 0 ? (
            <p className="text-sm text-slate-400">{t('legal.orders.table.empty')}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-slate-400">
                  <tr>
                    <th className="pb-2 text-left">{t('legal.orders.table.invoiceId')}</th>
                    <th className="pb-2 text-left">{t('legal.orders.table.client')}</th>
                    <th className="pb-2 text-left">{t('legal.orders.table.matter')}</th>
                    <th className="pb-2 text-right">{t('legal.orders.table.amount')}</th>
                    <th className="pb-2 text-left">{t('legal.orders.table.currency')}</th>
                    <th className="pb-2 text-left">{t('legal.orders.table.status')}</th>
                    <th className="pb-2 text-left">{t('legal.orders.table.issueDate')}</th>
                    <th className="pb-2 text-left">{t('legal.orders.table.dueDate')}</th>
                    <th className="pb-2 text-left">{t('legal.orders.table.responsibleLawyer')}</th>
                  </tr>
                </thead>
                <tbody>
                  {listedInvoices.map((invoice) => (
                    <tr key={invoice.id} className="border-t border-white/5">
                      <td className="py-2 pr-3 font-mono text-xs text-slate-300">{invoiceLabel(invoice)}</td>
                      <td className="py-2 pr-3 text-left text-slate-200">
                        {invoice.client ? getClientDisplayName(invoice.client) : t('invoices.unassigned')}
                      </td>
                      <td className="py-2 pr-3 text-left text-slate-200">{invoice.matterLabel || '—'}</td>
                      <td className="py-2 pr-3 text-right">
                        {String(invoice.currency || 'EUR').toUpperCase()} {money.format(Number(invoice.amount || 0))}
                      </td>
                      <td className="py-2 pr-3 text-left text-slate-300">{String(invoice.currency || 'EUR').toUpperCase()}</td>
                      <td className="py-2 pr-3 text-left">
                        <span className="rounded-full bg-white/10 px-2 py-1 text-xs text-slate-100">
                          {getInvoiceDemoStatusLabel(t, invoice)}
                        </span>
                      </td>
                      <td className="py-2 pr-3 text-left text-slate-300">{formatDate(invoice.issuedDate || invoice.createdAt)}</td>
                      <td className="py-2 pr-3 text-left text-slate-300">{formatDate(invoice.dueDate)}</td>
                      <td className="py-2 text-left text-slate-300">{invoice.responsibleLawyer || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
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

function ActionCard({
  title,
  description,
  action,
  href,
}: {
  title: string;
  description: string;
  action: string;
  href: string;
}) {
  return (
    <Link href={href} className="card group p-5 transition hover:bg-white/5">
      <p className="text-lg font-semibold">{title}</p>
      <p className="mt-2 text-sm text-slate-400">{description}</p>
      <p className="mt-4 text-xs text-slate-500 group-hover:text-slate-300">{action} →</p>
    </Link>
  );
}
