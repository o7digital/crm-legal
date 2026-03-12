'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { AppShell } from '../../../components/AppShell';
import { Guard } from '../../../components/Guard';
import { useApi, useAuth } from '../../../contexts/AuthContext';

type GoogleCalendarStatus = {
  configReady: boolean;
  connected: boolean;
  crmUserEmail: string;
  googleEmail: string;
  calendarId: string;
  calendarSummary: string;
  lastSyncAt: string | null;
  lastSyncError: string | null;
  callbackUrlHint: string;
};

export default function AdminCalendarPage() {
  return (
    <Suspense fallback={<AdminCalendarPageFallback />}>
      <AdminCalendarPageContent />
    </Suspense>
  );
}

function AdminCalendarPageContent() {
  const searchParams = useSearchParams();
  const { token } = useAuth();
  const api = useApi(token);
  const [status, setStatus] = useState<GoogleCalendarStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<'connect' | 'sync' | 'disconnect' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const callbackStatus = searchParams.get('googleCalendar');
  const callbackMessage = searchParams.get('message');

  const loadStatus = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const data = await api<GoogleCalendarStatus>('/admin/google-calendar/status');
      setStatus(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de charger le statut Google Calendar');
    } finally {
      setLoading(false);
    }
  }, [api, token]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const callbackBanner = useMemo(() => {
    if (!callbackStatus) return null;
    if (callbackStatus === 'connected') {
      return {
        tone: 'success' as const,
        text: 'Google Calendar connecte. La synchronisation automatique des echeances est active.',
      };
    }
    if (callbackStatus === 'error') {
      return {
        tone: 'error' as const,
        text: callbackMessage ? humanizeCallbackMessage(callbackMessage) : 'La connexion Google Calendar a echoue.',
      };
    }
    return null;
  }, [callbackMessage, callbackStatus]);

  const handleConnect = async () => {
    setBusyAction('connect');
    setError(null);
    try {
      const redirectTo = `${window.location.origin}/admin/calendar`;
      const result = await api<{ url: string }>('/admin/google-calendar/connect-url', {
        method: 'POST',
        body: JSON.stringify({ redirectTo }),
      });
      window.location.assign(result.url);
    } catch (err) {
      setBusyAction(null);
      setError(err instanceof Error ? err.message : 'Impossible de lancer Google OAuth');
    }
  };

  const handleSyncNow = async () => {
    setBusyAction('sync');
    setError(null);
    try {
      const refreshed = await api<GoogleCalendarStatus>('/admin/google-calendar/sync-now', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setStatus(refreshed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de lancer la synchronisation Google Calendar');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDisconnect = async () => {
    setBusyAction('disconnect');
    setError(null);
    try {
      await api('/admin/google-calendar/disconnect', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      await loadStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de deconnecter Google Calendar');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <Guard>
      <AppShell>
        <div className="mb-6">
          <p className="text-sm uppercase tracking-[0.15em] text-slate-400">Administration</p>
          <h1 className="text-3xl font-semibold">Synchronisation Google Calendar</h1>
          <p className="mt-2 max-w-3xl text-sm text-slate-400">
            Connectez un agenda Google pour l administrateur courant. Les echeances juridiques avec date sont
            synchronisees automatiquement a la creation, mise a jour et suppression.
          </p>
        </div>

        {callbackBanner ? (
          <div
            className={`mb-4 rounded-xl border px-4 py-3 text-sm ${
              callbackBanner.tone === 'success'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-100'
                : 'border-red-500/30 bg-red-500/10 text-red-100'
            }`}
          >
            {callbackBanner.text}
          </div>
        ) : null}

        {error ? (
          <div className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-100">
            {error}
          </div>
        ) : null}

        <div className="grid gap-4 lg:grid-cols-[1.4fr_0.8fr]">
          <div className="card p-6">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div>
                <p className="text-sm uppercase tracking-[0.15em] text-slate-400">Connexion</p>
                <p className="mt-1 text-xl font-semibold">Google OAuth et sync live</p>
                <p className="mt-2 text-sm text-slate-300">
                  L email de connexion au cabinet et le compte Google peuvent etre differents. La synchronisation
                  utilise le compte Google connecte, pas l email applicatif.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn-primary"
                  onClick={handleConnect}
                  disabled={busyAction !== null || !status?.configReady}
                >
                  {busyAction === 'connect' ? 'Redirection...' : status?.connected ? 'Reconnecter Google' : 'Connecter Google'}
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={handleSyncNow}
                  disabled={busyAction !== null || !status?.connected}
                >
                  {busyAction === 'sync' ? 'Synchronisation...' : 'Synchroniser'}
                </button>
                <button
                  type="button"
                  className="rounded-lg border border-red-500/30 px-4 py-2 text-sm text-red-200 hover:bg-red-500/10 disabled:opacity-50"
                  onClick={handleDisconnect}
                  disabled={busyAction !== null || !status?.connected}
                >
                  {busyAction === 'disconnect' ? 'Deconnexion...' : 'Deconnecter'}
                </button>
              </div>
            </div>

            <div className="mt-6 grid gap-4 md:grid-cols-2">
              <InfoItem label="Compte admin" value={status?.crmUserEmail || 'Chargement...'} />
              <InfoItem label="Compte Google" value={status?.connected ? status.googleEmail : 'Non connecte'} />
              <InfoItem label="Agenda cible" value={status?.connected ? status.calendarSummary : 'Agenda principal'} />
              <InfoItem
                label="Derniere sync"
                value={status?.lastSyncAt ? new Date(status.lastSyncAt).toLocaleString() : 'Aucune synchronisation'}
              />
            </div>

            {status?.lastSyncError ? (
              <div className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-100">
                Derniere erreur de sync: {status.lastSyncError}
              </div>
            ) : null}

            {!status?.configReady ? (
              <div className="mt-4 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-slate-300">
                Variables API manquantes: <code>GOOGLE_CLIENT_ID</code> et <code>GOOGLE_CLIENT_SECRET</code>.
              </div>
            ) : null}
          </div>

          <div className="space-y-4">
            <div className="card p-6">
              <p className="text-sm uppercase tracking-[0.15em] text-slate-400">Comportement</p>
              <ul className="mt-3 space-y-2 text-sm text-slate-300">
                <li>Chaque echeance datee est creee comme evenement journee entiere dans Google Calendar.</li>
                <li>Les mises a jour d echeance rafraichissent automatiquement l evenement associe.</li>
                <li>La suppression d une echeance supprime aussi l evenement Google.</li>
                <li>L email client reste dans la description seulement. Aucune invitation Google n est envoyee.</li>
              </ul>
            </div>

            <div className="card p-6">
              <p className="text-sm uppercase tracking-[0.15em] text-slate-400">Configuration Google</p>
              <div className="mt-3 space-y-2 text-sm text-slate-300">
                <p>Ajoutez cette URI de redirection dans votre client OAuth Google Cloud:</p>
                <p className="break-all rounded-lg bg-white/5 px-3 py-2 font-mono text-xs text-slate-200">
                  {status?.callbackUrlHint || 'http://localhost:4000/api/admin/google-calendar/callback'}
                </p>
                <p>Utilisez un client OAuth de type application web dans Google Cloud.</p>
              </div>
            </div>
          </div>
        </div>

        {loading ? <div className="mt-6 text-sm text-slate-400">Chargement du statut Google Calendar...</div> : null}
      </AppShell>
    </Guard>
  );
}

function AdminCalendarPageFallback() {
  return (
    <Guard>
      <AppShell>
        <div className="mb-6">
          <p className="text-sm uppercase tracking-[0.15em] text-slate-400">Administration</p>
          <h1 className="text-3xl font-semibold">Synchronisation Google Calendar</h1>
        </div>
        <div className="text-sm text-slate-400">Chargement du statut Google Calendar...</div>
      </AppShell>
    </Guard>
  );
}

function InfoItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-white/5 p-4 ring-1 ring-white/10">
      <p className="text-xs uppercase tracking-[0.14em] text-slate-500">{label}</p>
      <p className="mt-2 text-sm text-slate-100">{value}</p>
    </div>
  );
}

function humanizeCallbackMessage(value: string) {
  return value.includes(' ') ? value : value.replaceAll('_', ' ');
}
