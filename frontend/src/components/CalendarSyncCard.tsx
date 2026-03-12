'use client';

import { apiBaseForDisplay } from '@/lib/apiBase';
import { useEffect, useMemo, useState } from 'react';
import { useApi, useAuth } from '../contexts/AuthContext';
import { useI18n } from '../contexts/I18nContext';

type CalendarFeedResponse = {
  feedToken: string;
  currentUserEmail: string;
  scheduledTaskCount: number;
};

export function CalendarSyncCard() {
  const { token, user } = useAuth();
  const api = useApi(token);
  const { t } = useI18n();
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedData, setFeedData] = useState<CalendarFeedResponse | null>(null);

  useEffect(() => {
    if (!token) return;
    let active = true;

    (async () => {
      setLoading(true);
      setError(null);
      try {
        const result = await api<CalendarFeedResponse>('/tasks/calendar-feed');
        if (!active) return;
        setFeedData(result);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : t('legal.calendar.card.loadError'));
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [api, token]);

  const feedUrl = useMemo(() => {
    if (!feedData?.feedToken) return '';
    return `${apiBaseForDisplay()}/calendar/tasks.ics?token=${encodeURIComponent(feedData.feedToken)}`;
  }, [feedData?.feedToken]);

  const ownerEmail = feedData?.currentUserEmail || user?.email || '';

  const handleCopy = async () => {
    if (!feedUrl) return;
    try {
      await navigator.clipboard.writeText(feedUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError(t('legal.calendar.card.copyError'));
    }
  };

  return (
    <div className="card p-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="max-w-3xl">
          <p className="text-sm uppercase tracking-[0.15em] text-slate-400">{t('legal.calendar.card.eyebrow')}</p>
          <p className="mt-1 text-lg font-semibold">{t('legal.calendar.card.title')}</p>
          <p className="mt-2 text-sm text-slate-300">{t('legal.calendar.card.description', { owner: ownerEmail ? ` (${ownerEmail})` : '' })}</p>
          <p className="mt-1 text-sm text-slate-400">{t('legal.calendar.card.instructions')}</p>
          {feedData ? (
            <p className="mt-1 text-xs text-cyan-200">{t('legal.calendar.card.count', { count: feedData.scheduledTaskCount })}</p>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button type="button" className="btn-secondary text-sm" onClick={handleCopy} disabled={!feedUrl || loading}>
            {copied ? t('legal.calendar.card.copied') : t('legal.calendar.card.copy')}
          </button>
          {feedUrl ? (
            <a href={feedUrl} target="_blank" rel="noreferrer" className="btn-secondary text-sm">
              {t('legal.calendar.card.open')}
            </a>
          ) : null}
        </div>
      </div>

      <div className="mt-3 rounded-xl bg-white/5 p-3 ring-1 ring-white/10">
        <div className="text-xs uppercase tracking-[0.12em] text-slate-500">{t('legal.calendar.card.feedUrl')}</div>
        <div className="mt-2 break-all font-mono text-xs text-slate-200">
          {loading ? t('common.loading') : feedUrl || t('legal.calendar.card.unavailable')}
        </div>
      </div>

      {error ? <p className="mt-3 text-sm text-red-200">{error}</p> : null}
    </div>
  );
}
